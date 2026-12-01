"""Private file preparation, rendering and embedding endpoints."""

import json
import os
import select
import socket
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
        self.send_body(code, "application/json", json.dumps(body, allow_nan=False, ensure_ascii=False).encode())

    def send_body(self, code, content_type, encoded):
        self.send_response(code)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(encoded)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(encoded)

    def abandoned(self):
        """Whether the caller is gone: it sends nothing after its file, so its connection is only readable at its end."""
        try:
            return bool(select.select([self.connection], [], [], 0)[0]) and not self.connection.recv(1, socket.MSG_PEEK)
        except OSError:
            return True

    def do_GET(self):
        if self.path != "/health":
            return self.send_json(404, {"message": "Unknown endpoint."})
        health = self.runtime.health()
        self.send_json(200 if health["ready"] else 503, health)

    def do_POST(self):
        self.connection.settimeout(125)
        if self.path not in {"/v1/prepare", "/v1/render", "/v1/embed"}:
            return self.send_json(404, {"message": "Unknown endpoint."})
        if not self.requests.acquire(blocking=False):
            return self.send_json(503, {"message": "Runtime request limit reached. Retry shortly."})
        try:
            length = int(self.headers.get("Content-Length", "0"))
            embed = self.path == "/v1/embed"
            if not 0 < length <= (MAX_EMBED_REQUEST if embed else MAX_INPUT):
                raise RequestError("Request exceeds its size bound.", 413)
            if not embed:
                raw = self.rfile.read(length)
                if len(raw) != length:
                    raise RequestError("Incomplete file.")
                file = (raw, unquote(self.headers.get("X-File-Name", "")), self.headers.get_content_type(), self.abandoned)
                if self.path == "/v1/render":
                    return self.send_body(200, "application/zip", self.runtime.render(*file, self.headers.get("X-Frame-Times", "")))
                result = self.runtime.prepare(*file)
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
