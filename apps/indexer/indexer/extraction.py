"""Bounded extraction. Only the worker receives private temporary paths."""

from __future__ import annotations

import csv
import io
import json
import os
from pathlib import Path, PurePosixPath
import signal
import subprocess
import sys
import tempfile
import zipfile
from html.parser import HTMLParser

MAX_INPUT = 50 * 1024 * 1024
MAX_TEXT = 2 * 1024 * 1024
MAX_ENTRIES = 100
MAX_EXPANDED = 30 * 1024 * 1024
MAX_PAGES = 100
WALL_SECONDS = 110


def result(status, segments=None, warnings=None):
    bounded = []
    remaining = MAX_TEXT
    for segment in segments or []:
        encoded = segment["text"].encode()
        if len(encoded) > remaining:
            if remaining > 0:
                bounded.append({**segment, "text": encoded[:remaining].decode(errors="ignore")})
            return {"status": "partial", "segments": bounded, "warnings": [*(warnings or []), "Extracted text limit reached."]}
        bounded.append(segment)
        remaining -= len(encoded) + 2
    return {"status": status, "segments": bounded, "warnings": warnings or []}


class VisibleHTML(HTMLParser):
    def __init__(self):
        super().__init__()
        self.hidden = 0
        self.parts = []

    def handle_starttag(self, tag, attrs):
        if tag in {"script", "style", "noscript"}:
            self.hidden += 1
        elif tag in {"p", "div", "br", "li", "tr", "h1", "h2", "h3", "h4"}:
            self.parts.append("\n")

    def handle_endtag(self, tag):
        if tag in {"script", "style", "noscript"}:
            self.hidden = max(0, self.hidden - 1)

    def handle_data(self, data):
        if not self.hidden:
            self.parts.append(data)


def decoded(path):
    raw = path.read_bytes()
    if raw.startswith((b"\xff\xfe", b"\xfe\xff")):
        return raw.decode("utf-16")
    try:
        return raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        return raw.decode("cp1252")


def extract(path, depth=0, budget=None):
    budget = budget if budget is not None else {"entries": 0, "bytes": 0}
    if path.stat().st_size > MAX_INPUT:
        return result("failed", warnings=["File exceeds the 50 MiB extraction limit."])
    suffix = path.suffix.lower()
    if suffix == ".zip":
        if depth >= 2:
            return result("unsupported", warnings=["Archive nesting exceeds two levels."])
        segments, warnings, states = [], [], []
        with zipfile.ZipFile(path) as archive, tempfile.TemporaryDirectory() as directory:
            for entry in archive.infolist():
                if entry.is_dir():
                    continue
                budget["entries"] += 1
                budget["bytes"] += entry.file_size
                if budget["entries"] > MAX_ENTRIES or budget["bytes"] > MAX_EXPANDED:
                    warnings.append("Archive entry count or expanded size limit reached.")
                    break
                member = PurePosixPath(entry.filename.replace("\\", "/"))
                if member.is_absolute() or ".." in member.parts or (entry.external_attr >> 16) & 0o170000 == 0o120000:
                    warnings.append("Unsafe archive member was skipped.")
                    continue
                if entry.flag_bits & 1:
                    warnings.append("Encrypted archive member was skipped.")
                    continue
                with archive.open(entry) as stream:
                    payload = stream.read(MAX_INPUT + 1)
                if len(payload) > MAX_INPUT:
                    warnings.append("An archive member exceeds the input limit.")
                    continue
                target = Path(directory) / f"{budget['entries']}{member.suffix}"
                target.write_bytes(payload)
                try:
                    child = extract(target, depth + 1, budget)
                except Exception:
                    child = result("failed", warnings=["An archive member could not be parsed."])
                states.append(child["status"])
                warnings.extend(child["warnings"])
                for segment in child["segments"]:
                    location = dict(segment["location"])
                    location["archive_entry"] = entry.filename + ("/" + location["archive_entry"] if "archive_entry" in location else "")
                    segments.append({"text": segment["text"], "location": location})
        state = "ready" if segments and not warnings and all(s == "ready" for s in states) else "partial" if segments else "unsupported" if warnings else "empty"
        return result(state, segments, warnings)
    if suffix in {".txt", ".md", ".csv", ".html", ".htm", ".json", ".xml", ".log"}:
        text = decoded(path)
        if suffix in {".html", ".htm"}:
            parser = VisibleHTML()
            parser.feed(text)
            text = "".join(parser.parts)
        segments = []
        if suffix == ".csv":
            for row_number, row in enumerate(csv.reader(io.StringIO(text)), start=1):
                segments.append({"text": " | ".join(row), "location": {"row": row_number}})
        else:
            segments = [{"text": text, "location": {"line_start": 1, "line_end": len(text.splitlines())}}]
        return result("ready" if text.strip() else "empty", segments)
    if suffix == ".xlsx":
        import openpyxl
        book = openpyxl.load_workbook(path, read_only=True, data_only=True)
        segments = []
        try:
            for sheet in book:
                for row in sheet:
                    cells = [cell for cell in row if cell.value is not None]
                    if cells:
                        segments.append({"text": " | ".join(f"{cell.coordinate}: {cell.value}" for cell in cells),
                                         "location": {"sheet": sheet.title, "cells": f"{cells[0].coordinate}:{cells[-1].coordinate}"}})
                    if len(segments) > 20000:
                        return result("partial", segments, ["Spreadsheet row limit reached."])
        finally:
            book.close()
        return result("ready" if segments else "empty", segments)
    if suffix in {".doc", ".xls", ".ppt", ".rtf", ".odt", ".ods", ".odp"}:
        extension = {".doc": "docx", ".xls": "xlsx", ".ppt": "pptx", ".rtf": "docx", ".odt": "docx", ".ods": "xlsx", ".odp": "pptx"}[suffix]
        with tempfile.TemporaryDirectory() as directory:
            profile = Path(directory) / "profile"
            converted = subprocess.run(["libreoffice", "-env:UserInstallation=" + profile.as_uri(), "--headless", "--convert-to", extension,
                                        "--outdir", directory, str(path)], capture_output=True, timeout=45)
            target = Path(directory) / (path.stem + "." + extension)
            if converted.returncode or not target.is_file():
                return result("failed", warnings=["Office conversion failed or the document is encrypted."])
            return extract(target, depth, budget)
    if suffix == ".gif":
        from PIL import Image
        with Image.open(path) as image, tempfile.TemporaryDirectory() as directory:
            frames = getattr(image, "n_frames", 1)
            image.seek(0)
            frame = Path(directory) / "frame.png"
            image.convert("RGB").save(frame)
            extracted = extract(frame, depth, budget)
            if frames > 1:
                extracted["status"] = "partial" if any(segment["text"].strip() for segment in extracted["segments"]) else extracted["status"]
                extracted["warnings"].append("Animated GIF: only the first frame was processed.")
            return extracted
    supported = {".pdf", ".docx", ".pptx", ".png", ".jpg", ".jpeg", ".webp", ".tif", ".tiff", ".bmp"}
    if suffix not in supported:
        return result("unsupported", warnings=["Content extraction is unavailable for this format. Name and tags remain searchable."])
    if suffix == ".pdf":
        from pypdf import PdfReader
        reader = PdfReader(path)
        if reader.is_encrypted:
            return result("encrypted", warnings=["A password is required to extract this PDF."])
        if len(reader.pages) > MAX_PAGES:
            return result("failed", warnings=["PDF exceeds the 100 page limit."])
        scanned = [number for number, page in enumerate(reader.pages) if not (page.extract_text() or "").strip()]
        if scanned:
            import pypdfium2
            prepared = docling(path) if len(scanned) < len(reader.pages) else result("empty")
            segments = [segment for segment in prepared["segments"] if segment["location"].get("page", 0) - 1 not in scanned]
            warnings = list(prepared["warnings"])
            with tempfile.TemporaryDirectory() as directory:
                document = pypdfium2.PdfDocument(path)
                try:
                    for number in scanned:
                        page = document[number]
                        bitmap = page.render(scale=3)
                        image_path = Path(directory) / f"{number}.png"
                        bitmap.to_pil().save(image_path)
                        bitmap.close()
                        page.close()
                        extracted = image_ocr(image_path, page=number + 1)
                        segments.extend(extracted["segments"])
                        warnings.extend(extracted["warnings"])
                finally:
                    document.close()
            segments.sort(key=lambda segment: segment["location"].get("page", 0))
            return result("partial" if warnings and segments else "ready" if segments else "empty", segments, warnings)
    if suffix in {".png", ".jpg", ".jpeg", ".webp", ".tif", ".tiff", ".bmp"}:
        return image_ocr(path)
    return docling(path)


def image_ocr(path, page=1):
    from PIL import Image
    # Run configured languages independently. Choosing the strongest character-
    # weighted OCR score avoids English-first loss of German/Portuguese accents.
    languages = os.getenv("INDEXER_OCR_LANGUAGES", "eng,por,deu").split(",")
    candidates = []
    warnings = []
    with Image.open(path) as image:
        if image.width * image.height > 40_000_000:
            return result("failed", warnings=["Image exceeds the 40 megapixel limit."])
        frames = getattr(image, "n_frames", 1)
    for language in languages:
        if not language.isalpha() or len(language) > 10:
            continue
        command = subprocess.run(["tesseract", str(path), "stdout", "-l", language, "--psm", "6", "tsv"],
                                 capture_output=True, text=True, timeout=20)
        if command.returncode:
            warnings.append(f"OCR language {language} is unavailable.")
            continue
        words = [row for row in csv.DictReader(io.StringIO(command.stdout), delimiter="\t", quoting=csv.QUOTE_NONE) if row.get("text", "").strip() and float(row["conf"]) >= 0]
        if not words:
            continue
        score = sum(float(word["conf"]) * len(word["text"]) for word in words) / sum(len(word["text"]) for word in words)
        lines = {}
        for word in words:
            key = (word["block_num"], word["par_num"], word["line_num"])
            lines.setdefault(key, []).append(word)
        segments = []
        for line in lines.values():
            left, top = min(int(word["left"]) for word in line), min(int(word["top"]) for word in line)
            right = max(int(word["left"]) + int(word["width"]) for word in line)
            bottom = max(int(word["top"]) + int(word["height"]) for word in line)
            segments.append({"text": " ".join(word["text"] for word in line), "location": {"page": page, "kind": "ocr",
                             "ocr_language": language, "regions": [{"left": left, "top": top, "right": right, "bottom": bottom, "unit": "pixels"}]}})
        candidates.append((score, segments))
    if frames > 1:
        warnings.append("Multi-frame image: only the first frame was processed.")
    if not candidates:
        return result("failed" if warnings else "empty", warnings=warnings)
    segments = max(candidates, key=lambda candidate: candidate[0])[1]
    return result("partial" if warnings else "ready", segments, warnings)


def docling(path):
    from docling.datamodel.accelerator_options import AcceleratorDevice, AcceleratorOptions
    from docling.datamodel.base_models import InputFormat
    from docling.datamodel.pipeline_options import PdfPipelineOptions, TesseractCliOcrOptions
    from docling.document_converter import DocumentConverter, ImageFormatOption, PdfFormatOption
    options = PdfPipelineOptions(
        enable_remote_services=False, allow_external_plugins=False, document_timeout=95,
        do_ocr=True, do_picture_description=False, do_picture_classification=False,
        accelerator_options=AcceleratorOptions(num_threads=2, device=AcceleratorDevice.CPU),
        ocr_options=TesseractCliOcrOptions(lang=os.getenv("INDEXER_OCR_LANGUAGES", "eng,por,deu").split(",")),
    )
    if os.getenv("DOCLING_ARTIFACTS_PATH"):
        options.artifacts_path = Path(os.environ["DOCLING_ARTIFACTS_PATH"])
    converter = DocumentConverter(format_options={InputFormat.PDF: PdfFormatOption(pipeline_options=options),
                                                  InputFormat.IMAGE: ImageFormatOption(pipeline_options=options)})
    conversion = converter.convert(path, raises_on_error=False, max_num_pages=MAX_PAGES, max_file_size=MAX_INPUT)
    if conversion.document is None:
        return result("failed", warnings=["Document parsing failed."])
    segments = []
    for item, _ in conversion.document.iterate_items():
        text = getattr(item, "text", None)
        if not text and hasattr(item, "export_to_markdown"):
            text = item.export_to_markdown(doc=conversion.document)
        if not text:
            continue
        provenance = getattr(item, "prov", [])
        location = {"kind": str(item.label)}
        if provenance:
            location["page"] = provenance[0].page_no
            if path.suffix.lower() == ".pptx":
                location["slide"] = provenance[0].page_no
            location["regions"] = [value.model_dump(mode="json") for value in provenance]
        segments.append({"text": text, "location": location})
    if not segments:
        text = conversion.document.export_to_markdown()
        if text.strip():
            segments = [{"text": text, "location": {}}]
    status = conversion.status.value
    warnings = [] if status == "success" else ["Some content could not be extracted."]
    return result("ready" if segments and status == "success" else "partial" if segments else "empty" if status == "success" else "failed", segments, warnings)


def isolated_extract(payload, filename):
    suffix = Path(filename).suffix.lower()
    if len(suffix) > 12:
        suffix = ".unknown"
    with tempfile.TemporaryDirectory(prefix="vinci-indexer-") as directory:
        source = Path(directory) / ("source" + suffix)
        output = Path(directory) / "result.json"
        source.write_bytes(payload)
        env = {**os.environ, "HF_HUB_OFFLINE": "1", "TRANSFORMERS_OFFLINE": "1", "OMP_NUM_THREADS": "2", "OMP_THREAD_LIMIT": "2"}
        process = subprocess.Popen([sys.executable, "-m", "indexer.extraction", str(source), str(output)],
                                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, env=env, start_new_session=True)
        try:
            process.wait(timeout=WALL_SECONDS)
        except subprocess.TimeoutExpired:
            os.killpg(process.pid, signal.SIGKILL)
            process.wait()
            return result("failed", warnings=["Extraction exceeded its time limit. You can retry this file."])
        if process.returncode or not output.exists() or output.stat().st_size > 8 * MAX_TEXT:
            return result("failed", warnings=["Extraction failed within its resource limit."])
        return json.loads(output.read_text())


if __name__ == "__main__":
    import resource
    resource.setrlimit(resource.RLIMIT_CPU, (100, 105))
    resource.setrlimit(resource.RLIMIT_FSIZE, (64 * 1024 * 1024, 64 * 1024 * 1024))
    resource.setrlimit(resource.RLIMIT_NOFILE, (256, 256))
    try:
        extracted = extract(Path(sys.argv[1]))
    except Exception:
        extracted = result("failed", warnings=["The document could not be parsed. It may be damaged or password protected."])
    Path(sys.argv[2]).write_text(json.dumps(extracted, ensure_ascii=False))
