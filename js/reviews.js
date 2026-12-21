/* reviews.js — "Write a review" popup.
   RULE: a review is never published automatically and the page only says "received" when the endpoint returned success.
   Reviews reach the owner by e-mail; the owner checks them and adds genuine ones to testimonials in js/data.js.
   With no reviewEndpoint configured it says so and offers an e-mail fallback instead. */
(() => {
  const AMI = (window.AMI = window.AMI || {});
  const cfg = AMI.cfg, ic = AMI.icon, esc = s => AMI.esc(s);
  const loaded = Date.now();
  const WHAT = ["AI Video Production & Animation", "AI Video Advertising & Commercials", "AI Graphic Design & Visual Branding", "AI Digital Art & Illustration", "AI Manga, Anime & Character Design", "Digital product", "Other"];
  let modal;

  function build() {
    modal = document.createElement("div");
    modal.className = "modal review-modal"; modal.id = "review-modal"; modal.setAttribute("role", "dialog"); modal.setAttribute("aria-modal", "true"); modal.setAttribute("aria-label", "Write a review"); modal.setAttribute("aria-hidden", "true");
    modal.innerHTML = `<div class="modal-backdrop" data-close></div><div class="modal-dialog"><button class="icon-btn modal-x" type="button" data-close aria-label="Close">${ic("x")}</button>
      <h2>Write a review</h2><p class="muted" style="margin:6px 0 18px">Tell us how it went. We check every review before it is published, and we never publish without your permission.</p>
      <form id="review-form" novalidate><div class="form-grid">
        <fieldset class="field rv-stars" style="grid-column:1/-1;border:0;padding:0;margin:0"><legend>Your rating</legend><div class="rv-star-row">${[5, 4, 3, 2, 1].map(n => `<input type="radio" name="rating" id="rv-${n}" value="${n}" required><label for="rv-${n}" title="${n} out of 5"><span class="sr-only">${n} out of 5</span>★</label>`).join("")}</div><span class="error-msg" role="alert"></span></fieldset>
        <div class="field"><label for="rv-name">Your name</label><input id="rv-name" name="name" type="text" maxlength="80" autocomplete="name" required><span class="error-msg" role="alert"></span></div>
        <div class="field"><label for="rv-role">Role or brand <span class="opt">(optional)</span></label><input id="rv-role" name="role" type="text" maxlength="80" placeholder="e.g. YouTuber"><span class="error-msg" role="alert"></span></div>
        <div class="field"><label for="rv-product">What did you use? <span class="opt">(optional)</span></label><select id="rv-product" name="product"><option value="">Choose…</option>${WHAT.map(w => `<option>${esc(w)}</option>`).join("")}</select></div>
        <div class="field"><label for="rv-email">Email <span class="opt">(optional, never shown)</span></label><input id="rv-email" name="email" type="email" autocomplete="email"><span class="error-msg" role="alert"></span></div>
        <div class="field" style="grid-column:1/-1"><label for="rv-text">Your review</label><textarea id="rv-text" name="text" maxlength="800" data-min="20" required></textarea><span class="error-msg" role="alert"></span></div>
        <div class="field" style="grid-column:1/-1"><label class="check"><input type="checkbox" name="consent" required> <span>I agree that AI MANGA INDIA may publish my name and review on this website.</span></label><span class="error-msg" role="alert"></span></div>
        <input class="hp" type="text" name="company_website" tabindex="-1" autocomplete="off" aria-hidden="true">
      </div><div class="form-status" id="review-status" role="status" aria-live="polite" tabindex="-1"></div>
      <button class="btn btn-primary" type="submit" style="margin-top:14px">Submit review</button></form></div>`;
    document.body.appendChild(modal);
    modal.addEventListener("click", e => { if (e.target.closest("[data-close]")) AMI.closeLayer(modal); });
    AMI.hydrateIcons && AMI.hydrateIcons(modal);
    const form = modal.querySelector("form"), status = modal.querySelector("#review-status"), btn = form.querySelector("button[type=submit]");
    const show = (cls, html) => { status.className = `form-status show ${cls}`; status.innerHTML = html; };
    form.addEventListener("input", e => { const f = e.target.closest(".field"); if (f && f.classList.contains("invalid")) { f.classList.remove("invalid"); const m = f.querySelector(".error-msg"); if (m) m.textContent = ""; } });
    form.addEventListener("submit", async e => {
      e.preventDefault(); status.className = "form-status";
      const bad = (el, msg) => { const f = el.closest(".field"); f.classList.add("invalid"); f.querySelector(".error-msg").textContent = msg; el.focus(); };
      const d = Object.fromEntries(new FormData(form)); let ok = true;
      form.querySelectorAll(".field").forEach(f => { f.classList.remove("invalid"); const m = f.querySelector(".error-msg"); if (m) m.textContent = ""; });
      if (!d.consent) { bad(form.consent, "Please allow us to publish your review."); ok = false; }
      if ((d.text || "").trim().length < 20) { bad(form.text, "Please write at least 20 characters."); ok = false; }
      if (d.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.email)) { bad(form.email, "Enter a valid email address."); ok = false; }
      if ((d.name || "").trim().length < 2) { bad(form.name, "Please enter your name."); ok = false; }
      if (!d.rating) { bad(form.querySelector("input[name=rating]"), "Please choose a rating."); ok = false; }
      if (!ok) { show("err", "Please fix the highlighted fields."); return; }
      if (d.company_website || Date.now() - loaded < 4000) { show("err", "That was submitted very quickly. Please check your review and try again."); return; }
      delete d.company_website;
      if (!cfg.reviewEndpoint) {
        const body = `Rating: ${d.rating}/5\nName: ${d.name}\nRole/brand: ${d.role || "-"}\nUsed: ${d.product || "-"}\n\n${d.text}\n\nI agree that AI MANGA INDIA may publish my name and review.`;
        show("warn", `<strong>Not sent yet.</strong> The review form isn't connected, so nothing was delivered. Your review is valid. You can send it by email instead.<div class="flex" style="margin-top:12px"><a class="btn btn-primary btn-sm" target="_blank" rel="noopener noreferrer" href="${esc(AMI.gmail(cfg.contactEmail, "Review for AI MANGA INDIA", body))}">Send by email</a></div>`);
        return;
      }
      const last = AMI.store.get("ami_last_review", 0); if (Date.now() - last < 60000) { show("err", "Please wait a moment before sending another review."); return; } AMI.store.set("ami_last_review", Date.now());
      btn.disabled = true; btn.textContent = "Sending…";
      try {
        const r = await fetch(cfg.reviewEndpoint, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(d) });
        const j = await r.json().catch(() => ({})); if (!r.ok || !j.ok) throw new Error(j.message || "failed");
        form.reset(); show("ok", "<strong>Thank you. Your review was received.</strong> We check every review before it appears on the website."); AMI.toast("Review received", "success");
      } catch (err) { show("err", `We couldn't send your review. Please try again, or email <a href="mailto:${esc(cfg.contactEmail)}" style="text-decoration:underline">${esc(cfg.contactEmail)}</a>.`); }
      btn.disabled = false; btn.textContent = "Submit review";
    });
  }

  AMI.onReady(() => {
    document.addEventListener("click", e => { const b = e.target.closest("[data-review]"); if (!b) return; e.preventDefault(); if (!modal) build(); AMI.openLayer(modal); });
  });
})();
