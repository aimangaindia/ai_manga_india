"""POST /api/review_report: a visitor reports an inappropriate review. Saved for the owner; the review stays as it is until the owner decides."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _common import ApiError, JsonHandler, clean, ip_hash, mail_config, send_mail
import _store

REASONS = {"spam", "offensive", "fake", "personal_info", "other"}


class handler(JsonHandler):
    def process(self, data):
        rid, reason, details = clean(data.get("review_id"), 40), clean(data.get("reason"), 30), clean(data.get("details"), 300)
        if not _store.UUID_RE.match(rid): raise ApiError(422, "invalid", "Unknown review.")
        if reason not in REASONS: raise ApiError(422, "invalid", "Please choose a reason.")
        if not _store.configured(): raise ApiError(503, "not_configured", "Reporting is not available yet. Please email us instead.")
        _store.insert_report({"review_id": rid, "reason": reason, "details": details, "ip_hash": ip_hash(self.client_ip())})
        if mail_config():
            try: send_mail("A review was reported", f"Review id: {rid}\nReason: {reason}\nDetails: {details or '-'}\n\nOpen the admin page to check it.")
            except ApiError: pass
        return {"ok": True}
