/* reviews.js — reviews for AI MANGA INDIA: the "Write a review" form, the shared review card, the report dialog and small previews.
   RULES: reviews are saved as PENDING and appear only after the owner approves them in /admin-reviews.html.
   Ratings and counts shown on the site come only from approved reviews. A "Verified client" badge appears only when the owner has verified it.
   If the review backend is not configured, the site says so and offers an e-mail instead; it never pretends a review was received. */
(() => {
  const AMI = (window.AMI = window.AMI || {});
  const cfg = AMI.cfg, ic = AMI.icon, esc = s => AMI.esc(s);
  const R = (AMI.reviews = {});
  const loaded = Date.now();
  R.SERVICES = ["AI Video Production & Animation", "AI Video Advertising & Commercials", "Graphic Design & Visual Branding", "Digital Art & Illustration", "AI Manga & Character Design", "Custom Creative Services", "Digital product"];
  const REASONS = [["spam", "Spam or advertising"], ["offensive", "Offensive or abusive"], ["fake", "Looks fake or not a real customer"], ["personal_info", "Shows private information"], ["other", "Something else"]];

  R.stars = n => `<span class="rv-stars" role="img" aria-label="${n} out of 5 stars">${"★".repeat(n)}<span class="off">${"★".repeat(5 - n)}</span></span>`;
  R.fromStatic = () => ((AMI.data && AMI.data.testimonials) || []).map(t => ({ id: null, name: t.name, role: t.role || "", service: t.product || "", rating: t.rating, title: t.title || "", text: t.text, verified: !!t.verified, date: t.date || "" }));
  const fmt = d => { if (!d) return ""; const x = new Date(d + "T00:00:00"); return isNaN(x) ? "" : x.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }); };
  R.card = r => {
    const ini = (r.name || "?").split(/\s+/).map(w => w[0]).join("").slice(0, 2).toUpperCase(), long = (r.text || "").length > 220;
    return `<article class="rv-card reveal">
      <div class="rv-top">${R.stars(r.rating)}${r.verified ? `<span class="rv-badge" title="The studio checked this reviewer's order or project">${ic("check")} Verified client</span>` : ""}</div>
      ${r.title ? `<h3>${esc(r.title)}</h3>` : ""}
      <p class="rv-text${long ? " clamp" : ""}">${esc(r.text)}</p>${long ? `<button class="rv-more" type="button" aria-expanded="false">Read more</button>` : ""}
      <div class="rv-foot"><span class="rv-av" aria-hidden="true">${esc(ini)}</span><div><strong>${esc(r.name)}</strong>${r.role ? `<small>${esc(r.role)}</small>` : ""}</div></div>
      <div class="rv-meta">${r.service ? `<span>${esc(r.service)}</span>` : ""}${fmt(r.date) ? `<time datetime="${esc(r.date)}">${esc(fmt(r.date))}</time>` : ""}${r.id ? `<button class="rv-report" type="button" data-report="${esc(r.id)}" aria-label="Report this review">Report</button>` : ""}</div></article>`;
  };
  R.fetchList = async params => {
    if (!cfg.reviewsEndpoint) { const e = new Error("off"); e.code = "not_configured"; throw e; }
    const res = await fetch(cfg.reviewsEndpoint + "?" + new URLSearchParams(params), { headers: { Accept: "application/json" } });
    const j = await res.json().catch(() => ({}));
    if (!res.ok || !j.ok) { const e = new Error(j.message || "failed"); e.code = j.error || "failed"; throw e; }
    return j;
  };
  /** Small list for the home page and service pages. Database first, then owner-approved static ones, else the empty-state HTML. */
  R.preview = async (box, { service = "", limit = 3, emptyHTML = "" } = {}) => {
    if (!box) return; let list = [];
    try { const j = await R.fetchList({ service, sort: "highest", per: Math.max(3, limit) }); list = j.reviews; }
    catch (e) { list = R.fromStatic().filter(r => !service || r.service === service); }
    list = list.slice(0, limit);
    box.innerHTML = list.length ? list.map(R.card).join("") : emptyHTML; AMI.observeReveal && AMI.observeReveal(box);
  };

  let modal, rmodal;
  function shell(id, label, inner) {
    const m = document.createElement("div"); m.className = "modal review-modal"; m.id = id; m.setAttribute("role", "dialog"); m.setAttribute("aria-modal", "true"); m.setAttribute("aria-label", label); m.setAttribute("aria-hidden", "true");
    m.innerHTML = `<div class="modal-backdrop" data-close></div><div class="modal-dialog"><button class="icon-btn modal-x" type="button" data-close aria-label="Close">${ic("x")}</button>${inner}</div>`;
    document.body.appendChild(m); m.addEventListener("click", e => { if (e.target.closest("[data-close]")) AMI.closeLayer(m); }); AMI.hydrateIcons && AMI.hydrateIcons(m); return m;
  }
  const clearErr = form => form.addEventListener("input", e => { const f = e.target.closest(".field"); if (f && f.classList.contains("invalid")) { f.classList.remove("invalid"); const m = f.querySelector(".error-msg"); if (m) m.textContent = ""; } });

  function build() {
    modal = shell("review-modal", "Write a review", `<h2>Write a review</h2><p class="muted" style="margin:6px 0 18px">Tell us how it went. Every review is checked before it is published, and nothing is published without your permission. Your email is never shown.</p>
      <form id="review-form" novalidate><div class="form-grid">
        <fieldset class="field rv-stars-field" style="grid-column:1/-1;border:0;padding:0;margin:0"><legend>Your rating</legend><div class="rv-star-row">${[5, 4, 3, 2, 1].map(n => `<input type="radio" name="rating" id="rv-${n}" value="${n}" required><label for="rv-${n}" title="${n} out of 5"><span class="sr-only">${n} out of 5</span>★</label>`).join("")}</div><span class="error-msg" role="alert"></span></fieldset>
        <div class="field"><label for="rv-name">Your name</label><input id="rv-name" name="name" type="text" maxlength="80" autocomplete="name" required><span class="error-msg" role="alert"></span></div>
        <div class="field"><label for="rv-email">Email <span class="opt">(private, never shown)</span></label><input id="rv-email" name="email" type="email" autocomplete="email" required><span class="error-msg" role="alert"></span></div>
        <div class="field"><label for="rvm-service">Service received</label><select id="rvm-service" name="service" required><option value="">Choose…</option>${R.SERVICES.map(w => `<option>${esc(w)}</option>`).join("")}</select><span class="error-msg" role="alert"></span></div>
        <div class="field"><label for="rv-role">Role or brand <span class="opt">(optional)</span></label><input id="rv-role" name="role" type="text" maxlength="80" placeholder="e.g. YouTuber"></div>
        <div class="field" style="grid-column:1/-1"><label for="rv-title">Review title <span class="opt">(optional)</span></label><input id="rv-title" name="title" type="text" maxlength="80"></div>
        <div class="field" style="grid-column:1/-1"><label for="rv-text">Your review</label><textarea id="rv-text" name="text" maxlength="800" required></textarea><span class="error-msg" role="alert"></span></div>
        <div class="field" style="grid-column:1/-1"><label class="check"><input type="checkbox" name="consent" required> <span>I agree that AI MANGA INDIA may publish my name and review on this website.</span></label><span class="error-msg" role="alert"></span></div>
        <input class="hp" type="text" name="company_website" tabindex="-1" autocomplete="off" aria-hidden="true">
      </div><div class="form-status" id="review-status" role="status" aria-live="polite" tabindex="-1"></div>
      <button class="btn btn-primary" type="submit" style="margin-top:14px">Submit review</button></form>`);
    const form = modal.querySelector("form"), status = modal.querySelector("#review-status"), btn = form.querySelector("button[type=submit]");
    const show = (cls, html) => { status.className = `form-status show ${cls}`; status.innerHTML = html; };
    clearErr(form);
    form.addEventListener("submit", async e => {
      e.preventDefault(); status.className = "form-status";
      const bad = (el, msg) => { const f = el.closest(".field"); f.classList.add("invalid"); f.querySelector(".error-msg").textContent = msg; el.focus(); };
      const d = Object.fromEntries(new FormData(form)); let ok = true;
      form.querySelectorAll(".field").forEach(f => { f.classList.remove("invalid"); const m = f.querySelector(".error-msg"); if (m) m.textContent = ""; });
      if (!d.consent) { bad(form.consent, "Please allow us to publish your review."); ok = false; }
      if ((d.text || "").trim().length < 20) { bad(form.text, "Please write at least 20 characters."); ok = false; }
      if (!d.service) { bad(form.service, "Please choose the service you received."); ok = false; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.email || "")) { bad(form.email, "Enter a valid email address."); ok = false; }
      if ((d.name || "").trim().length < 2) { bad(form.name, "Please enter your name."); ok = false; }
      if (!d.rating) { bad(form.querySelector("input[name=rating]"), "Please choose a rating."); ok = false; }
      if (!ok) { show("err", "Please fix the highlighted fields."); return; }
      if (d.company_website || Date.now() - loaded < 4000) { show("err", "That was submitted very quickly. Please check your review and try again."); return; }
      delete d.company_website;
      const mailFallback = why => { const body = `Rating: ${d.rating}/5\nName: ${d.name}\nService: ${d.service}\nRole/brand: ${d.role || "-"}\nTitle: ${d.title || "-"}\n\n${d.text}\n\nI agree that AI MANGA INDIA may publish my name and review.`;
        show("warn", `<strong>Not sent yet.</strong> ${why} Nothing was delivered. You can send your review by email instead.<div class="flex" style="margin-top:12px"><a class="btn btn-primary btn-sm" target="_blank" rel="noopener noreferrer" href="${esc(AMI.gmail(cfg.contactEmail, "Review for AI MANGA INDIA", body))}">Send by email</a></div>`); };
      if (!cfg.reviewEndpoint) return mailFallback("The review form isn't connected yet.");
      const last = AMI.store.get("ami_last_review", 0); if (Date.now() - last < 60000) { show("err", "Please wait a moment before sending another review."); return; }
      btn.disabled = true; btn.textContent = "Sending…";
      try {
        const r = await fetch(cfg.reviewEndpoint, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(d) });
        const j = await r.json().catch(() => ({}));
        if (r.ok && j.ok) { AMI.store.set("ami_last_review", Date.now()); form.reset(); show("ok", "<strong>Thank you. Your review was received.</strong> It is waiting for our approval and will appear on the website once we have checked it."); AMI.toast("Review received", "success"); }
        else if (j.error === "not_configured") mailFallback("The review system isn't connected yet.");
        else show("err", esc(j.message || "We couldn't send your review. Please try again."));
      } catch (err) { mailFallback("We couldn't reach the server."); }
      btn.disabled = false; btn.textContent = "Submit review";
    });
  }

  function buildReport() {
    rmodal = shell("report-modal", "Report a review", `<h2>Report this review</h2><p class="muted" style="margin:6px 0 18px">Tell us what is wrong. The owner will check it. Nothing is removed automatically.</p>
      <form id="report-form" novalidate><input type="hidden" name="review_id"><div class="field"><label for="rp-reason">Reason</label><select id="rp-reason" name="reason" required><option value="">Choose…</option>${REASONS.map(([v, t]) => `<option value="${v}">${esc(t)}</option>`).join("")}</select><span class="error-msg" role="alert"></span></div>
        <div class="field" style="margin-top:14px"><label for="rp-details">Details <span class="opt">(optional)</span></label><textarea id="rp-details" name="details" maxlength="300" style="min-height:90px"></textarea></div>
        <input class="hp" type="text" name="company_website" tabindex="-1" autocomplete="off" aria-hidden="true">
        <div class="form-status" id="report-status" role="status" aria-live="polite" tabindex="-1"></div><button class="btn btn-primary" type="submit" style="margin-top:14px">Send report</button></form>`);
    const form = rmodal.querySelector("form"), status = rmodal.querySelector("#report-status"), btn = form.querySelector("button[type=submit]");
    const show = (cls, html) => { status.className = `form-status show ${cls}`; status.innerHTML = html; }; clearErr(form);
    form.addEventListener("submit", async e => {
      e.preventDefault(); const d = Object.fromEntries(new FormData(form)); status.className = "form-status";
      if (!d.reason) { const f = form.reason.closest(".field"); f.classList.add("invalid"); f.querySelector(".error-msg").textContent = "Please choose a reason."; return; }
      btn.disabled = true; btn.textContent = "Sending…";
      try {
        const r = await fetch(cfg.reportEndpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(d) }); const j = await r.json().catch(() => ({}));
        if (r.ok && j.ok) { form.reset(); show("ok", "<strong>Thank you.</strong> We will check this review."); }
        else show("warn", `<strong>Not sent.</strong> ${esc(j.message || "Reporting isn't available right now.")} You can email <a style="text-decoration:underline" href="mailto:${esc(cfg.contactEmail)}">${esc(cfg.contactEmail)}</a>.`);
      } catch (err) { show("warn", `<strong>Not sent.</strong> We couldn't reach the server. You can email <a style="text-decoration:underline" href="mailto:${esc(cfg.contactEmail)}">${esc(cfg.contactEmail)}</a>.`); }
      btn.disabled = false; btn.textContent = "Send report";
    });
  }

  AMI.onReady(() => {
    document.addEventListener("click", e => {
      const more = e.target.closest(".rv-more"); if (more) { const t = more.previousElementSibling, open = t.classList.toggle("clamp") === false; more.textContent = open ? "Show less" : "Read more"; more.setAttribute("aria-expanded", String(open)); return; }
      const rep = e.target.closest("[data-report]"); if (rep) { e.preventDefault(); if (!rmodal) buildReport(); rmodal.querySelector("[name=review_id]").value = rep.dataset.report; AMI.openLayer(rmodal); return; }
      const b = e.target.closest("[data-review]"); if (!b) return; e.preventDefault(); if (!modal) build();
      const sel = modal.querySelector("#rvm-service"); if (b.dataset.service) sel.value = b.dataset.service; AMI.openLayer(modal);
    });
  });
})();
