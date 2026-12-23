"""Tests the review system end to end against a FAKE Supabase (PostgREST) server and a fake SMTP server.
Nothing real is contacted. Run: python3 tools/test_reviews.py"""
import sys, os, json, threading, importlib.util, urllib.request, urllib.error, urllib.parse, uuid, datetime
from http.server import HTTPServer, BaseHTTPRequestHandler
API = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'api'); sys.path.insert(0, API)

DB = {"reviews": [], "review_reports": []}
UNIQUE = {"reviews": "fingerprint"}
class Fake(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def _auth(self): return self.headers.get("apikey") == "SERVICE" and self.headers.get("Authorization") == "Bearer SERVICE"
    def _go(self, m):
        u = urllib.parse.urlparse(self.path); t = u.path.rsplit("/", 1)[-1]; q = urllib.parse.parse_qs(u.query)
        if not self._auth() or t not in DB: return self._out(401, {"message": "bad key"})
        n = int(self.headers.get("Content-Length") or 0); body = json.loads(self.rfile.read(n)) if n else None
        def match(r):
            for k, v in q.items():
                if k in ("select", "order", "limit", "offset"): continue
                op, _, val = v[0].partition(".")
                x = r.get(k)
                if op == "eq" and str(x) != val: return False
                if op == "gte" and not (str(x) >= val): return False
                if op == "ilike" and val.strip("*").lower() not in str(x).lower(): return False
                if op == "in" and str(x) not in val.strip("()").split(","): return False
            return True
        rows = [r for r in DB[t] if match(r)]
        if m == "POST":
            if t in UNIQUE and any(r[UNIQUE[t]] == body[UNIQUE[t]] for r in DB[t]): return self._out(409, {"code": "23505"})
            row = dict(body); row.setdefault("id", str(uuid.uuid4())); row.setdefault("created_at", datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"))
            row.setdefault("moderation_status", "pending"); row.setdefault("verification_status", "unverified"); row.setdefault("updated_at", row["created_at"]); DB[t].append(row)
            return self._out(201, None)
        if m == "PATCH":
            for r in rows: r.update(body)
            return self._out(200, rows)
        if m == "DELETE":
            for r in rows: DB[t].remove(r)
            return self._out(200, rows)
        for o in reversed(q.get("order", [""])[0].split(",")):
            if o: c, _, d = o.partition("."); rows.sort(key=lambda r: r[c], reverse=(d == "desc"))
        total = len(rows); off, lim = int(q.get("offset", ["0"])[0]), int(q.get("limit", ["1000"])[0]); rows = rows[off:off + lim]
        sel = q.get("select", ["*"])[0]
        if sel != "*": rows = [{k: r.get(k) for k in sel.split(",")} for r in rows]
        self._out(200, rows, {"Content-Range": f"{off}-{off + len(rows) - 1}/{total}"})
    def _out(self, code, obj, extra=None):
        raw = b"" if obj is None else json.dumps(obj).encode(); self.send_response(code); self.send_header("Content-Type", "application/json")
        for k, v in (extra or {}).items(): self.send_header(k, v)
        self.send_header("Content-Length", str(len(raw))); self.end_headers(); self.wfile.write(raw)
    do_GET = lambda s: s._go("GET"); do_POST = lambda s: s._go("POST"); do_PATCH = lambda s: s._go("PATCH"); do_DELETE = lambda s: s._go("DELETE")
fake = HTTPServer(("127.0.0.1", 0), Fake); threading.Thread(target=fake.serve_forever, daemon=True).start()

def load(n):
    sp = importlib.util.spec_from_file_location(n, f"{API}/{n}.py"); m = importlib.util.module_from_spec(sp); sys.modules[n] = m; sp.loader.exec_module(m); return m.handler
ports = {}
for n in ["review", "reviews", "review_report", "admin_reviews"]:
    s = HTTPServer(("127.0.0.1", 0), load(n)); threading.Thread(target=s.serve_forever, daemon=True).start(); ports[n] = s.server_address[1]
import _common, admin_reviews
def call(n, body=None, method="POST", headers=None, qs="", reset=True):
    if reset: _common._hits.clear(); admin_reviews._fails.clear()
    h = {"Content-Type": "application/json"}; h.update(headers or {})
    req = urllib.request.Request(f"http://127.0.0.1:{ports[n]}/api/{n}{qs}", data=None if body is None else json.dumps(body).encode(), method=method, headers=h)
    try: r = urllib.request.urlopen(req); return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read())
fails = []
def check(name, cond, info=""):
    print(("PASS " if cond else "FAIL ") + name, "" if cond else info)
    if not cond: fails.append(name)

for k in ["SUPABASE_URL", "SUPABASE_SERVICE_KEY", "SMTP_USER", "SMTP_PASS", "ADMIN_TOKEN"]: os.environ.pop(k, None)
good = dict(name="Asha Rao", email="asha@example.com", service="Digital Art & Illustration", rating=5, title="Lovely work", text="Great character sheet, delivered exactly as agreed.", consent=True)
check("review: nothing configured -> 503 (no fake success)", call("review", good)[1].get("error") == "not_configured")
check("reviews list: not configured -> 503", call("reviews", method="GET")[1].get("error") == "not_configured")
os.environ.update(SUPABASE_URL=f"http://127.0.0.1:{fake.server_address[1]}", SUPABASE_SERVICE_KEY="SERVICE", ADMIN_TOKEN="a-long-secret-admin-key-123")

c, j = call("review", good); check("review: stored as pending", c == 200 and j.get("stored") and j.get("pending"), j)
check("review: row is pending, consent saved", DB["reviews"][0]["moderation_status"] == "pending" and DB["reviews"][0]["consent"] is True)
check("review: raw IP not stored (hash only)", "127.0.0.1" not in json.dumps(DB["reviews"]))
check("review: duplicate blocked (409)", call("review", good)[0] == 409)
for label, patch in [("no consent", dict(consent=False)), ("rating 9", dict(rating=9)), ("short text", dict(text="nice")), ("bad service", dict(service="Hack")),
                     ("bad email", dict(email="x")), ("no email", dict(email=""))]:
    body = dict(good, **patch)
    if "text" not in patch: body["text"] = good["text"] + " " + label
    check(f"review: invalid ({label}) -> 422", call("review", body)[0] == 422)
check("review: honeypot silently ignored", call("review", dict(good, company_website="x"))[0] == 200 and len(DB["reviews"]) == 1)
inj = call("review", dict(good, name="Evil\r\nBcc: v@x.com", text=good["text"] + " inj")); check("review: header injection sanitised", inj[0] == 200 and "\n" not in DB["reviews"][-1]["customer_name"])
_common._hits.clear(); [call("review", dict(good, text=good["text"] + f" daily {i}"), reset=False) for i in range(3)]
check("review: daily per-visitor limit (429)", call("review", dict(good, text=good["text"] + " one more"))[0] == 429)

check("public: pending reviews are NOT visible", call("reviews", method="GET")[1]["total"] == 0)
check("public: stats zero when nothing approved", call("reviews", method="GET")[1]["stats"] == {"count": 0, "average": 0, "distribution": {"5": 0, "4": 0, "3": 0, "2": 0, "1": 0}})

A = {"Authorization": "Bearer a-long-secret-admin-key-123"}
check("admin: no key -> 401", call("admin_reviews", method="GET")[0] == 401)
check("admin: wrong key -> 401", call("admin_reviews", method="GET", headers={"Authorization": "Bearer nope"})[0] == 401)
check("admin: anon key style header rejected", call("admin_reviews", {"action": "approve", "id": DB["reviews"][0]["id"]}, headers={"Authorization": "Bearer SERVICE"})[0] == 401)
check("admin: wrong keys are rate limited", [call("admin_reviews", method="GET", headers={"Authorization": "Bearer bad%d" % i}, reset=(i == 0))[0] for i in range(10)][-1] == 429)
ls = call("admin_reviews", method="GET", qs="?status=pending", headers=A); check("admin: lists pending incl. private email", ls[0] == 200 and ls[1]["reviews"][0]["customer_email"] and ls[1]["counts"]["pending"] >= 1, ls)
rid = DB["reviews"][0]["id"]
check("admin: cannot mark verified without confirmation", call("admin_reviews", {"action": "verify", "id": rid}, headers=A)[0] == 422)
check("admin: approve", call("admin_reviews", {"action": "approve", "id": rid}, headers=A)[1]["review"]["moderation_status"] == "approved")
check("admin: edit keeps rating, changes text", call("admin_reviews", {"action": "edit", "id": rid, "name": "Asha Rao", "role": "Author", "title": "Lovely work", "text": "Great character sheet, delivered exactly as agreed. Tidy.", "service": "Digital Art & Illustration"}, headers=A)[0] == 200 and DB["reviews"][0]["rating"] == 5)
check("admin: bad id rejected", call("admin_reviews", {"action": "approve", "id": "1; drop table"}, headers=A)[0] == 422)

p = call("reviews", method="GET"); r0 = p[1]["reviews"][0] if p[1]["reviews"] else {}
check("public: approved review visible", p[1]["total"] == 1 and r0.get("name") == "Asha Rao")
check("public: no email / ip in response", "asha@example.com" not in json.dumps(p[1]) and "ip_hash" not in json.dumps(p[1]) and "customer_email" not in json.dumps(p[1]))
check("public: verified is false until owner verifies", r0.get("verified") is False)
call("admin_reviews", {"action": "verify", "id": rid, "confirmed": True}, headers=A); check("public: verified badge after owner verifies", call("reviews", method="GET")[1]["reviews"][0]["verified"] is True)
check("public: stats from approved only", call("reviews", method="GET")[1]["stats"]["count"] == 1 and call("reviews", method="GET")[1]["stats"]["average"] == 5.0)
for r in DB["reviews"][1:]: r["moderation_status"] = "approved"; r["rating"] = (len(r["review_content"]) % 5) + 1
a = call("reviews", method="GET", qs="?sort=highest&per=3")[1]; check("public: sort highest", [x["rating"] for x in a["reviews"]] == sorted([x["rating"] for x in a["reviews"]], reverse=True) and a["pages"] >= 1)
check("public: filter by rating", all(x["rating"] == 5 for x in call("reviews", method="GET", qs="?rating=5")[1]["reviews"]))
check("public: bad sort/service/rating rejected", [call("reviews", method="GET", qs=q)[0] for q in ("?sort=x", "?service=x", "?rating=9")] == [422, 422, 422])
check("public: pagination", call("reviews", method="GET", qs="?per=3&page=2")[1]["page"] == 2)
rj = call("admin_reviews", {"action": "reject", "id": rid}, headers=A); check("admin: rejected review disappears from public", all(x["id"] != rid for x in call("reviews", method="GET")[1]["reviews"]), rj)

check("report: ok", call("review_report", {"review_id": rid, "reason": "spam", "details": "x"})[0] == 200 and len(DB["review_reports"]) == 1)
check("report: bad reason/id rejected", [call("review_report", {"review_id": rid, "reason": "zzz"})[0], call("review_report", {"review_id": "x", "reason": "spam"})[0]] == [422, 422])
check("admin: report count shown", call("admin_reviews", method="GET", qs="?status=all", headers=A)[1]["reviews"][0]["reports"] >= 0)
check("admin: delete", call("admin_reviews", {"action": "delete", "id": rid}, headers=A)[0] == 200 and all(r["id"] != rid for r in DB["reviews"]))
os.environ["SUPABASE_SERVICE_KEY"] = "WRONG"; check("store failure -> clean 502, no details leaked", call("reviews", method="GET")[0] == 502 and "WRONG" not in json.dumps(call("reviews", method="GET")[1]))
os.environ.pop("ADMIN_TOKEN"); check("admin without ADMIN_TOKEN configured -> 503", call("admin_reviews", method="GET", headers=A)[0] == 503)
print("\nFAILED:", fails if fails else "none"); sys.exit(1 if fails else 0)
