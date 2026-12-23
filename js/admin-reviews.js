/* admin-reviews.js — owner-only review moderation page. All real checks happen on the server (api/admin_reviews.py needs ADMIN_TOKEN).
   The key is kept in sessionStorage (this tab only). Nothing here can be used without the key. */
(() => {
  const AMI = (window.AMI = window.AMI || {}), esc = s => AMI.esc(s), $ = id => document.getElementById(id);
  const SERVICES = ["AI Video Production & Animation", "AI Video Advertising & Commercials", "Graphic Design & Visual Branding", "Digital Art & Illustration", "AI Manga & Character Design", "Custom Creative Services", "Digital product"];
  let key = "", st = { status: "pending", service: "", rating: 0, q: "", page: 1 }, data = null;
  try { key = sessionStorage.getItem("ami_admin_key") || ""; } catch (e) {}
  const api = async (method, body, qs) => {
    const r = await fetch("/api/admin_reviews" + (qs || ""), { method, headers: { Authorization: "Bearer " + key, "Content-Type": "application/json", Accept: "application/json" }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({})); if (!r.ok || !j.ok) { const e = new Error(j.message || "Request failed"); e.code = j.error; throw e; } return j;
  };
  const say = (el, cls, t) => { el.className = "form-status show " + cls; el.textContent = t; };
  const fmt = d => (d || "").slice(0, 10);
  function tabs() {
    const c = data.counts; $("adm-tabs").innerHTML = [["pending", "Pending"], ["approved", "Approved"], ["rejected", "Rejected"], ["all", "All"]].map(([k, t]) => `<button class="chip${st.status === k ? " active" : ""}" type="button" data-tab="${k}">${t} (${k === "all" ? c.total : c[k]})</button>`).join("");
  }
  function card(r) {
    return `<article class="adm-card card" data-id="${esc(r.id)}"><div class="adm-row"><div><strong>${esc(r.customer_name)}</strong> <small>${esc(r.role || "")}</small><br><small class="muted">${esc(r.customer_email || "no email")} (private) · ${esc(r.service_category)} · ${esc(fmt(r.created_at))}</small></div>
      <div class="adm-badges"><span class="rv-stars" role="img" aria-label="${r.rating} out of 5">${"★".repeat(r.rating)}<span class="off">${"★".repeat(5 - r.rating)}</span></span><span class="adm-pill ${esc(r.moderation_status)}">${esc(r.moderation_status)}</span>${r.verification_status === "verified" ? `<span class="adm-pill verified">verified</span>` : ""}${r.reports ? `<span class="adm-pill rep">${r.reports} report${r.reports > 1 ? "s" : ""}</span>` : ""}</div></div>
      ${r.review_title ? `<h3>${esc(r.review_title)}</h3>` : ""}<p>${esc(r.review_content)}</p>
      <div class="adm-actions">${r.moderation_status !== "approved" ? `<button class="btn btn-primary btn-sm" data-act="approve">Approve</button>` : ""}${r.moderation_status !== "rejected" ? `<button class="btn btn-ghost btn-sm" data-act="reject">Reject</button>` : ""}${r.moderation_status !== "pending" ? `<button class="btn btn-ghost btn-sm" data-act="pending">Back to pending</button>` : ""}
        ${r.verification_status === "verified" ? `<button class="btn btn-ghost btn-sm" data-act="unverify">Remove verified</button>` : `<button class="btn btn-ghost btn-sm" data-act="verify">Mark verified</button>`}<button class="btn btn-ghost btn-sm" data-act="edit">Edit</button><button class="btn btn-ghost btn-sm danger" data-act="delete">Delete</button></div></article>`;
  }
  function editForm(r) {
    return `<form class="adm-edit" data-id="${esc(r.id)}"><div class="form-grid"><div class="field"><label>Name</label><input name="name" value="${esc(r.customer_name)}" maxlength="80"></div><div class="field"><label>Role or brand</label><input name="role" value="${esc(r.role || "")}" maxlength="80"></div>
      <div class="field"><label>Service</label><select name="service">${SERVICES.map(s => `<option${s === r.service_category ? " selected" : ""}>${esc(s)}</option>`).join("")}</select></div><div class="field"><label>Title</label><input name="title" value="${esc(r.review_title || "")}" maxlength="80"></div>
      <div class="field" style="grid-column:1/-1"><label>Review text (keep the customer's meaning; the rating cannot be changed)</label><textarea name="text" maxlength="800">${esc(r.review_content)}</textarea></div></div>
      <div class="flex"><button class="btn btn-primary btn-sm" type="submit">Save</button><button class="btn btn-ghost btn-sm" type="button" data-act="cancel">Cancel</button></div></form>`;
  }
  async function load() {
    const qs = "?" + new URLSearchParams({ status: st.status, service: st.service, rating: st.rating || "", q: st.q, page: st.page });
    try { data = await api("GET", null, qs); } catch (e) {
      if (e.code === "unauthorized" || e.code === "admin_not_configured" || e.code === "not_configured" || e.code === "rate_limited") { lock(e.message); return false; }
      say($("adm-status"), "err", e.message); return false;
    }
    $("adm-status").className = "form-status"; tabs();
    $("adm-list").innerHTML = data.reviews.length ? data.reviews.map(card).join("") : `<p class="state-box">No reviews here.</p>`;
    $("adm-page").textContent = `Page ${data.page} of ${data.pages} · ${data.total} review${data.total === 1 ? "" : "s"}`; $("adm-prev").disabled = data.page <= 1; $("adm-next").disabled = data.page >= data.pages; return true;
  }
  function lock(msg) { key = ""; try { sessionStorage.removeItem("ami_admin_key"); } catch (e) {} $("adm-app").hidden = true; $("adm-login").hidden = false; $("adm-lock").hidden = true; if (msg) say($("adm-login-status"), "err", msg); }
  async function unlock() { if (await load()) { $("adm-login").hidden = true; $("adm-app").hidden = false; $("adm-lock").hidden = false; $("adm-login-status").className = "form-status"; try { sessionStorage.setItem("ami_admin_key", key); } catch (e) {} } }
  AMI.onReady(() => {
    const sv = $("adm-service"); SERVICES.forEach(s => sv.insertAdjacentHTML("beforeend", `<option>${esc(s)}</option>`));
    $("adm-login").addEventListener("submit", e => { e.preventDefault(); key = $("adm-key").value.trim(); $("adm-key").value = ""; if (key) unlock(); });
    $("adm-lock").addEventListener("click", () => lock());
    const reload = () => { st.page = 1; load(); };
    sv.addEventListener("change", e => { st.service = e.target.value; reload(); }); $("adm-rating").addEventListener("change", e => { st.rating = Number(e.target.value); reload(); });
    let t; $("adm-q").addEventListener("input", e => { clearTimeout(t); t = setTimeout(() => { st.q = e.target.value; reload(); }, 350); });
    $("adm-prev").addEventListener("click", () => { st.page--; load(); }); $("adm-next").addEventListener("click", () => { st.page++; load(); });
    $("adm-tabs").addEventListener("click", e => { const b = e.target.closest("[data-tab]"); if (b) { st.status = b.dataset.tab; reload(); } });
    $("adm-list").addEventListener("click", async e => {
      const b = e.target.closest("[data-act]"); if (!b) return; const card = b.closest(".adm-card, .adm-edit"), id = card.dataset.id, act = b.dataset.act, r = data.reviews.find(x => x.id === id);
      if (act === "cancel") return load();
      if (act === "edit") { card.insertAdjacentHTML("afterend", editForm(r)); card.hidden = true; return; }
      let body = { action: act, id };
      if (act === "delete" && !confirm("Delete this review permanently? This cannot be undone.")) return;
      if (act === "verify") { if (!confirm("Mark as verified ONLY if you have checked a real order or project for this person. Continue?")) return; body.confirmed = true; }
      try { await api("POST", body); await load(); say($("adm-status"), "ok", "Done."); } catch (err) { say($("adm-status"), "err", err.message); }
    });
    $("adm-list").addEventListener("submit", async e => {
      const f = e.target.closest(".adm-edit"); if (!f) return; e.preventDefault(); const d = Object.fromEntries(new FormData(f));
      try { await api("POST", { action: "edit", id: f.dataset.id, name: d.name, role: d.role, title: d.title, text: d.text, service: d.service }); await load(); say($("adm-status"), "ok", "Saved."); } catch (err) { say($("adm-status"), "err", err.message); }
    });
    if (key) unlock();
  });
})();
