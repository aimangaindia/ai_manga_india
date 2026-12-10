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

  /* Home: packages with real prices, read from the same catalog as the service pages */
  AMI.onReady(() => {
    const box = document.getElementById("home-packages"); if (!box) return;
    const want = ["graphic-design", "manga-character-design", "digital-art"];
    AMI.loadCatalog().then(cat => {
      const html = want.map(slug => {
        const s = cat.services.find(x => x.slug === slug); if (!s || !(s.packages || []).length) return "";
        const prices = s.packages.map(p => p.price).filter(n => typeof n === "number");
        const from = prices.length ? AMI.money(Math.min(...prices)) : "";
        const tiers = s.packages.map(p => `<li><span>${AMI.esc(p.tier || p.title)}</span><strong>${typeof p.price === "number" ? AMI.money(p.price) : "Quote"}</strong></li>`).join("");
        return `<article class="home-pkg reveal"><span class="eyebrow">${AMI.esc(s.title)}</span><h3>Packages from ${from}</h3><ul>${tiers}</ul><a class="btn btn-ghost btn-sm" href="/services/${s.slug}">See details and order</a></article>`;
      }).join("");
      if (html) { box.innerHTML = html; AMI.observeReveal(box); }
    }).catch(() => {});
  });

  /* Template Studio is hidden for now (config.showTemplateStudio). */
  AMI.onReady(() => {
    if ((AMI.cfg || window.AMI_CONFIG || {}).showTemplateStudio) return;
    const h = document.getElementById("studio-h"); if (h) { const sec = h.closest("section"); if (sec) sec.hidden = true; }
    document.querySelectorAll('a[href="editor.html"]').forEach(a => { if (a.closest(".hero-links")) { const n = a.previousSibling; if (n && n.nodeType === 3) n.textContent = n.textContent.replace(/\s*·\s*$/, ""); a.remove(); } });
  });
