"""Serve the static Expo export and extensionless routes for isolated browser tests."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
import os

class Handler(SimpleHTTPRequestHandler):
    def do_GET(self):
        route = urlsplit(self.path).path
        if not route.endswith('/') and not Path(self.translate_path(route)).is_file():
            target = Path(self.translate_path(route + '.html'))
            if target.is_file():
                self.path = route + '.html'
        super().do_GET()

os.chdir('dist')
ThreadingHTTPServer(('127.0.0.1',8080), Handler).serve_forever()
