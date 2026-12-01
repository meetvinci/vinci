"""Immutable inference registry; changes require a new fingerprint/collection."""

import hashlib
import json
from pathlib import Path

from huggingface_hub import snapshot_download

# Bump preparation version when these parser artifacts or chunking change.
PREPARATION_VERSION = "v3"
EXTRACTION_MODELS = {
    "docling-project/docling-layout-heron": ("8f39ad3c0b4c58e9c2d2c84a38465abf757272d8", ["*.json", "*.safetensors"]),
    "docling-project/docling-models": ("fc0f2d45e2218ea24bce5045f58a389aed16dc23", ["model_artifacts/tableformer/*"]),
}
# Models the extraction process loads for itself: speech to text (MIT) and image captions (MIT).
WORKER_MODELS = {
    "transcription": ("Systran/faster-whisper-small", "536b0662742c02347bc0e980a01041f333bce120", ["*.json", "*.txt", "model.bin"]),
    "caption": ("florence-community/Florence-2-base", "00921df66db728a9ceb750f5eca43e5c203a2051", ["*.json", "*.txt", "*.safetensors"]),
}
MAX_TOKENS = 1024
MODEL_FILES = ["*.json", "*.safetensors", "*.txt", "*.model", "*.tiktoken", "1_Pooling/*", "2_Normalize/*"]
PROFILES = {
    "granite": {
        "model": "ibm-granite/granite-embedding-97m-multilingual-r2",
        "revision": "835ad14087e140460703cf0fae09f97d469d65c2",
        "dimensions": 384,
        "query_prompt": "",
        "document_prompt": "",
        "normalize": True,
        "max_tokens": MAX_TOKENS,
        "input_version": "title-body-v1",
    },
}


def fingerprint(name):
    return hashlib.sha256(json.dumps(PROFILES[name], sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode()).hexdigest()


def worker_model(name, local=True):
    repository, revision, patterns = WORKER_MODELS[name]
    return Path(snapshot_download(repository, revision=revision, allow_patterns=patterns, local_files_only=local))
