"""What a photo shows and the words in it."""

from __future__ import annotations

import csv
import io
import os
import re
import subprocess
import tempfile

from .extraction import note, outcome, remaining, result
from .passages import Passages
from .profiles import worker_model

MAX_PIXELS = 40_000_000
A4_INCHES = 11.7


def upright(path):
    """The first frame as a person sees it, or None when it is too large."""
    from PIL import Image, ImageOps
    with Image.open(path) as image:
        if image.width * image.height > MAX_PIXELS:
            return None
        image.seek(0)
        image = ImageOps.exif_transpose(image)
        if image.has_transparency_data:
            image = Image.alpha_composite(Image.new("RGBA", image.size, "white"), image.convert("RGBA"))
        return image.convert("RGB")


def read(path):
    from PIL import Image
    image = upright(path)
    if image is None:
        return result("failed", notes=[note("too_large")])
    with Image.open(path) as source:
        notes = [note("first_frame_only")] if getattr(source, "n_frames", 1) > 1 else []
    passages = Passages()
    passages.add(caption(image), alone=True, page=1, kind="caption")
    found, _ = ocr(image, 1, photo=True)
    if found is None:
        notes.append(note("ocr_failed"))
    return outcome(passages.done() + (found or []), notes, page_count=1, width=image.width, height=image.height)


captioner = None


def caption(image):
    global captioner
    import torch
    from transformers import AutoProcessor, Florence2ForConditionalGeneration
    if captioner is None:
        path = worker_model("caption")
        captioner = (AutoProcessor.from_pretrained(path, local_files_only=True),
                     Florence2ForConditionalGeneration.from_pretrained(path, local_files_only=True, dtype=torch.float32).eval())
    processor, model = captioner
    inputs = processor(text="<DETAILED_CAPTION>", images=image, return_tensors="pt")
    with torch.inference_mode():
        tokens = model.generate(**inputs, max_new_tokens=120, num_beams=3, do_sample=False)
    text = processor.batch_decode(tokens, skip_special_tokens=True)[0].strip().removeprefix("The image shows ")
    return text[:1].upper() + text[1:]


def ocr(image, page, languages=None, photo=False):
    """Segments with word boxes and the language they were read in, so the next page needs only that one. The segments
    are None when no language could be read. Texture in a photo reads as scattered letters, so it needs surer words."""
    # Run configured languages independently. Choosing the strongest character-
    # weighted OCR score avoids English-first loss of German/Portuguese accents.
    languages = languages or os.getenv("INDEXER_OCR_LANGUAGES", "eng,por,deu").split(",")
    candidates, failed = [], True
    with tempfile.TemporaryDirectory() as directory:
        path = directory + "/page.png"
        image.save(path)
        # Tesseract judges letter sizes by the resolution, so the image is taken for an A4 page or a screen.
        resolution = max(96, round(max(image.size) / A4_INCHES))
        for language in languages:
            if not language.isalpha() or len(language) > 10:
                continue
            try:
                command = subprocess.run(["tesseract", path, "stdout", "-l", language, "--psm", "3", "--dpi", str(resolution), "tsv"],
                                         capture_output=True, text=True, timeout=max(1, min(20, remaining() - 5)))
            except subprocess.TimeoutExpired:
                continue
            if command.returncode:
                continue
            failed = False
            words = [row for row in csv.DictReader(io.StringIO(command.stdout), delimiter="\t", quoting=csv.QUOTE_NONE)
                     if float(row["conf"]) >= 0 and re.search(r"\w|[&€$£%+–-]", row["text"])]
            if words:
                score = sum(float(word["conf"]) * len(word["text"]) for word in words) / sum(len(word["text"]) for word in words)
                candidates.append((score, language, words))
    if not candidates:
        return (None if failed else []), None
    _, language, words = max(candidates, key=lambda candidate: candidate[0])
    blocks = {}
    for word in words:
        blocks.setdefault((int(word["block_num"]), int(word["par_num"])), []).append(word)
    from .documents import joined
    passages = Passages()
    for block in blocks.values():
        if photo and (sum(float(word["conf"]) for word in block) < 60 * len(block) or not any(re.search(r"[^\W\d_]{3}", word["text"]) for word in block)):
            continue
        placed, line = [], None
        for word in block:
            box = [page, *(round(int(word[key]) / size, 4) for key, size in (("left", image.width), ("top", image.height), ("width", image.width), ("height", image.height)))]
            placed.append((word["text"], box, word["line_num"] != line))
            line = word["line_num"]
        passages.add(*joined(placed), page=page, kind="ocr")
    return passages.done(), [language]
