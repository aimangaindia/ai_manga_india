"""Review storage in Supabase (PostgREST over HTTPS). Standard library only.

Env (Vercel -> Settings -> Environment Variables):
  SUPABASE_URL          https://<project>.supabase.co
  SUPABASE_SERVICE_KEY  the service_role key. SERVER ONLY: never put it in HTML/JS. The tables have RLS on and no
                        public policies, so the public anon key can neither read nor write them.
Table definitions: supabase/reviews.sql
"""
import json, os, re, urllib.error, urllib.parse, urllib.request
from _common import ApiError

UUID_RE = re.compile(r"^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$")
PUBLIC_COLS = "id,customer_name,role,service_category,rating,review_title,review_content,verification_status,created_at"


def configured():
    return bool(os.environ.get("SUPABASE_URL", "").strip() and os.environ.get("SUPABASE_SERVICE_KEY", "").strip())


def _base():
    url = os.environ["SUPABASE_URL"].strip().rstrip("/")
    if not (url.startswith("https://") or url.startswith("http://127.0.0.1") or url.startswith("http://localhost")):
        raise ApiError(503, "not_configured", "SUPABASE_URL must start with https://")
    return url


def _req(method, table, params=None, body=None, prefer=None):
    key = os.environ["SUPABASE_SERVICE_KEY"].strip()
    url = f"{_base()}/rest/v1/{table}"
    if params: url += "?" + urllib.parse.urlencode(params, doseq=True, safe="(),.*:")
    headers = {"apikey": key, "Authorization": "Bearer " + key, "Content-Type": "application/json", "Accept": "application/json"}
    if prefer: headers["Prefer"] = prefer
    req = urllib.request.Request(url, method=method, headers=headers, data=None if body is None else json.dumps(body).encode())
    try:
        with urllib.request.urlopen(req, timeout=8) as r:
            raw = r.read()
            return (json.loads(raw) if raw else None), (r.headers.get("Content-Range") or "")
    except urllib.error.HTTPError as e:
        detail = e.read()[:200]
        if e.code == 409: raise ApiError(409, "duplicate", "We already received this review.")
        print("store error", method, table, e.code, detail)
        raise ApiError(502, "store_error", "The review database is not available right now. Please try again later.")
    except ApiError: raise
    except Exception as e:
        print("store error", method, table, type(e).__name__, str(e)[:160])
        raise ApiError(502, "store_error", "The review database is not available right now. Please try again later.")


def _total(content_range, fallback):
    m = re.search(r"/(\d+)$", content_range or "")
    return int(m.group(1)) if m else fallback


def insert_review(row): _req("POST", "reviews", body=row, prefer="return=minimal")
def insert_report(row): _req("POST", "review_reports", body=row, prefer="return=minimal")


def exists_fingerprint(fp):
    rows, _ = _req("GET", "reviews", {"select": "id", "fingerprint": "eq." + fp, "limit": "1"})
    return bool(rows)


def count_recent(ip_hash, since_iso):
    rows, _ = _req("GET", "reviews", {"select": "id", "ip_hash": "eq." + ip_hash, "created_at": "gte." + since_iso, "limit": "20"})
    return len(rows or [])


def public_ratings():
    rows, _ = _req("GET", "reviews", {"select": "rating", "moderation_status": "eq.approved", "limit": "5000"})
    return [r["rating"] for r in rows or []]


ORDER = {"newest": "created_at.desc", "highest": "rating.desc,created_at.desc", "lowest": "rating.asc,created_at.desc"}


def public_list(service, rating, sort, offset, limit):
    p = {"select": PUBLIC_COLS, "moderation_status": "eq.approved", "order": ORDER[sort], "offset": str(offset), "limit": str(limit)}
    if service: p["service_category"] = "eq." + service
    if rating: p["rating"] = "eq." + str(rating)
    rows, cr = _req("GET", "reviews", p, prefer="count=exact")
    rows = rows or []
    return rows, _total(cr, len(rows))


def admin_counts():
    rows, _ = _req("GET", "reviews", {"select": "moderation_status", "limit": "10000"})
    c = {"pending": 0, "approved": 0, "rejected": 0}
    for r in rows or []: c[r["moderation_status"]] = c.get(r["moderation_status"], 0) + 1
    c["total"] = sum(c.values()); return c


def admin_list(status, service, rating, q, offset, limit):
    p = {"select": "id,customer_name,customer_email,role,service_category,rating,review_title,review_content,verification_status,moderation_status,created_at,updated_at",
         "order": "created_at.desc", "offset": str(offset), "limit": str(limit)}
    if status: p["moderation_status"] = "eq." + status
    if service: p["service_category"] = "eq." + service
    if rating: p["rating"] = "eq." + str(rating)
    if q: p["customer_name"] = "ilike.*" + q + "*"
    rows, cr = _req("GET", "reviews", p, prefer="count=exact")
    rows = rows or []
    if rows:
        reps, _ = _req("GET", "review_reports", {"select": "review_id", "review_id": "in.(" + ",".join(r["id"] for r in rows) + ")", "limit": "1000"})
        n = {}
        for x in reps or []: n[x["review_id"]] = n.get(x["review_id"], 0) + 1
        for r in rows: r["reports"] = n.get(r["id"], 0)
    return rows, _total(cr, len(rows))


def update_review(rid, patch):
    rows, _ = _req("PATCH", "reviews", {"id": "eq." + rid}, body=patch, prefer="return=representation")
    if not rows: raise ApiError(404, "not_found", "Review not found.")
    return rows[0]


def delete_review(rid):
    rows, _ = _req("DELETE", "reviews", {"id": "eq." + rid}, prefer="return=representation")
    if not rows: raise ApiError(404, "not_found", "Review not found.")
