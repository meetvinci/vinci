"""PDF and Office documents. Words and their boxes come from the PDF; docling says which words belong together."""

from __future__ import annotations

from datetime import datetime, time
import os
from pathlib import Path
import subprocess
import tempfile

from .extraction import THREADS, note, outcome, remaining, result
from .passages import Passages

MAX_PAGES = 100
MANY_SCANS = 20
# A document loads nothing from outside itself (the network goes to a proxy that is not there) and runs no macro.
OFFICE_SETTINGS = '<oor:items xmlns:oor="http://openoffice.org/2001/registry">' + "".join(
    f'<item oor:path="/org.openoffice.{path}"><prop oor:name="{name}" oor:op="fuse"><value>{value}</value></prop></item>' for path, name, value in (
        ("Office.Common/Security/Scripting", "BlockUntrustedRefererLinks", "true"),
        ("Office.Common/Security/Scripting", "DisableMacrosExecution", "true"),
        ("Inet/Settings", "ooInetProxyType", 2),
        ("Inet/Settings", "ooInetHTTPProxyName", "127.0.0.1"), ("Inet/Settings", "ooInetHTTPProxyPort", 9),
        ("Inet/Settings", "ooInetHTTPSProxyName", "127.0.0.1"), ("Inet/Settings", "ooInetHTTPSProxyPort", 9),
        ("Inet/Settings", "ooInetNoProxy", ""))) + "</oor:items>"
LIGATURES = str.maketrans({"ﬀ": "ff", "ﬁ": "fi", "ﬂ": "fl", "ﬃ": "ffi", "ﬄ": "ffl", "ﬅ": "st", "ﬆ": "st"})


def encrypted(path):
    """An Office file with a password is an OLE container around the encrypted package."""
    raw = path.read_bytes()
    return raw.startswith(b"\xd0\xcf\x11\xe0") and "EncryptedPackage".encode("utf-16-le") in raw


def converted(path, extension, directory):
    profile = Path(directory) / "profile"
    (profile / "user").mkdir(parents=True, exist_ok=True)
    (profile / "user/registrymodifications.xcu").write_text(OFFICE_SETTINGS)
    process = subprocess.run(["soffice", "-env:UserInstallation=" + profile.as_uri(), "--headless", "--convert-to", extension,
                              "--outdir", directory, str(path)], capture_output=True, timeout=min(60, remaining()))
    target = Path(directory) / (path.stem + "." + extension)
    return target if not process.returncode and target.is_file() else None


def office(path, slides):
    if encrypted(path):
        return result("encrypted", notes=[note("encrypted")])
    with tempfile.TemporaryDirectory() as directory:
        target = converted(path, "pdf", directory)
        return pdf(target, slides) if target else result("failed", notes=[note("damaged")])


def sheet(path):
    import openpyxl
    from .text import rows
    if encrypted(path):
        return result("encrypted", notes=[note("encrypted")])
    if path.suffix.lower() != ".xlsx":
        with tempfile.TemporaryDirectory() as directory:
            target = converted(path, "xlsx", directory)
            return sheet(target) if target else result("failed", notes=[note("damaged")])
    book = openpyxl.load_workbook(path, read_only=True, data_only=True)
    segments, notes = [], []
    try:
        for page in book.worksheets:
            filled = ([cell for cell in row if cell.value is not None] for row in page)
            found, limits = rows(((cells[0].row, [(cell.coordinate, cell.column, shown(cell.value)) for cell in cells]) for cells in filled if cells),
                                 sheet=page.title)
            segments += found
            notes += limits
    finally:
        book.close()
    return outcome(segments, notes)


def shown(value):
    return str(value.date() if isinstance(value, datetime) and value.time() == time() else value)


def opened(path):
    """The document, or None when it needs a password."""
    import pypdfium2
    try:
        return pypdfium2.PdfDocument(path)
    except pypdfium2.PdfiumError as error:
        if "password" in str(error).lower():
            return None
        raise


def pdf(path, slides=False):
    from .images import ocr
    document = opened(path)
    if document is None:
        return result("encrypted", notes=[note("encrypted")])
    notes, words, read = [], {}, {}
    try:
        facts = {"page_count": len(document), **dict(zip(("width", "height"), map(round, document[0].get_size())))}
        pages = range(1, min(len(document), MAX_PAGES) + 1)
        if len(document) > MAX_PAGES:
            notes.append(note("too_many_pages"))
        for number in pages:
            words[number] = page_words(document[number - 1], number)
        written = [number for number in pages if words[number]]
        if written:
            read = laid_out(path, words, pages, slides)
        languages = None
        for number in pages:
            if words[number]:
                # A page docling did not reach or could not place still has its words.
                if not read.get(number):
                    passages = Passages()
                    passages.add(*joined(words[number]), page=number)
                    read[number] = passages.done()
                continue
            if remaining() < 20:
                notes += [note("time_limit"), note("pages_unreadable", [number])]
                continue
            # A short document may change its language between pages; a long one has no time to try them all.
            found, read_in = ocr(document[number - 1].render(scale=3).to_pil(), number, languages)
            languages = read_in if len(words) - len(written) > MANY_SCANS else None
            if found is None:
                notes += [note("ocr_failed"), note("pages_unreadable", [number])]
            read[number] = found or []
    finally:
        document.close()
    segments = [segment for number in pages for segment in read.get(number, [])]
    if slides:
        for segment in segments:
            segment["location"]["slide"] = segment["location"]["page"]
    return outcome(segments, notes, **facts)


def page_words(page, number):
    """Every word in reading order as `(text, box, starts a line)`, with fractions of the page as it is shown."""
    import ctypes
    import pypdfium2.raw as pdfium
    scale = 1_000_000

    def shown_at(x, y):
        left, top = ctypes.c_int(), ctypes.c_int()
        pdfium.FPDF_PageToDevice(page, 0, 0, scale, scale, 0, x, y, left, top)
        return left.value / scale, top.value / scale

    textpage = page.get_textpage()
    words, text, corners, line, rectangle = [], "", [], True, pdfium.FS_RECTF()

    def finish():
        nonlocal text, corners, line
        visible = text.encode("utf-16", "surrogatepass").decode("utf-16", "replace").translate(LIGATURES)
        xs, ys = [min(max(x, 0), 1) for x, _ in corners], [min(max(y, 0), 1) for _, y in corners]
        # Words outside the crop box are not on the page a person sees.
        if visible and xs and max(xs) > min(xs) and max(ys) > min(ys):
            words.append((visible, [number, *(round(value, 4) for value in (min(xs), min(ys), max(xs) - min(xs), max(ys) - min(ys)))], line))
            line = False
        text, corners = "", []

    for index in range(textpage.count_chars()):
        character = chr(pdfium.FPDFText_GetUnicode(textpage, index))
        # Symbol fonts put their bullets in the private use area.
        if character.isspace() or character == "\0" or "\ue000" <= character <= "\uf8ff":
            finish()
            line = line or character in "\r\n"
            continue
        # pdfium runs a word hyphenated at a line end on into the next line.
        hyphenated = pdfium.FPDFText_IsHyphen(textpage, index) == 1
        text += "-" if hyphenated or character in "\x02\xad" else character
        if pdfium.FPDFText_GetLooseCharBox(textpage, index, rectangle):
            corners += [shown_at(rectangle.left, rectangle.top), shown_at(rectangle.right, rectangle.bottom)]
        if hyphenated:
            finish()
            line = True
    finish()
    textpage.close()
    return words


def joined(words):
    """The words as one text with their offsets. A word hyphenated at a line end is joined again."""
    text, boxes = "", []
    for word, box, line in words:
        if text.endswith("-") and line and word[0].islower() and len(text) > 1 and text[-2].isalpha():
            text = text[:-1]
            boxes[-1][1] -= 1
        elif text:
            text += " "
        boxes.append([len(text), len(text) + len(word), *box])
        text += word
    return text, boxes


def laid_out(path, words, pages, slides):
    """Segments by page from docling's layout, empty when docling cannot read the file."""
    from docling.datamodel.accelerator_options import AcceleratorDevice, AcceleratorOptions
    from docling.datamodel.base_models import InputFormat
    from docling.datamodel.pipeline_options import PdfPipelineOptions, TesseractCliOcrOptions
    from docling.document_converter import DocumentConverter, PdfFormatOption
    from docling_core.types.doc import ContentLayer
    options = PdfPipelineOptions(
        enable_remote_services=False, allow_external_plugins=False, document_timeout=max(5, remaining() - 35),
        do_ocr=True, do_picture_description=False, do_picture_classification=False,
        accelerator_options=AcceleratorOptions(num_threads=THREADS, device=AcceleratorDevice.CPU),
        ocr_options=TesseractCliOcrOptions(lang=os.getenv("INDEXER_OCR_LANGUAGES", "eng,por,deu").split(",")),
    )
    if os.getenv("DOCLING_ARTIFACTS_PATH"):
        options.artifacts_path = Path(os.environ["DOCLING_ARTIFACTS_PATH"])
    converter = DocumentConverter(allowed_formats=[InputFormat.PDF], format_options={InputFormat.PDF: PdfFormatOption(pipeline_options=options)})
    document = converter.convert(path, raises_on_error=False, page_range=(pages.start, pages.stop - 1)).document
    if document is None:
        return {}
    items = [item for item, _ in document.iterate_items(traverse_pictures=True, included_content_layers=set(ContentLayer)) if getattr(item, "prov", None)]
    regions = {}
    for index, item in enumerate(items):
        for place in item.prov:
            left, top, right, bottom = fractions(place.bbox, document.pages[place.page_no].size)
            regions.setdefault(place.page_no, []).append((left, top, right, bottom, index))
    held, unplaced = {}, {}
    for number in regions:
        for word in words[number]:
            index = region_of(word, regions[number])
            (unplaced.setdefault(number, []) if index is None else held.setdefault(index, [])).append(word)
    passages, page = Passages(), None
    for index, item in enumerate(items):
        number = item.prov[0].page_no
        # Running headers and footers say nothing about their page.
        if not words[number] or item.content_layer is ContentLayer.FURNITURE:
            continue
        if slides and number != page:
            passages.close()
            passages.title = None
        page = number
        if index not in held:
            # Text inside a picture, which docling read with OCR: the picture's region is its place.
            text = (getattr(item, "text", "") or "").strip()
            if text:
                left, top, right, bottom = fractions(item.prov[0].bbox, document.pages[number].size)
                passages.add(text, [[0, len(text), number, left, top, round(right - left, 4), round(bottom - top, 4)]], page=number)
            continue
        cells = item.data.table_cells if hasattr(item, "data") else []
        if cells:
            passages.add(*table(cells, held[index], document.pages[number].size), alone=True, page=number)
        elif str(item.label) in {"section_header", "title"}:
            text, boxes = joined(held[index])
            passages.heading(text, boxes, page=number)
        else:
            passages.add(*joined(held[index]), page=number)
    for number, rest in unplaced.items():
        passages.title = None
        passages.add(*joined(rest), alone=True, page=number)
    read = {}
    for segment in passages.done():
        read.setdefault(segment["location"]["page"], []).append(segment)
    return read


def fractions(box, size):
    box = box.to_top_left_origin(size.height)
    return tuple(round(value, 4) for value in (box.l / size.width, box.t / size.height, box.r / size.width, box.b / size.height))


def region_of(word, regions):
    """The smallest region around the word's centre."""
    _, (_, x, y, width, height), _ = word
    x, y, margin = x + width / 2, y + height / 2, 0.004
    around = [((right - left) * (bottom - top), index) for left, top, right, bottom, index in regions
              if left - margin <= x <= right + margin and top - margin <= y <= bottom + margin]
    return min(around)[1] if around else None


def table(cells, words, size):
    """A line per row with its cells in order."""
    regions = [(*fractions(cell.bbox, size), index) for index, cell in enumerate(cells) if cell.bbox]
    held = {}
    for word in words:
        index = region_of(word, regions)
        if index is None and regions:
            _, (_, x, y, width, height), _ = word
            index = min(regions, key=lambda region: abs((region[0] + region[2]) / 2 - x - width / 2) + 4 * abs((region[1] + region[3]) / 2 - y - height / 2))[4]
        held.setdefault(index, []).append(word)
    text, boxes, row = "", [], None
    for index in sorted(held, key=lambda index: (cells[index].start_row_offset_idx, cells[index].start_col_offset_idx) if index is not None else (0, 0)):
        number = cells[index].start_row_offset_idx if index is not None else 0
        text += "" if row is None else " | " if number == row else "\n"
        row = number
        body, places = joined(held[index])
        boxes += [[start + len(text), end + len(text), *place] for start, end, *place in places]
        text += body
    return text, boxes
