#!/usr/bin/env python3
"""Only for browser CI: disconnect origin traffic without browser emulation."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import socket
from threading import Event
from pathlib import Path
from urllib.parse import urlsplit

OFFLINE = Event()
CONTROL = "/__kibotos_test_network__"
RELEASE_CONTROL = "/__kibotos_test_release__"
NEXT_RELEASE = Event()
PROJECT_PREFIX = "/Kibotos/"

class Handler(SimpleHTTPRequestHandler):
    def translate_path(self, path):
        # Exercise the project-path deployment used by GitHub Pages as well
        # as localhost at /. No production rewrite or test endpoint ships.
        if urlsplit(path).path.startswith(PROJECT_PREFIX):
            path = path[len(PROJECT_PREFIX) - 1:]
        return super().translate_path(path)

    def control(self, value):
        raw = value.encode("ascii")
        self.send_response(200)
        self.send_header("Content-Type", "text/plain")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_POST(self):
        if self.path not in (CONTROL, RELEASE_CONTROL):
            self.send_error(404)
            return
        value = self.rfile.read(int(self.headers.get("Content-Length", "0"))).decode("ascii")
        if self.path == RELEASE_CONTROL:
            if value not in ("current", "next"):
                self.send_error(400)
                return
            NEXT_RELEASE.set() if value == "next" else NEXT_RELEASE.clear()
            self.control(value)
            return
        if value not in ("online", "offline"):
            self.send_error(400)
            return
        OFFLINE.set() if value == "offline" else OFFLINE.clear()
        self.control(value)

    def do_GET(self):
        if self.path == CONTROL:
            self.control("offline" if OFFLINE.is_set() else "online")
            return
        if OFFLINE.is_set():
            self.close_connection = True
            try:
                self.connection.shutdown(socket.SHUT_RDWR)
            except OSError:
                pass
            return
        if self.path.split("?", 1)[0] in ("/sw.js", PROJECT_PREFIX + "sw.js"):
            raw = Path("sw.js").read_text(encoding="utf-8")
            if NEXT_RELEASE.is_set():
                raw = raw.replace("const CACHE='kibotos-shell-", "const CACHE='kibotos-shell-ci-next-", 1)
            raw = raw.encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/javascript")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)
            return
        super().do_GET()

if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1", 8123), Handler).serve_forever()
