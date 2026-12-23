/* reviews-page.js — the /reviews page: rating summary, filters, sorting, load more.
   Data comes from /api/reviews (approved reviews only). If the database is not connected the page falls back to the owner-approved list in js/data.js
   (testimonials). With neither it shows an honest empty state. Averages and counts are always computed from real approved reviews, never invented. */
(() => {
  const AMI = (window.AMI = window.AMI || {}), R = () => AMI.reviews, esc = s => AMI.esc(s);
  const $ = id => document.getElementById(id);
  const PER = 9; let mode = "api", st = { sort: "newest", rating: 0, service: "", page: 1 }, statsCache = null, staticAll = [];

  const statsOf = list => { const d = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 }; list.forEach(r => d[r.rating]++); return { count: list.length, average: list.length ? Math.round(list.reduce((a, r) => a + r.rating, 0) / list.length * 10) / 10 : 0, distribution: d }; };
  function summary(s) {
    const box = $("rv-summary"), c = $("rv-controls");
    if (!s.count) { c.hidden = true; box.innerHTML = `<div class="rv-empty"><h2>No reviews yet</h2><p>We only show genuine, approved reviews, so this page stays empty until the first customer shares their experience. Worked with us or bought a product? We would love to hear how it went.</p><button class="btn btn-primary" type="button" data-review>Write the first review</button></div>`; return false; }
    c.hidden = false;
    box.innerHTML = `<div class="rv-summary"><div class="rv-avg"><strong>${esc(s.average.toFixed(1))}</strong>${R().stars(Math.round(s.average))}<span>${s.count} approved review${s.count === 1 ? "" : "s"}</span></div>
      <ul class="rv-bars" aria-label="Rating distribution">${[5, 4, 3, 2, 1].map(n => { const v = Number(s.distribution[n] || 0), p = Math.round(v / s.count * 100); return `<li><button type="button" class="rv-bar" data-star="${n}" aria-label="Show ${n} star reviews (${v})"><span>${n}★</span><i><b style="width:${p}%"></b></i><em>${v}</em></button></li>`; }).join("")}</ul></div>`;
    return true;
  }
  function paintCards(list, append) {
    const g = $("rv-grid");
    if (!list.length && !append) { g.innerHTML = `<p class="state-box">No reviews match this filter. <button class="btn btn-ghost btn-sm" type="button" id="rv-clear">Clear filters</button></p>`; return; }
    if (!append) g.innerHTML = ""; g.insertAdjacentHTML("beforeend", list.map(R().card).join("")); AMI.observeReveal && AMI.observeReveal(g);
  }
  function staticView(append) {
    let l = staticAll.filter(r => (!st.rating || r.rating === st.rating) && (!st.service || r.service === st.service));
    l = l.slice().sort((a, b) => st.sort === "highest" ? b.rating - a.rating : st.sort === "lowest" ? a.rating - b.rating : String(b.date).localeCompare(String(a.date)));
    const part = l.slice((st.page - 1) * PER, st.page * PER); paintCards(part, append); $("rv-more").hidden = st.page * PER >= l.length;
  }
  async function load(append) {
    if (mode === "static") return staticView(append);
    try {
      const j = await R().fetchList({ service: st.service, rating: st.rating || "", sort: st.sort, page: st.page, per: PER });
      if (!statsCache || !append) { statsCache = j.stats; if (!summary(j.stats)) { $("rv-grid").innerHTML = ""; $("rv-more").hidden = true; return; } }
      paintCards(j.reviews, append); $("rv-more").hidden = j.page >= j.pages;
    } catch (e) { mode = "static"; staticAll = R().fromStatic(); statsCache = statsOf(staticAll); if (!summary(statsCache)) { $("rv-grid").innerHTML = ""; $("rv-more").hidden = true; return; } staticView(false); }
  }
  AMI.onReady(() => {
    const sv = $("rv-service"); R().SERVICES.forEach(s => sv.insertAdjacentHTML("beforeend", `<option>${esc(s)}</option>`));
    const p = new URLSearchParams(location.search).get("service"); if (p && R().SERVICES.includes(p)) { st.service = p; sv.value = p; }
    const reload = () => { st.page = 1; load(false); };
    $("rv-sort").addEventListener("change", e => { st.sort = e.target.value; reload(); });
    $("rv-rating").addEventListener("change", e => { st.rating = Number(e.target.value); reload(); });
    sv.addEventListener("change", e => { st.service = e.target.value; reload(); });
    $("rv-more").addEventListener("click", () => { st.page++; load(true); });
    document.addEventListener("click", e => {
      const b = e.target.closest(".rv-bar"); if (b) { st.rating = Number(b.dataset.star); $("rv-rating").value = String(st.rating); reload(); $("rv-grid").scrollIntoView({ behavior: "smooth", block: "start" }); }
      if (e.target.closest("#rv-clear")) { st = { sort: "newest", rating: 0, service: "", page: 1 }; $("rv-sort").value = "newest"; $("rv-rating").value = "0"; sv.value = ""; reload(); }
    });
    load(false);
  });
})();
