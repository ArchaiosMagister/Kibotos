#!/usr/bin/env python3
"""Only for browser CI: disconnect origin traffic without browser emulation."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import socket
from threading import Event

OFFLINE = Event()
CONTROL = "/__kibotos_test_network__"

class Handler(SimpleHTTPRequestHandler):
    def control(self, value):
        raw = value.encode("ascii")
        self.send_response(200)
        self.send_header("Content-Type", "text/plain")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_POST(self):
        if self.path != CONTROL:
            self.send_error(404)
            return
        value = self.rfile.read(int(self.headers.get("Content-Length", "0"))).decode("ascii")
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
        super().do_GET()

if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1", 8123), Handler).serve_forever()
