"""Bounded reading and rendering. Only the worker receives private temporary paths."""

from __future__ import annotations

from contextlib import suppress
import io
import json
import os
from pathlib import Path, PurePosixPath
import signal
import subprocess
import sys
import tempfile
import time
import zipfile

MAX_INPUT = 50 * 1024 * 1024
MAX_TEXT = 2 * 1024 * 1024
MAX_OUTPUT = 64 * 1024 * 1024
MAX_ENTRIES = 100
MAX_EXPANDED = 30 * 1024 * 1024
WALL_SECONDS = 110
TRANSCRIPTION_SECONDS = 45 * 60
THREADS = 2
# Set by the worker process.
DEADLINE = 0.0

KINDS = {suffix: kind for kind, suffixes in {
    "pdf": ".pdf",
    "document": ".doc .docx .rtf .odt",
    "slides": ".ppt .pptx .odp",
    "sheet": ".xls .xlsx .ods .csv .tsv",
    "image": ".png .jpg .jpeg .webp .gif .tif .tiff .bmp",
    "audio": ".mp3 .wav .m4a .ogg .oga .opus .flac .aac",
    "video": ".mp4 .m4v .mov .webm .mkv .avi",
    "email": ".eml",
    "web": ".html .htm",
    "text": ".txt .md .log",
    "data": ".json .xml",
    "archive": ".zip",
}.items() for suffix in suffixes.split()}


def note(code, pages=None):
    return {"code": code, **({"pages": pages} if pages else {})}


def result(status, segments=None, notes=None, **facts):
    """`facts` are page_count, width, height and duration_ms. Notes of one code become one."""
    merged, bounded, remaining = {}, [], MAX_TEXT
    for item in notes or []:
        merged.setdefault(item["code"], set()).update(item.get("pages", []))
    for segment in segments or []:
        size = len(segment["text"].encode())
        if size > remaining:
            status = "partial"
            merged.setdefault("text_limit", set())
            # A log or minified file is one segment.
            text = segment["text"].encode()[:remaining].decode(errors="ignore")
            if text.strip():
                bounded.append({**segment, "text": text, "embedding": None})
            break
        bounded.append(segment)
        remaining -= size
    return {"status": status, "segments": bounded, "notes": [note(code, sorted(pages)) for code, pages in merged.items()], **facts}


def outcome(segments, notes=None, **facts):
    return result("partial" if segments and notes else "ready" if segments else "failed" if notes else "empty", segments, notes, **facts)


def remaining():
    return DEADLINE - time.monotonic()


def extract(path, depth=0, budget=None):
    from . import documents, images, media, text
    suffix = path.suffix.lower()
    kind = KINDS.get(suffix)
    if kind == "archive":
        return archive(path, depth, budget if budget is not None else {"entries": 0, "bytes": 0})
    if kind == "pdf":
        return documents.pdf(path)
    if kind in {"document", "slides"}:
        return documents.office(path, kind == "slides")
    if kind == "image":
        return images.read(path)
    if kind in {"audio", "video"}:
        return media.transcribe(path, kind)
    if suffix in {".csv", ".tsv"}:
        return text.delimited(path)
    if kind == "sheet":
        return documents.sheet(path)
    if kind == "email":
        return text.email(path)
    if kind:
        return text.plain(path)
    return result("unsupported", notes=[note("unsupported")])


def archive(path, depth, budget):
    if depth >= 2:
        return result("unsupported", notes=[note("archive_skipped")])
    segments, notes = [], []
    with zipfile.ZipFile(path) as bundle, tempfile.TemporaryDirectory() as directory:
        for entry in bundle.infolist():
            if entry.is_dir():
                continue
            budget["entries"] += 1
            budget["bytes"] += entry.file_size
            if budget["entries"] > MAX_ENTRIES or budget["bytes"] > MAX_EXPANDED:
                notes.append(note("too_large"))
                break
            member = PurePosixPath(entry.filename.replace("\\", "/"))
            if member.is_absolute() or ".." in member.parts or (entry.external_attr >> 16) & 0o170000 == 0o120000 or entry.flag_bits & 1:
                notes.append(note("archive_skipped"))
                continue
            target = Path(directory) / f"{budget['entries']}{member.suffix}"
            try:
                target.write_bytes(bundle.read(entry))
                child = extract(target, depth + 1, budget)
            except Exception:
                child = result("failed")
            if child["status"] not in {"ready", "empty"}:
                notes.append(note("archive_skipped"))
            for segment in child["segments"]:
                location = segment["location"]
                location["archive_entry"] = entry.filename + ("/" + location["archive_entry"] if "archive_entry" in location else "")
                segments.append({**segment, "boxes": []})
    return outcome(segments, notes) if segments or not notes else result("unsupported", notes=notes)


def isolated(action, payload, suffix, abandoned, frame_times=()):
    """Runs `action` in its own process, which returns its model memory when it ends. Ends it once `abandoned()`: the
    next file need not wait for one nobody asks for any more. Returns the output file's bytes, or the note that says why
    there is none."""
    seconds = TRANSCRIPTION_SECONDS if action == "extract" and KINDS.get(suffix) in {"audio", "video"} else WALL_SECONDS
    with tempfile.TemporaryDirectory(prefix="vinci-indexer-") as directory:
        source = Path(directory) / ("source" + suffix)
        output = Path(directory) / "output"
        source.write_bytes(payload)
        env = {**os.environ, "HF_HUB_OFFLINE": "1", "TRANSFORMERS_OFFLINE": "1",
               "OMP_NUM_THREADS": str(THREADS), "OMP_THREAD_LIMIT": str(THREADS)}
        process = subprocess.Popen([sys.executable, "-m", "indexer.worker", action, str(source), str(output), str(seconds), *map(str, frame_times)],
                                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, env=env, start_new_session=True)
        end = time.monotonic() + seconds
        try:
            while process.poll() is None:
                if time.monotonic() > end or abandoned():
                    return note("time_limit")
                with suppress(subprocess.TimeoutExpired):
                    process.wait(timeout=0.5)
        finally:
            # LibreOffice or Tesseract may outlive a worker that was killed.
            with suppress(ProcessLookupError):
                os.killpg(process.pid, signal.SIGKILL)
            process.wait()
        if process.returncode or not output.exists():
            return note("time_limit" if process.returncode == -signal.SIGXCPU else "too_large" if process.returncode == -signal.SIGKILL else "damaged")
        return output.read_bytes()


def isolated_extract(payload, suffix, abandoned):
    output = isolated("extract", payload, suffix, abandoned)
    return result("failed", notes=[output]) if isinstance(output, dict) else json.loads(output)


def isolated_render(payload, suffix, abandoned, frame_times):
    """A zip of the pages and their manifest. A file that cannot be drawn has none."""
    output = isolated("render", payload, suffix, abandoned, frame_times)
    if isinstance(output, bytes):
        return output
    empty = io.BytesIO()
    with zipfile.ZipFile(empty, "w") as bundle:
        bundle.writestr("manifest.json", json.dumps({"pages": []}))
    return empty.getvalue()
