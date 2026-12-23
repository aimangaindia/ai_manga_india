"""Owner-only review moderation. Every request needs  Authorization: Bearer <ADMIN_TOKEN>  (env var, at least 16 characters).
GET  ?status=pending|approved|rejected|all&service=&rating=&q=&page=      list (includes private e-mail, report counts, status counts)
POST {action: approve|reject|pending|verify|unverify|delete|edit, id, ...}
Wrong keys are rate limited. Verify needs confirmed=true: only mark a review verified after checking a real order or project."""
import datetime, hmac, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _common import REVIEW_SERVICES, ApiError, JsonHandler, clean
import _store

_fails = {}


def authorize(handler_):
    tok = os.environ.get("ADMIN_TOKEN", "").strip()
    if len(tok) < 16: raise ApiError(503, "admin_not_configured", "Admin access is not set up. Add ADMIN_TOKEN (at least 16 characters) in Vercel.")
    ip, now = handler_.client_ip(), time.time()
    f = [t for t in _fails.get(ip, []) if now - t < 900]
    if len(f) >= 8: raise ApiError(429, "rate_limited", "Too many wrong keys. Wait 15 minutes.")
    h = handler_.headers.get("Authorization") or ""
    given = h[7:] if h.startswith("Bearer ") else ""
    if not hmac.compare_digest(given.encode(), tok.encode()):
        f.append(now); _fails[ip] = f
        raise ApiError(401, "unauthorized", "Wrong admin key.")
    if not _store.configured(): raise ApiError(503, "not_configured", "The review database is not connected yet.")


def now_iso(): return datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def listing(q):
    status = q.get("status", "pending")
    if status not in ("pending", "approved", "rejected", "all"): raise ApiError(422, "invalid", "Bad status.")
    service = q.get("service", "")
    if service and service not in REVIEW_SERVICES: raise ApiError(422, "invalid", "Unknown service.")
    try: rating, page = int(q.get("rating") or 0), max(1, int(q.get("page") or 1))
    except ValueError: raise ApiError(422, "invalid", "Bad number.")
    if rating not in range(6): raise ApiError(422, "invalid", "Bad rating.")
    term = "".join(c for c in (q.get("q") or "")[:40] if c not in "*%,()\\\"'")
    rows, total = _store.admin_list(None if status == "all" else status, service, rating, term.strip(), (page - 1) * 20, 20)
    return {"ok": True, "counts": _store.admin_counts(), "reviews": rows, "total": total, "page": page, "pages": max(1, -(-total // 20))}


def act(d):
    a, rid = clean(d.get("action"), 12), clean(d.get("id"), 40)
    if not _store.UUID_RE.match(rid): raise ApiError(422, "invalid", "Bad review id.")
    if a == "delete": _store.delete_review(rid); return {"ok": True}
    patch = {"updated_at": now_iso()}
    if a in ("approve", "reject", "pending"): patch["moderation_status"] = {"approve": "approved", "reject": "rejected", "pending": "pending"}[a]
    elif a == "verify":
        if d.get("confirmed") is not True: raise ApiError(422, "invalid", "Confirm that you checked a real order or project first.")
        patch["verification_status"] = "verified"
    elif a == "unverify": patch["verification_status"] = "unverified"
    elif a == "edit":
        name, role, title, text, svc = clean(d.get("name"), 80), clean(d.get("role"), 80), clean(d.get("title"), 80), clean(d.get("text"), 800, True), clean(d.get("service"), 100)
        if len(name) < 2 or len(text) < 20 or svc not in REVIEW_SERVICES: raise ApiError(422, "invalid", "Name, text (20+ characters) and a valid service are required.")
        patch.update(customer_name=name, role=role, review_title=title, review_content=text, service_category=svc)
    else: raise ApiError(422, "invalid", "Unknown action.")
    r = _store.update_review(rid, patch)
    return {"ok": True, "review": {k: r.get(k) for k in ("id", "moderation_status", "verification_status", "customer_name", "role", "review_title", "review_content", "service_category")}}


class handler(JsonHandler):
    RATE = (120, 600)
    def do_GET(self): self.guard(lambda: (authorize(self), listing(self.query()))[1])
    def process(self, data): authorize(self); return act(data)
