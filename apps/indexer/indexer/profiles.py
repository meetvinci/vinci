"""Immutable inference registry; changes require a new fingerprint/collection."""

import hashlib
import json

# Bump preparation version when these parser artifacts or chunking change.
PREPARATION_VERSION = "v2"
EXTRACTION_MODELS = {
    "docling-project/docling-layout-heron": ("8f39ad3c0b4c58e9c2d2c84a38465abf757272d8", ["*.json", "*.safetensors"]),
    "docling-project/docling-models": ("fc0f2d45e2218ea24bce5045f58a389aed16dc23", ["model_artifacts/tableformer/*"]),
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
