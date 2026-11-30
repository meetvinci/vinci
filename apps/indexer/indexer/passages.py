"""Collects text in reading order: neighbouring short blocks under one heading share a segment."""

from __future__ import annotations

import re

PASSAGE = 800
ABBREVIATION = re.compile(r"(?:^|[\s(])(?:[^\W\d_]|\d+|[Nn]o|[Nn]r|[Aa]rt|[Aa]bs|[Pp]ág|[Dd]r|[Dd]ra|[Ss]r|[Ss]ra|[Mm]r|[Mm]rs|[Ss]t|Ltd|Lda|Inc|vs|etc|e\.g|i\.e|z\.\s?B|ca|bzw|inkl|approx)\.$")
OPENING = re.compile(r"[ (\[\"'“„«]*")


class Passages:
    def __init__(self):
        self.segments = []
        self.title = None
        self.unfollowed = None
        self.open = None

    def heading(self, text, boxes=(), **location):
        self.close()
        if self.unfollowed and self.unfollowed["text"] != text:
            self.segments.append(self.unfollowed)
        self.title = text
        self.unfollowed = {"text": text, "heading": None, "boxes": list(boxes), "location": location}

    def add(self, text, boxes=(), gap="\n", alone=False, **location):
        self.unfollowed = None
        shared = self.open and not alone and all(self.open["location"].get(key) == location.get(key) for key in ("page", "archive_entry"))
        if shared and len(self.open["text"]) + len(gap) + len(text) <= PASSAGE:
            offset = len(self.open["text"]) + len(gap)
            self.open["text"] += gap + text
            self.open["boxes"] += [[start + offset, end + offset, *place] for start, end, *place in boxes]
            return
        self.close()
        self.open = {"text": text, "heading": self.title, "boxes": list(boxes), "location": location}
        if alone:
            self.close()

    def close(self):
        if self.open:
            self.segments.append(self.open)
        self.open = None

    def done(self):
        self.close()
        if self.unfollowed:
            self.segments.append(self.unfollowed)
        return self.segments


def sentences(text):
    """Offsets of the sentences. A line break ends one, so list items and table rows stand alone. Runs on
    a whole file's text, so what it looks at around each full stop is bounded."""
    ranges, start = [], 0
    for match in [*re.finditer(r"[.!?…]+[\"'”’»)\]]*(?=\s)|[。！？]|\n", text), None]:
        end = match.end() if match else len(text)
        if match and match.group().startswith("."):
            opened = OPENING.match(text, end).end()
            following = text[opened:opened + 1]
            if following.islower() or ABBREVIATION.search(text[max(start, end - 16):end]):
                continue
        body = text[start:end]
        if body.strip():
            first = start + len(body) - len(body.lstrip())
            ranges.append([first, first + len(body.strip())])
        start = end
    return ranges
