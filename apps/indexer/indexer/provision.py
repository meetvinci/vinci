"""Explicit model provisioning; serving never initiates model downloads."""

import os
import fnmatch
import shutil
from pathlib import Path
from huggingface_hub import snapshot_download
from .profiles import EXTRACTION_MODELS, MODEL_FILES, PROFILES, WORKER_MODELS, worker_model


def main():
    for definition in PROFILES.values():
        snapshot_download(definition["model"], revision=definition["revision"], allow_patterns=MODEL_FILES)
    for name in WORKER_MODELS:
        worker_model(name, local=False)
    artifacts = Path(os.getenv("DOCLING_ARTIFACTS_PATH", "/models/docling"))
    for repository, (revision, patterns) in EXTRACTION_MODELS.items():
        snapshot = snapshot_download(repository, revision=revision, allow_patterns=patterns)
        target = artifacts / repository.replace("/", "--")
        target.mkdir(parents=True, exist_ok=True)
        # Materialize only the pinned parser artifacts, independent of HF's
        # mutable main refs and cache symlink layout.
        for source in Path(snapshot).rglob("*"):
            relative = source.relative_to(snapshot)
            if source.is_file() and any(fnmatch.fnmatch(relative.as_posix(), pattern) for pattern in patterns):
                destination = target / relative
                destination.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(source, destination)


if __name__ == "__main__":
    main()
