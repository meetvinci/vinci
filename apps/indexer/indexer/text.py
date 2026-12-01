"""Text, markup, delimited rows and email."""

from __future__ import annotations

import csv
from email import policy
from email.parser import BytesParser
from html.parser import HTMLParser
import io
import re

from .extraction import note, outcome, result
from .passages import Passages

MAX_ROWS = 20000


class VisibleHTML(HTMLParser):
    def __init__(self):
        super().__init__()
        self.hidden = 0
        self.parts = []

    def handle_starttag(self, tag, attrs):
        if tag in {"script", "style", "noscript"}:
            self.hidden += 1
        elif tag in {"title", "h1", "h2", "h3", "h4", "h5", "h6"}:
            self.parts.append("\n\n# ")
        elif tag in {"p", "div", "ul", "ol", "table", "section", "article", "blockquote"}:
            self.parts.append("\n\n")
        elif tag in {"br", "li", "tr"}:
            self.parts.append("\n")

    def handle_endtag(self, tag):
        if tag in {"script", "style", "noscript"}:
            self.hidden = max(0, self.hidden - 1)
        elif tag in {"title", "h1", "h2", "h3", "h4", "h5", "h6", "p", "ul", "ol", "table"}:
            self.parts.append("\n\n")
        elif tag in {"td", "th"}:
            self.parts.append(" ")

    def handle_data(self, data):
        if not self.hidden:
            self.parts.append(re.sub(r"\s+", " ", data))


def visible(html):
    parser = VisibleHTML()
    parser.feed(html)
    return re.sub(r"\n{3,}", "\n\n", re.sub(r"[ \t]*\n[ \t]*", "\n", "".join(parser.parts)))


def decoded(path):
    raw = path.read_bytes()
    if raw.startswith((b"\xff\xfe", b"\xfe\xff")):
        return raw.decode("utf-16")
    try:
        return raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        return raw.decode("cp1252")


def paragraphs(text, passages, headings=True, lines=False, **location):
    end = line = 0
    for match in re.finditer(r"[^\n]+(?:\n(?!\n|#{1,6} )[^\n]+)*", text):
        body, start = match.group(), match.start()
        if not body.strip():
            continue
        # The gap to the paragraph before, so a shared segment keeps the lines of the file.
        gap, end = text[end:start], match.end()
        line += gap.count("\n")
        if lines:
            location = {**location, "line_start": line + 1, "line_end": line + 1 + body.count("\n")}
        line += body.count("\n")
        title, _, rest = body.partition("\n") if headings and re.match(r"#{1,6} ", body) else ("", "", body)
        if title:
            passages.heading(title.lstrip("# ").strip(), **location)
            if lines:
                location["line_start"] += 1
            gap = "\n"
        if rest.strip():
            passages.add(rest, gap=gap, **location)


def plain(path):
    text = decoded(path)
    suffix = path.suffix.lower()
    passages = Passages()
    if suffix in {".html", ".htm"}:
        paragraphs(visible(text), passages)
    else:
        paragraphs(text, passages, headings=suffix == ".md", lines=True)
    return outcome(passages.done())


def rows(entries, **location):
    """One segment per row of `(number, [(coordinate, column, value)])`. The embedded text names each value's column
    by the first row."""
    segments, names = [], {}
    for number, cells in entries:
        cells = [(coordinate, column, value) for coordinate, column, value in cells if value.strip()]
        if not cells:
            continue
        if len(segments) == MAX_ROWS:
            return segments, [note("text_limit")]
        labelled = "\n".join(f"{names[column]}: {value}" if column in names else value for _, column, value in cells)
        names = names or {column: value for _, column, value in cells}
        segments.append({"text": " | ".join(value for _, _, value in cells), "heading": None, "boxes": [], "embedding": labelled,
                         "location": {**location, "row": number, "cells": [[coordinate, value] for coordinate, _, value in cells]}})
    return segments, []


def delimited(path):
    from openpyxl.utils import get_column_letter
    text = decoded(path)
    try:
        delimiter = csv.Sniffer().sniff(text[:8192], ",;\t|").delimiter
    except csv.Error:
        delimiter = "\t" if path.suffix.lower() == ".tsv" else ","
    segments, notes = rows((number, [(f"{get_column_letter(column)}{number}", column, value) for column, value in enumerate(row, start=1)])
                           for number, row in enumerate(csv.reader(io.StringIO(text), delimiter=delimiter), start=1))
    return outcome(segments, notes)


def email(path):
    message = BytesParser(policy=policy.default).parsebytes(path.read_bytes())
    attached = [part.get_filename() for part in message.iter_attachments()]
    headers = [f"{name}: {message[name]}" for name in ("From", "To", "Cc", "Subject", "Date") if message[name]]
    names = ", ".join(name for name in attached if name)
    passages = Passages()
    if headers:
        passages.add("\n".join([*headers, *([f"Attachments: {names}"] if names else [])]), alone=True, kind="email")
    body = message.get_body(("plain", "html"))
    if body:
        content = body.get_content()
        passages.title = str(message["Subject"] or "").strip() or None
        paragraphs(visible(content) if body.get_content_subtype() == "html" else content.replace("\r\n", "\n"), passages,
                   headings=body.get_content_subtype() == "html", kind="email")
    segments = passages.done()
    return result("ready" if segments else "empty", segments, [note("attachments_skipped")] if attached else [])
