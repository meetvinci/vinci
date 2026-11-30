"""Draws a file's pages as a zip of WebP images with their sizes."""

from __future__ import annotations

import io
import json
import tempfile
import zipfile

from . import documents, images, media
from .extraction import KINDS, remaining

MAX_FRAMES = 40
MAX_TOTAL = 60 * 1024 * 1024
PAGE_PIXELS = 1400
IMAGE_PIXELS = 2000


def render(path, output, frame_times):
    with zipfile.ZipFile(output, "w") as bundle, tempfile.TemporaryDirectory() as directory:
        pages, total = [], 0
        for number, (image, limit, facts) in enumerate(drawn(path, frame_times, directory), start=1):
            image.thumbnail((limit, limit))
            encoded = io.BytesIO()
            image.save(encoded, "WEBP", quality=80)
            total += encoded.tell()
            if total > MAX_TOTAL or remaining() < 5:
                break
            bundle.writestr(f"{number}.webp", encoded.getvalue())
            pages.append({"number": number, "width": image.width, "height": image.height, **facts})
        bundle.writestr("manifest.json", json.dumps({"pages": pages}))


def drawn(path, frame_times, directory):
    """`(image, longest side, manifest facts)` per page."""
    kind = KINDS.get(path.suffix.lower())
    if kind == "image":
        image = images.upright(path)
        if image:
            yield image, IMAGE_PIXELS, {}
    if kind == "video":
        for time, image in media.frames(path, frame_times[:MAX_FRAMES]):
            yield image, PAGE_PIXELS, {"time_ms": time}
    if kind in {"document", "slides"}:
        path = None if documents.encrypted(path) else documents.converted(path, "pdf", directory)
    if path and kind in {"pdf", "document", "slides"}:
        document = documents.opened(path)
        for number in range(min(len(document or ()), documents.MAX_PAGES)):
            page = document[number]
            yield page.render(scale=PAGE_PIXELS / max(page.get_size())).to_pil(), PAGE_PIXELS, {}
