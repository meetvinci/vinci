"""Inference and canonical preparation, independent from application storage."""

from __future__ import annotations

import math
import os
from pathlib import Path
import re
import threading
from contextlib import contextmanager

from .extraction import MAX_INPUT, isolated_extract
from .profiles import MODEL_FILES, MAX_TOKENS, PREPARATION_VERSION, PROFILES, fingerprint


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
            text = segment["text"]
            heading = ""
            # Split on paragraphs/headings, preserving offsets and table/row provenance.
            for match in re.finditer(r"[^\n]+(?:\n(?!\n|#{1,6} )[^\n]+)*", text):
                paragraph = match.group()
                if paragraph.startswith("#"):
                    heading = paragraph.splitlines()[0].lstrip("# ")
                prefix = title + ("\n" + heading if heading and heading != paragraph else "")
                for start, end in self.split(paragraph, prefix):
                    body = paragraph[start:end]
                    location = {**segment.get("location", {}), "char_start": match.start() + start, "char_end": match.start() + end}
                    if heading:
                        location["heading"] = heading
                    chunks.append({"ordinal": len(chunks), "text": body, "embedding_text": prefix + "\n\n" + body, "location": location})
                    if len(chunks) > 5000:
                        extraction["status"] = "partial"
                        extraction["warnings"].append("Chunk limit reached.")
                        return chunks[:5000]
        if not chunks and title.strip() and extraction["status"] == "empty":
            if not self.fits(title):
                raise RequestError("The title exceeds the shared model token budget.")
            chunks.append({"ordinal": 0, "text": title, "embedding_text": title, "location": {}})
        return chunks

    def split(self, text, prefix):
        """Pieces of `text` of at most 1600 characters, cut at whitespace, that fit every model with `prefix`."""
        pieces = []
        start = 0
        while start < len(text):
            end = min(start + 1600, len(text))
            if end < len(text):
                boundary = text.rfind(" ", start + 800, end)
                if boundary > start:
                    end = boundary
            body = text[start:end]
            while body and not self.fits(prefix + "\n\n" + body):
                end = start + max(1, (end - start) // 2)
                body = text[start:end]
                if end - start == 1 and not self.fits(prefix + "\n\n" + body):
                    raise RequestError("The title or heading exceeds the shared model token budget.")
            pieces.append((start, end))
            start = end
        return pieces

    def prepare(self, raw, filename, mime_type):
        if not filename or len(filename) > 255 or not 0 < len(raw) <= MAX_INPUT:
            raise RequestError("Invalid filename or input size.")
        if not self.extract_gate.acquire(blocking=False):
            raise RequestError("Extraction is busy. Retry shortly.", 503)
        try:
            if not isinstance(mime_type, str) or len(mime_type) > 255:
                raise RequestError("Invalid file MIME type.")
            suffixes = {
                "application/pdf": ".pdf", "application/zip": ".zip", "application/x-zip-compressed": ".zip",
                "application/msword": ".doc", "application/vnd.ms-excel": ".xls", "application/vnd.ms-powerpoint": ".ppt",
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": ".xlsx",
                "application/vnd.openxmlformats-officedocument.presentationml.presentation": ".pptx",
                "image/jpeg": ".jpg", "image/png": ".png", "image/gif": ".gif", "image/webp": ".webp",
                "text/plain": ".txt", "text/markdown": ".md", "text/csv": ".csv", "text/html": ".html",
            }
            suffix = suffixes.get(mime_type)
            if mime_type == "text/plain" and Path(filename).suffix.lower() in {".csv", ".md"}:
                suffix = Path(filename).suffix.lower()
            extraction = isolated_extract(raw, "source" + suffix if suffix else filename)
        finally:
            self.extract_gate.release()
        chunks = self.chunks(extraction, filename) if extraction["status"] in {"ready", "partial", "empty"} else []
        status = "ready" if extraction["status"] == "empty" and chunks else extraction["status"]
        return {"status": status, "chunks": chunks,
                "warnings": extraction.get("warnings", []), "parser_version": PREPARATION_VERSION}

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
