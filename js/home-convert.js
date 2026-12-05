/* home-convert.js — homepage conversion helpers. Uses only real data: counts come from the site's own content,
   videos come from the portfolio, FAQ answers come from AMI_DATA.faqs. Nothing here is invented. */
(() => {
  const AMI = window.AMI;
  AMI.onReady(() => {
    const D = AMI.data, cfg = AMI.cfg, esc = AMI.esc;

    // 1) "At a glance" strip: honest counts taken from the site content itself
    const strip = document.getElementById("proof-list");
    if (strip) {
      const ways = ((cfg.socialProfiles || []).filter(p => p.url).length) + 1; // social apps + email
      const draw = services => { strip.innerHTML = [
        [D.projects.length, "portfolio works"], [D.projects.filter(p => p.video).length, "AI videos"], [services, "creative services"], [ways, "ways to contact us"]
      ].map(([n, l]) => `<li><strong>${n}</strong><span>${l}</span></li>`).join(""); };
      draw(6);
      if (AMI.loadCatalog) AMI.loadCatalog().then(c => c && c.services && draw(c.services.length)).catch(() => {});
    }

    // 2) "See it in action": real AI series videos from the portfolio
    const vids = document.getElementById("home-videos");
    if (vids && AMI.projectCard) {
      const list = ["bheem-launches-forward", "bheem-golden-speed-strike", "dragon-vs-void-hunters"].map(id => D.projects.find(p => p.id === id)).filter(Boolean);
      vids.innerHTML = list.map(AMI.projectCard).join(""); AMI.observeReveal && AMI.observeReveal(vids);
      const yt = (cfg.socialProfiles || []).find(p => p.id === "youtube" && p.url), b = document.getElementById("home-yt");
      if (yt && b) { b.href = yt.url; b.target = "_blank"; b.rel = "noopener noreferrer"; }
    }

    // 3) Real testimonials only: the section stays hidden until genuine ones are added in data.js
    const t = document.getElementById("home-testimonials"); if (t && D.testimonials.length) t.hidden = false;

    // 4) Short FAQ, same answers as the FAQ page
    const fl = document.getElementById("home-faq-list");
    if (fl) {
      const want = ["How can I order a custom AI video?", "Can I request a custom advertisement?", "How long does a custom project take?", "How do digital downloads work?", "Are refunds available for digital products?"];
      fl.innerHTML = want.map(q => D.faqs.find(f => f.q === q)).filter(Boolean).map(f => `<details class="acc reveal in"><summary>${esc(f.q)}${AMI.icon("plus")}</summary><div class="acc-body"><p>${esc(f.a)}</p></div></details>`).join("");
    }

    // 5) Email line under the final call to action
    document.querySelectorAll("[data-home-email]").forEach(a => { if (cfg.contactEmail) { a.href = AMI.gmail(cfg.contactEmail, "Project inquiry", ""); a.target = "_blank"; a.rel = "noopener noreferrer"; a.textContent = cfg.contactEmail; } });
  });
})();
