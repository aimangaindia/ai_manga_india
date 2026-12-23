# Reviews system: setup

What is built: visitors write reviews (`Write a review`), reviews are saved as **pending**, the owner approves them in `/admin-reviews.html`,
and only approved reviews appear on `/reviews.html`, the home page and each service page. Ratings and counts are computed only from approved reviews.
A "Verified client" badge shows only when the owner marks a review verified after checking a real order or project.

## 1. Create the database (Supabase, free plan is enough)
1. Create a project at https://supabase.com.
2. Open **SQL Editor**, paste all of `supabase/reviews.sql`, run it. Row Level Security is on with no public policies, so the public key cannot read or write the tables.
3. Open **Project Settings, API**. Copy the **Project URL** and the **service_role** key (secret: server only).

## 2. Add environment variables in Vercel (Settings, Environment Variables), then Redeploy
| Name | Value |
|---|---|
| `SUPABASE_URL` | the Project URL |
| `SUPABASE_SERVICE_KEY` | the service_role key |
| `ADMIN_TOKEN` | a long random password you choose (16+ characters). It is your admin login key |
| `SMTP_USER`, `SMTP_PASS`, `MAIL_TO` | optional: e-mail alert for each new review (Gmail App Password) |
| `REVIEW_SALT` | optional random text used to hash visitor IPs |

## 3. Use it
- Open `https://<your-site>/admin-reviews.html`, enter `ADMIN_TOKEN`.
- Approve, reject, edit (never the rating), delete, or mark verified. Verify only after checking a real order or project.
- Visitors can report a review; report counts show on the admin cards.

## Until the database is connected
- `/api/review` answers "not configured" and the form says "Not sent yet" with a Send-by-email button. It never claims a review was received.
- `/reviews.html` shows owner-approved reviews from `testimonials` in `js/data.js`, or an honest empty state.

## Not included yet
- Profile photo upload (needs a storage bucket and image moderation).
- Structured data (AggregateRating/Review): not added on purpose. Reviews of your own business are not eligible for rich results, and markup must match genuine visible reviews.

## Tests
`python3 tools/test_reviews.py` runs 42 checks against a fake database (no real service contacted).
