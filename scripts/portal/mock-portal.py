#!/usr/bin/env python3
"""Mock بوابة الموكل — بيانات صناعية بالكامل، مفيش أي بيانات موكل حقيقي.

الغرض: قياس الشاشات (لقطات + فحص وضع الخطأ) من غير أي اتصال بالـAPI الحقيقي
ومن غير إرسال دعوة لأي حد.

الأنماط عبر PORTAL_MODE:
  data     الوضع العادي (قضايا وجلسات ومستندات)
  empty    المكتب مفعّل كل حاجة، بس مفيش بيانات
  error    كل مسارات البيانات بترد 500
  noshare  المكتب لسه ما شاركش أي حاجة (nothingShared)
  gated    القضايا مقفولة (casesEnabled=false)
  badinvite  الدعوة مستخدمة/منتهية (401 من /session)
  notdeployed  الخدمة مش منشورة (404 من /session، زي الإنتاج الحالي)
"""

import json
import os
import ssl
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

ROOT = os.path.dirname(os.path.abspath(__file__))
CERT_DIR = os.path.join(ROOT, '..', 'error-states')
MODE = os.environ.get('PORTAL_MODE', 'data')

FEATURES_ON = {'casesEnabled': True, 'invoicesEnabled': False, 'messagesEnabled': False}
FEATURES_OFF = {'casesEnabled': False, 'invoicesEnabled': False, 'messagesEnabled': False}

CASES = [
    {
        'id': 'case-syn-1',
        'caseNumber': 412,
        'caseYear': 2026,
        'subject': 'نزاع على عقد توريد',
        'status': 'IN_PROGRESS',
        'nextSessionAt': '2027-01-12T09:00:00.000Z',
    },
    {
        'id': 'case-syn-2',
        'caseNumber': 87,
        'caseYear': 2025,
        'subject': 'طعن على حكم إيجار',
        'status': 'APPEAL',
        'nextSessionAt': None,
    },
]

UPCOMING = [
    {
        'startsAt': '2027-01-12T09:00:00.000Z',
        'title': 'جلسة مرافعة',
        'courtName': 'محكمة المنصورة الابتدائية',
        'courtroom': 'قاعة ٤',
        'status': 'SCHEDULED',
    },
    {
        'startsAt': '2027-02-03T10:30:00.000Z',
        'title': 'جلسة استماع شهود',
        'courtName': 'محكمة المنصورة الابتدائية',
        'courtroom': 'قاعة ٢',
        'status': 'SCHEDULED',
    },
]

DOCUMENTS = [
    {
        'id': 'doc-syn-1',
        'title': 'صحيفة الدعوى',
        'fileName': 'claim.pdf',
        'mimeType': 'application/pdf',
        'byteSize': 184320,
        'uploadedAt': '2026-12-10T11:00:00.000Z',
    },
    {
        'id': 'doc-syn-2',
        'title': 'توكيل الموكل',
        'fileName': 'power.pdf',
        'mimeType': 'application/pdf',
        'byteSize': 52224,
        'uploadedAt': '2026-12-02T08:30:00.000Z',
    },
]


class H(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def log_message(self, *a):
        pass

    def _cors(self):
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'authorization,content-type')
        self.send_header('Access-Control-Max-Age', '600')

    def _json(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header('content-type', 'application/json; charset=utf-8')
        self.send_header('content-length', str(len(body)))
        self._cors()
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.send_header('content-length', '0')
        self.end_headers()

    def _handle(self, method):
        path = urlparse(self.path).path
        if not path.startswith('/api/portal'):
            return self._json(404, {'message': 'not portal api'})
        sub = path[len('/api/portal'):] or '/'

        if sub.rstrip('/') == '/session':
            if MODE == 'notdeployed':
                # زي الـWorker الحي بالظبط قبل نشر البوابة.
                return self._json(404, {'message': 'not found'})
            if MODE == 'badinvite':
                return self._json(401, {'message': 'الرابط ده مستخدم قبل كده أو انتهت صلاحيته. اطلب رابط جديد من المكتب'})
            if MODE == 'error':
                return self._json(500, {'message': 'خطأ في الخادم'})
            features = FEATURES_OFF if MODE in ('noshare', 'gated') else FEATURES_ON
            nothing = MODE == 'noshare'
            return self._json(
                200,
                {
                    'token': 'portal-synthetic-token',
                    'expiresIn': 7200,
                    'features': features,
                    'nothingShared': nothing,
                },
            )

        if MODE == 'error':
            return self._json(500, {'message': 'خطأ في الخادم'})

        if sub.rstrip('/') == '/logout':
            return self._json(200, {'ok': True})

        if sub.rstrip('/') == '/me':
            features = FEATURES_OFF if MODE in ('noshare', 'gated') else FEATURES_ON
            docs = MODE != 'empty'
            return self._json(
                200,
                {
                    'clientName': 'موكل صناعي',
                    'firmName': 'مكتب حمزة للمحاماة',
                    'features': {**features, 'documents': docs},
                    'counts': {'documents': len(DOCUMENTS) if docs else 0, 'unreadMessages': 0},
                    'nothingShared': MODE == 'noshare',
                },
            )

        if sub.rstrip('/') == '/cases':
            if MODE == 'gated':
                return self._json(403, {'message': 'المكتب لسه ما شاركش قضاياه'})
            return self._json(200, {'cases': [] if MODE == 'empty' else CASES})

        if sub.startswith('/cases/'):
            if MODE == 'gated':
                return self._json(403, {'message': 'المكتب لسه ما شاركش قضاياه'})
            cid = sub[len('/cases/'):]
            kase = next((c for c in CASES if c['id'] == cid), None)
            if not kase:
                return self._json(404, {'message': 'القضية مش متاحة'})
            return self._json(
                200,
                {
                    'case': kase,
                    'upcoming': [] if MODE == 'empty' else UPCOMING,
                    'documents': [] if MODE == 'empty' else DOCUMENTS,
                },
            )

        if sub.startswith('/documents/'):
            body = b'%PDF-1.4\n%synthetic\n%%EOF\n'
            self.send_response(200)
            self.send_header('content-type', 'application/pdf')
            self.send_header('content-disposition', 'attachment; filename="synthetic.pdf"')
            self.send_header('content-length', str(len(body)))
            self._cors()
            self.end_headers()
            self.wfile.write(body)
            return

        return self._json(404, {'message': 'not found'})

    def do_GET(self):
        self._handle('GET')

    def do_POST(self):
        self._handle('POST')


if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8455
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.load_cert_chain(os.path.join(CERT_DIR, 'cert.pem'), os.path.join(CERT_DIR, 'key.pem'))
    srv = ThreadingHTTPServer(('127.0.0.1', port), H)
    srv.socket = ctx.wrap_socket(srv.socket, server_side=True)
    print('portal mock on', port, 'mode', MODE, flush=True)
    srv.serve_forever()
