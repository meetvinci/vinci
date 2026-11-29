"""Private file preparation and embedding endpoints."""

import json
import os
import threading
from urllib.parse import unquote
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from .extraction import MAX_INPUT
from .runtime import RequestError, Runtime

MAX_EMBED_REQUEST = 1024 * 1024


class Handler(BaseHTTPRequestHandler):
    runtime = None
    requests = threading.BoundedSemaphore(8)

    def log_message(self, format, *args):
        # Request paths, bodies and parser exception details are private.
        pass

    def send_json(self, code, body):
        encoded = json.dumps(body, allow_nan=False, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(encoded)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(encoded)

    def do_GET(self):
        if self.path != "/health":
            return self.send_json(404, {"message": "Unknown endpoint."})
        health = self.runtime.health()
        self.send_json(200 if health["ready"] else 503, health)

    def do_POST(self):
        self.connection.settimeout(125)
        if self.path not in {"/v1/prepare", "/v1/embed"}:
            return self.send_json(404, {"message": "Unknown endpoint."})
        if not self.requests.acquire(blocking=False):
            return self.send_json(503, {"message": "Runtime request limit reached. Retry shortly."})
        try:
            length = int(self.headers.get("Content-Length", "0"))
            prepare = self.path == "/v1/prepare"
            if not 0 < length <= (MAX_INPUT if prepare else MAX_EMBED_REQUEST):
                raise RequestError("Request exceeds its size bound.", 413)
            if prepare:
                raw = self.rfile.read(length)
                if len(raw) != length:
                    raise RequestError("Incomplete file.")
                result = self.runtime.prepare(raw, unquote(self.headers.get("X-File-Name", "")), self.headers.get_content_type())
            else:
                if self.headers.get_content_type() != "application/json":
                    raise RequestError("Expected application/json.", 415)
                try:
                    payload = json.loads(self.rfile.read(length))
                except (json.JSONDecodeError, UnicodeDecodeError):
                    raise RequestError("Invalid JSON request.", 422) from None
                result = self.runtime.embed(payload)
            self.send_json(200, result)
        except RequestError as error:
            self.send_json(error.status, {"message": str(error)})
        except Exception:
            self.send_json(503, {"message": "Local processing failed. Retry shortly."})
        finally:
            self.requests.release()


def main():
    runtime = Runtime()
    runtime.load()
    Handler.runtime = runtime
    server = ThreadingHTTPServer((os.getenv("INDEXER_HOST", "127.0.0.1"), int(os.getenv("INDEXER_PORT", "8001"))), Handler)
    server.daemon_threads = True
    server.serve_forever()


if __name__ == "__main__":
    main()
