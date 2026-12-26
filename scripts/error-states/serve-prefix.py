#!/usr/bin/env python3
"""سيرفر ستاتيك لـ out تحت بادئة GitHub Pages.

`python3 -m http.server` بيرد 404 على `/hamzza-law-pages/...`، وده اللي كان بيخلي
`check:error-states` يطلع «20 شاشة: مفيش قياس» — الفحص كان بيقيس صفحة 404 ومش
شايف الشاشة أصلاً. البادئة هنا هي نفسها اللي الموقع المنشور بيعيش تحتها.

الاستخدام: serve-prefix.py <out> [/hamzza-law-pages] [8099]
"""
import functools
import gzip
import http.server
import io
import os
import sys

# نفس أنواع الملفات اللي CDN بيضغطها. من غير ده الفحص بيقيس حجم الملف على القرص
# ويسمّيه «اللي بيتنقل»، والفرق ٣٫٢× — ورقم منفوخ ٣٫٢× بيبني قرارات غلط.
COMPRESSIBLE = ('.js', '.css', '.html', '.json', '.txt', '.svg', '.webmanifest', '.map')

ROOT = sys.argv[1]
PREFIX = (sys.argv[2] if len(sys.argv) > 2 else '/hamzza-law-pages').rstrip('/')
PORT = int(sys.argv[3]) if len(sys.argv) > 3 else 8099


class Handler(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):
        if PREFIX and path.startswith(PREFIX):
            path = path[len(PREFIX) :] or '/'
        return super().translate_path(path)

    def send_head(self):
        path = self.translate_path(self.path)
        wants = 'gzip' in self.headers.get('Accept-Encoding', '')
        if not (wants and path.endswith(COMPRESSIBLE) and os.path.isfile(path)):
            return super().send_head()
        try:
            with open(path, 'rb') as fh:
                data = fh.read()
        except OSError:
            return super().send_head()
        body = gzip.compress(data, 6, mtime=0)
        self.send_response(200)
        self.send_header('Content-Type', self.guess_type(path))
        self.send_header('Content-Encoding', 'gzip')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        return io.BytesIO(body)

    def log_message(self, *a):
        pass


http.server.ThreadingHTTPServer(('127.0.0.1', PORT), functools.partial(Handler, directory=ROOT)).serve_forever()
