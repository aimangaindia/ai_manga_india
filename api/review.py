"""POST /api/review — a visitor's review. Nothing is published automatically: it is e-mailed to the site owner,
who checks it and (with the person's permission, which the form records) adds it to js/data.js."""
import os, sys, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _common import EMAIL_RE, ApiError, JsonHandler, clean, send_mail

WHAT = {"AI Video Production & Animation", "AI Video Advertising & Commercials", "AI Graphic Design & Visual Branding",
        "AI Digital Art & Illustration", "AI Manga, Anime & Character Design", "Digital product", "Other"}


class handler(JsonHandler):
    def process(self, data):
        name, role = clean(data.get("name"), 80), clean(data.get("role"), 80)
        email, what = clean(data.get("email"), 200).lower(), clean(data.get("product"), 100)
        text = clean(data.get("text"), 800, True)
        try: rating = int(data.get("rating"))
        except (TypeError, ValueError): rating = 0
        if len(name) < 2: raise ApiError(422, "invalid", "Please enter your name.")
        if rating < 1 or rating > 5: raise ApiError(422, "invalid", "Please choose a rating from 1 to 5.")
        if len(text) < 20: raise ApiError(422, "invalid", "Please write at least 20 characters.")
        if email and not EMAIL_RE.match(email): raise ApiError(422, "invalid", "Please enter a valid email address.")
        if what and what not in WHAT: raise ApiError(422, "invalid", "Please choose what you used.")
        if data.get("consent") not in (True, "on", "true", "1", 1):
            raise ApiError(422, "invalid", "Please allow us to publish your review.")
        entry = json.dumps({"name": name, "role": role, "rating": rating, "text": text, "product": what}, ensure_ascii=False)
        body = ("New review from the AI MANGA INDIA website. NOT published yet.\n\n"
                f"Name: {name}\nRole/brand: {role or '-'}\nRating: {rating}/5\nUsed: {what or '-'}\nContact e-mail: {email or '-'}\n\n"
                f"{text}\n\nThe person agreed to have their name and review published.\n"
                "To publish, check it is genuine, then paste this line into `testimonials` in js/data.js:\n\n" + entry + ",\n")
        send_mail(f"New review ({rating}/5) from {name}", body, reply_to=email or None)
        return {"ok": True}
