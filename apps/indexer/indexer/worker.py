"""The process that reads or renders one file within its time, CPU and output limits."""

import json
from pathlib import Path
import resource
import sys
import time

from . import extraction
from .render import render


def main():
    action, source, output, seconds, *frame_times = sys.argv[1:]
    # Docling's own threads use more than the models' share; the wall limit ends the process first.
    limit = int(seconds) * extraction.THREADS * 2
    extraction.DEADLINE = time.monotonic() + int(seconds)
    resource.setrlimit(resource.RLIMIT_CPU, (limit, limit + 5))
    resource.setrlimit(resource.RLIMIT_FSIZE, (extraction.MAX_OUTPUT, extraction.MAX_OUTPUT))
    resource.setrlimit(resource.RLIMIT_NOFILE, (256, 256))
    if action == "render":
        render(Path(source), Path(output), [int(value) for value in frame_times])
    else:
        Path(output).write_text(json.dumps(extraction.extract(Path(source)), ensure_ascii=False, separators=(",", ":")))


if __name__ == "__main__":
    main()
