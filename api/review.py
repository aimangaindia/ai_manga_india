"""POST /api/review: a visitor submits a review. It is saved as PENDING and is never shown publicly until the owner approves it.
Storage: Supabase when SUPABASE_URL + SUPABASE_SERVICE_KEY are set (see api/_store.py). The owner is also e-mailed when SMTP is set.
With neither configured it answers 503 not_configured, so the site never claims a review was received when it was not."""
import datetime, hashlib, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _common import EMAIL_RE, REVIEW_SERVICES, ApiError, JsonHandler, clean, ip_hash, mail_config, send_mail
import _store


class handler(JsonHandler):
    def process(self, data):
        name, role = clean(data.get("name"), 80), clean(data.get("role"), 80)
        email, service = clean(data.get("email"), 200).lower(), clean(data.get("service") or data.get("product"), 100)
        title, text = clean(data.get("title"), 80), clean(data.get("text"), 800, True)
        try: rating = int(data.get("rating"))
        except (TypeError, ValueError): rating = 0
        if len(name) < 2: raise ApiError(422, "invalid", "Please enter your name.")
        if not EMAIL_RE.match(email): raise ApiError(422, "invalid", "Please enter a valid email address. It is never shown publicly.")
        if service not in REVIEW_SERVICES: raise ApiError(422, "invalid", "Please choose the service you received.")
        if rating < 1 or rating > 5: raise ApiError(422, "invalid", "Please choose a rating from 1 to 5.")
        if len(text) < 20: raise ApiError(422, "invalid", "Please write at least 20 characters.")
        if data.get("consent") not in (True, "on", "true", "1", 1):
            raise ApiError(422, "invalid", "Please allow us to publish your review.")
        stored = False
        if _store.configured():
            fp = hashlib.sha256((email + "|" + " ".join(text.lower().split())).encode()).hexdigest()
            ih = ip_hash(self.client_ip())
            since = (datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(days=1)).strftime("%Y-%m-%dT%H:%M:%SZ")
            if _store.exists_fingerprint(fp): raise ApiError(409, "duplicate", "We already received this review. Thank you!")
            if _store.count_recent(ih, since) >= 3: raise ApiError(429, "rate_limited", "Too many reviews from this connection today. Please try again tomorrow.")
            _store.insert_review({"customer_name": name, "customer_email": email, "role": role, "service_category": service, "rating": rating,
                                  "review_title": title, "review_content": text, "consent": True, "fingerprint": fp, "ip_hash": ih})
            stored = True
        mailed = False
        if mail_config():
            host = self.headers.get("X-Forwarded-Host") or self.headers.get("Host") or ""
            body = (f"New review waiting for your approval ({'saved in the database' if stored else 'NOT saved: database not connected'}).\n\n"
                    f"Name: {name}\nRole/brand: {role or '-'}\nService: {service}\nRating: {rating}/5\nTitle: {title or '-'}\nEmail (private): {email}\n\n{text}\n\n"
                    + (f"Approve or reject it at https://{host}/admin-reviews.html\n" if stored and host else "") + "The person agreed to publication.\n")
            try: send_mail(f"New review ({rating}/5) from {name}", body, reply_to=email); mailed = True
            except ApiError as e: print("review notify mail failed:", e.code)
        if not stored and not mailed: raise ApiError(503, "not_configured", "Review delivery is not configured on the server yet.")
        return {"ok": True, "stored": stored, "pending": True}
