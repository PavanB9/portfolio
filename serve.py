#!/usr/bin/env python3
"""
Tiny zero-dependency local preview server for the portfolio.
Uses only the Python standard library — nothing to install.

Usage:
    python serve.py            # serves on http://localhost:8000
    python serve.py 5050       # custom port
"""
import http.server
import socketserver
import sys
import webbrowser
from pathlib import Path

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
ROOT = Path(__file__).resolve().parent


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def end_headers(self):
        # Avoid stale assets while developing
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, fmt, *args):
        pass  # quiet


def main():
    socketserver.ThreadingTCPServer.allow_reuse_address = True
    # threaded: one idle keep-alive connection must not block the next request
    with socketserver.ThreadingTCPServer(("", PORT), Handler) as httpd:
        url = f"http://localhost:{PORT}/"
        print(f"\n  Pavan's portfolio is live at  {url}")
        print("  Press Ctrl+C to stop.\n")
        try:
            webbrowser.open(url)
        except Exception:
            pass
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\n  Stopped. Bye!\n")


if __name__ == "__main__":
    main()
