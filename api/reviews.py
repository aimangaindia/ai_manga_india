"""GET /api/reviews: approved reviews only, plus rating statistics computed from those same approved rows.
Never returns e-mail addresses, IP hashes or unapproved reviews. Query: service, rating (1-5), sort (newest|highest|lowest), page, per."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _common import REVIEW_SERVICES, ApiError, JsonHandler
import _store


def build(q):
    if not _store.configured(): raise ApiError(503, "not_configured", "The review database is not connected yet.")
    service = q.get("service", "")
    if service and service not in REVIEW_SERVICES: raise ApiError(422, "invalid", "Unknown service.")
    try: rating = int(q.get("rating") or 0)
    except ValueError: rating = -1
    if rating not in (0, 1, 2, 3, 4, 5): raise ApiError(422, "invalid", "Rating must be 1 to 5.")
    sort = q.get("sort", "newest")
    if sort not in _store.ORDER: raise ApiError(422, "invalid", "Unknown sort.")
    try: page, per = max(1, int(q.get("page") or 1)), min(24, max(3, int(q.get("per") or 9)))
    except ValueError: raise ApiError(422, "invalid", "Invalid page.")
    ratings = _store.public_ratings()
    dist = {str(n): ratings.count(n) for n in (5, 4, 3, 2, 1)}
    stats = {"count": len(ratings), "average": round(sum(ratings) / len(ratings), 1) if ratings else 0, "distribution": dist}
    rows, total = _store.public_list(service, rating, sort, (page - 1) * per, per)
    reviews = [{"id": r["id"], "name": r["customer_name"], "role": r["role"], "service": r["service_category"], "rating": r["rating"],
                "title": r["review_title"], "text": r["review_content"], "verified": r["verification_status"] == "verified",
                "date": (r["created_at"] or "")[:10]} for r in rows]
    return {"ok": True, "stats": stats, "reviews": reviews, "total": total, "page": page, "pages": max(1, -(-total // per)), "services": REVIEW_SERVICES}


class handler(JsonHandler):
    def do_GET(self): self.guard(lambda: build(self.query()))
