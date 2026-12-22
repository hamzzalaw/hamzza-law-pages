#!/usr/bin/env python3
import json, os, ssl, sys, re
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

ROOT = os.path.dirname(os.path.abspath(__file__))
MODE = os.environ.get('MOCK_MODE','data')
FIX = os.path.join(ROOT, 'fixtures')
LOG = os.path.join(ROOT, 'logs', 'requests.log')

# فشل حسب الطلب: الملف ده بيكتبه اللي بيشغّل الفحص، وكل طلب بيتقرا منه.
# الشكل: {"<METHOD> <path>": {"code": 400, "message": "..."}} — أو {"<path>": {...}}
# وبيتنضف بعد كل سيناريو، فالفشل بيبقى مقصود ومحدود مش وضع عام.
FAIL_FILE = os.environ.get('MOCK_FAIL_FILE', '/tmp/mock-fail.json')

def failure_for(method, path):
    try:
        with open(FAIL_FILE) as fh:
            rules = json.load(fh)
    except Exception:
        return None
    for key in (f'{method} {path}', path):
        rule = rules.get(key)
        if rule:
            return rule
    # دعم `*` في أي مكان: "POST /deadlines/*/filing" — عشان الفحص مايحتاجش يعرف الـid.
    target = f'{method} {path}'
    for key, rule in rules.items():
        if '*' not in key:
            continue
        pattern = re.escape(key).replace('\\*', '.*')
        if re.fullmatch(pattern, target) or re.fullmatch(pattern, path):
            return rule
    return None

def key_for(path):
    p = path.strip('/').replace('/', '__')
    p = re.sub(r'[^A-Za-z0-9_.-]', '_', p)
    return p or 'root'

class H(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    def log_message(self, *a): pass
    def _cors(self):
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET,POST,PATCH,PUT,DELETE,OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'content-type,authorization')
        self.send_header('Access-Control-Max-Age', '600')
    def _json(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header('content-type', 'application/json; charset=utf-8')
        self.send_header('content-length', str(len(body)))
        self._cors(); self.end_headers(); self.wfile.write(body)
    def do_OPTIONS(self):
        self.send_response(204); self._cors(); self.send_header('content-length','0'); self.end_headers()
    def _handle(self, method):
        u = urlparse(self.path); path = u.path
        if not path.startswith('/api'): return self._json(404, {'message':'not api'})
        sub = path[4:] or '/'
        # جسم الطلب بيتسجل كمان: فحص «PATCH بيبعت اللي اتغيّر بس» محتاج يشوف
        # الحقول اللي اتبعتت فعلًا، مش يستنتجها من الكود.
        body = b''
        if method != 'GET':
            try:
                n = int(self.headers.get('content-length') or 0)
                body = self.rfile.read(n) if n else b''
            except Exception:
                body = b''
        with open(LOG,'a') as f: f.write(f'{method} {self.path} BODY {body.decode("utf-8", "replace")}\n')
        # الفشل المقصود بيتحسب قبل أي حاجة تانية (وقبل وضع error العام).
        rule = failure_for(method, sub)
        if rule:
            code = int(rule.get('code', 400))
            payload = rule.get('body')
            if payload is None:
                payload = {'message': rule.get('message', 'فشل مقصود من الـmock')}
            return self._json(code, payload)
        if sub.rstrip('/') == '/auth/me':
            return self._json(200, json.load(open(os.path.join(FIX,'_me.json'))))
        if MODE == 'partial' and sub.startswith('/holidays/proposed'):
            return self._json(500, {'message': 'تعذّر تحميل المقترحة'})
        # كان بيستثني كل `/auth` فشاشات two-factor وaccount/security وadmin/devices
        # مكانتش بتشوف خطأ أبدًا في وضع الخطأ — الفحص كان بيقول ✓ على مسار ماتجربش.
        # الاستثناء الحقيقي: مسارات الإقلاع بس (`/auth/me` و`/auth/open`) — من غيرها
        # مفيش شِل يترسم والفحص كله يقف على شاشة الدخول. باقي `/auth/*` لازم تفشل،
        # وإلا شاشات two-factor وaccount/security وadmin/devices بتعدّي على مسار خطأ ماتجربش.
        if MODE == 'error' and sub.rstrip('/') not in ('/auth/me', '/auth/open'):
            return self._json(500, {'message': 'تعذّر تحميل البيانات — خطأ تجريبي'})
        # فيكستشر خاص بالميثود: `path.POST.json` بياخد الأولوية على `path.json`.
        # نفس المسار بيرجّع قائمة على GET وكائن على POST (زي /fees/:id/payments)،
        # وملف واحد للاتنين كان بيخلي POST ياخد شكل GET.
        f = None
        if method != 'GET':
            cand = os.path.join(FIX, key_for(sub) + '.' + method + '.json')
            if os.path.exists(cand):
                f = cand
        if f is None:
            f = os.path.join(FIX, key_for(sub) + '.json')
        if os.path.exists(f):
            obj = json.load(open(f))
            if MODE == 'empty' and isinstance(obj, list):
                obj = []
            if MODE == 'empty' and isinstance(obj, dict) and 'items' in obj:
                obj = {**obj, 'items': []}
            return self._json(200, obj)
        with open(LOG,'a') as fh: fh.write(f'MISS {method} {self.path}\n')
        return self._json(200, [] if method=='GET' else {'ok':True})
    def do_GET(self): self._handle('GET')
    def do_POST(self): self._handle('POST')
    def do_PATCH(self): self._handle('PATCH')
    def do_PUT(self): self._handle('PUT')
    def do_DELETE(self): self._handle('DELETE')

if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv)>1 else 8443
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.load_cert_chain(os.path.join(ROOT,'cert.pem'), os.path.join(ROOT,'key.pem'))
    srv = ThreadingHTTPServer(('127.0.0.1', port), H)
    srv.socket = ctx.wrap_socket(srv.socket, server_side=True)
    print('mock api on', port, flush=True); srv.serve_forever()
