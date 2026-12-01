"""Inference and canonical preparation, independent from application storage."""

from __future__ import annotations

from bisect import bisect_right
import math
import os
from pathlib import Path
import re
import threading
from contextlib import contextmanager

from .extraction import KINDS, MAX_INPUT, isolated_extract, isolated_render, note
from .passages import sentences
from .profiles import MODEL_FILES, MAX_TOKENS, PREPARATION_VERSION, PROFILES, fingerprint

MAX_CHUNKS = 5000
SUFFIXES = {
    "application/pdf": ".pdf", "application/zip": ".zip", "application/x-zip-compressed": ".zip",
    "application/msword": ".doc", "application/vnd.ms-excel": ".xls", "application/vnd.ms-powerpoint": ".ppt",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": ".xlsx",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation": ".pptx",
    "application/vnd.oasis.opendocument.text": ".odt", "application/vnd.oasis.opendocument.spreadsheet": ".ods",
    "application/vnd.oasis.opendocument.presentation": ".odp", "application/rtf": ".rtf", "text/rtf": ".rtf",
    "image/jpeg": ".jpg", "image/png": ".png", "image/gif": ".gif", "image/webp": ".webp", "image/tiff": ".tiff", "image/bmp": ".bmp",
    "audio/mpeg": ".mp3", "audio/mp3": ".mp3", "audio/wav": ".wav", "audio/x-wav": ".wav", "audio/mp4": ".m4a", "audio/x-m4a": ".m4a",
    "audio/ogg": ".ogg", "audio/opus": ".opus", "audio/flac": ".flac", "audio/x-flac": ".flac", "audio/aac": ".aac",
    "video/mp4": ".mp4", "video/quicktime": ".mov", "video/webm": ".webm", "video/x-matroska": ".mkv", "video/x-msvideo": ".avi",
    "message/rfc822": ".eml", "application/json": ".json", "application/xml": ".xml", "text/xml": ".xml",
    "text/plain": ".txt", "text/markdown": ".md", "text/csv": ".csv", "text/tab-separated-values": ".tsv", "text/html": ".html",
}


class RequestError(Exception):
    def __init__(self, message, status=422):
        super().__init__(message)
        self.status = status


class InferenceGate:
    """One bounded background batch; queued interactive inference takes priority."""
    def __init__(self):
        self.condition = threading.Condition()
        self.busy = False
        self.queries = 0

    @contextmanager
    def claim(self, query):
        with self.condition:
            if query:
                self.queries += 1
            try:
                available = self.condition.wait_for(lambda: not self.busy and (query or self.queries == 0), timeout=100)
                if not available:
                    raise RequestError("Inference is busy. Retry shortly.", 503)
                self.busy = True
            finally:
                if query:
                    self.queries -= 1
        try:
            yield
        finally:
            with self.condition:
                self.busy = False
                self.condition.notify_all()


class Runtime:
    def __init__(self, enabled=None):
        names = enabled if enabled is not None else PROFILES
        self.enabled = tuple(dict.fromkeys(name.strip() for name in names if name.strip()))
        if not self.enabled or any(name not in PROFILES for name in self.enabled):
            raise ValueError("Enable at least one registered embedding profile")
        self.models = {}
        self.tokenizers = {}
        self.errors = {}
        self.gate = InferenceGate()
        self.extract_gate = threading.BoundedSemaphore(1)

    def load(self):
        from huggingface_hub import snapshot_download
        from sentence_transformers import SentenceTransformer
        import torch
        torch.set_num_threads(int(os.getenv("INDEXER_THREADS", "4")))
        for name in self.enabled:
            try:
                definition = PROFILES[name]
                path = snapshot_download(definition["model"], revision=definition["revision"], allow_patterns=MODEL_FILES, local_files_only=True)
                model = SentenceTransformer(path, device="cpu", local_files_only=True, trust_remote_code=False)
                model.max_seq_length = MAX_TOKENS
                self.models[name] = model
                self.tokenizers[name] = model.tokenizer
            except Exception:
                self.errors[name] = "Pinned model weights are unavailable. Run the provisioning command, then restart the indexer."

    def health(self):
        return {"ready": all(name in self.models for name in self.enabled), "preparation_version": PREPARATION_VERSION,
                "profiles": {name: {"ready": name in self.models, "fingerprint": fingerprint(name),
                                    "dimensions": PROFILES[name]["dimensions"], "error": self.errors.get(name)} for name in self.enabled}}

    def fits(self, text, kind="document", names=None):
        for name in names or self.enabled:
            if name not in self.tokenizers:
                raise RequestError("Preparation requires provisioned tokenizers for every enabled profile.", 503)
            prompt = PROFILES[name]["query_prompt" if kind == "query" else "document_prompt"]
            if len(self.tokenizers[name].encode(prompt + text, add_special_tokens=True, truncation=False)) > MAX_TOKENS:
                return False
        return True

    def chunks(self, extraction, title):
        chunks = []
        for segment in extraction["segments"]:
            text, heading = segment["text"], segment["heading"]
            prefix = title + ("\n" + heading if heading else "")
            for start, end in self.split(text, prefix):
                body = text[start:end]
                whole = segment.get("embedding") if end - start == len(text) else None
                location = segment["location"]
                if "line_start" in location:
                    first = location["line_start"] + text.count("\n", 0, start)
                    location = {**location, "line_start": first, "line_end": first + body.count("\n")}
                chunks.append({
                    "ordinal": len(chunks), "text": body, "heading": heading, "sentences": sentences(body), "location": location,
                    "embedding_text": prefix + "\n\n" + (whole if whole and self.fits(prefix + "\n\n" + whole) else body),
                    "boxes": [[max(left, start) - start, min(right, end) - start, *place]
                              for left, right, *place in segment["boxes"] if right > start and left < end],
                })
                if len(chunks) == MAX_CHUNKS:
                    extraction["status"] = "partial"
                    extraction["notes"].append(note("text_limit"))
                    return chunks
        return chunks

    def split(self, text, prefix):
        """Pieces of `text` of at most 1600 characters, cut after a sentence or at whitespace, that fit every model with `prefix`."""
        pieces = []
        start, ends = 0, [end for _, end in sentences(text)]
        while start < len(text):
            end = min(start + 1600, len(text))
            if end < len(text):
                last = ends[max(bisect_right(ends, end) - 1, 0)] if ends else 0
                end = last if start + 800 < last <= end else max(text.rfind(" ", start + 800, end), 0) or end
            body = text[start:end]
            while body and not self.fits(prefix + "\n\n" + body):
                end = start + max(1, (end - start) // 2)
                body = text[start:end]
                if end - start == 1 and not self.fits(prefix + "\n\n" + body):
                    raise RequestError("The title or heading exceeds the shared model token budget.")
            if body.strip():
                first = start + len(body) - len(body.lstrip())
                pieces.append((first, first + len(body.strip())))
            start = end
        return pieces

    def prepare(self, raw, filename, mime_type, abandoned):
        with self.extracting(raw, filename, mime_type) as suffix:
            extraction = isolated_extract(raw, suffix, abandoned)
        chunks = self.chunks(extraction, filename)
        return {"status": extraction["status"], "kind": KINDS.get(suffix, "other"), "chunks": chunks, "notes": extraction["notes"],
                **{fact: extraction.get(fact) for fact in ("page_count", "width", "height", "duration_ms")},
                "parser_version": PREPARATION_VERSION}

    def render(self, raw, filename, mime_type, abandoned, frame_times):
        if not re.fullmatch(r"(\d{1,9}(,\d{1,9})*)?", frame_times):
            raise RequestError("Invalid frame times.")
        with self.extracting(raw, filename, mime_type) as suffix:
            return isolated_render(raw, suffix, abandoned, [int(time) for time in frame_times.split(",") if time])

    @contextmanager
    def extracting(self, raw, filename, mime_type):
        """One file at a time, as the suffix that names its kind: the file's own when it is known, else its MIME type's."""
        if not filename or len(filename) > 255 or not 0 < len(raw) <= MAX_INPUT:
            raise RequestError("Invalid filename or input size.")
        if not isinstance(mime_type, str) or len(mime_type) > 255:
            raise RequestError("Invalid file MIME type.")
        suffix = Path(filename).suffix.lower()
        if suffix not in KINDS:
            suffix = SUFFIXES.get(mime_type, ".unknown")
        if not self.extract_gate.acquire(blocking=False):
            raise RequestError("Extraction is busy. Retry shortly.", 503)
        try:
            yield suffix
        finally:
            self.extract_gate.release()

    def embed(self, payload):
        if not isinstance(payload, dict) or set(payload) - {"profile", "kind", "texts"}:
            raise RequestError("Unknown embedding fields.")
        name, kind, texts = payload.get("profile"), payload.get("kind"), payload.get("texts")
        if name not in self.enabled or kind not in {"query", "document"}:
            raise RequestError("Choose an enabled profile and input kind.")
        if name not in self.models:
            raise RequestError("The selected model is unavailable. Provision it and restart the indexer.", 503)
        if not isinstance(texts, list) or not 1 <= len(texts) <= (1 if kind == "query" else 8) or any(not isinstance(text, str) or not text.strip() or len(text) > 20000 for text in texts):
            raise RequestError("Provide one query or one to eight nonempty document texts.")
        if any(not self.fits(text, kind, [name]) for text in texts):
            raise RequestError("Embedding input exceeds its token budget; prepare smaller chunks.")
        prompt = PROFILES[name]["query_prompt" if kind == "query" else "document_prompt"]
        with self.gate.claim(kind == "query"):
            vectors = self.models[name].encode(texts, prompt=prompt, batch_size=1, normalize_embeddings=True,
                                               show_progress_bar=False, convert_to_numpy=True).tolist()
        dimensions = PROFILES[name]["dimensions"]
        if any(len(vector) != dimensions or not all(math.isfinite(value) for value in vector) or not any(vector) for vector in vectors):
            raise RequestError("The embedding runtime returned invalid vectors.", 503)
        # Some checkpoints encode in bfloat16; finish normalization in Python's
        # double precision so the published profile's L2 contract is exact.
        normalized = []
        for vector in vectors:
            magnitude = math.sqrt(sum(component * component for component in vector))
            normalized.append([value / magnitude for value in vector])
        vectors = normalized
        return {"profile": name, "fingerprint": fingerprint(name), "dimensions": dimensions, "vectors": vectors}
