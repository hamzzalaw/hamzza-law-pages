#!/usr/bin/env python3
"""سيرفر ستاتيك لـ out تحت بادئة GitHub Pages.

`python3 -m http.server` بيرد 404 على `/hamzza-law-pages/...`، وده اللي كان بيخلي
`check:error-states` يطلع «20 شاشة: مفيش قياس» — الفحص كان بيقيس صفحة 404 ومش
شايف الشاشة أصلاً. البادئة هنا هي نفسها اللي الموقع المنشور بيعيش تحتها.

الاستخدام: serve-prefix.py <out> [/hamzza-law-pages] [8099]
"""
import functools
import http.server
import sys

ROOT = sys.argv[1]
PREFIX = (sys.argv[2] if len(sys.argv) > 2 else '/hamzza-law-pages').rstrip('/')
PORT = int(sys.argv[3]) if len(sys.argv) > 3 else 8099


class Handler(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):
        if PREFIX and path.startswith(PREFIX):
            path = path[len(PREFIX) :] or '/'
        return super().translate_path(path)

    def log_message(self, *a):
        pass


http.server.ThreadingHTTPServer(('127.0.0.1', PORT), functools.partial(Handler, directory=ROOT)).serve_forever()
