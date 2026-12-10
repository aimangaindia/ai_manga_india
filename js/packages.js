/* Packages page: every package and add-on, read from data/catalog.json (the same data as the service pages). */
(function () {
  "use strict";
  AMI.onReady(() => {
    const list = document.getElementById("pk-list"), jump = document.getElementById("pk-jump"); if (!list) return;
    const esc = AMI.esc, ic = n => AMI.icon(n);
    AMI.loadCatalog().then(cat => {
      const svcs = cat.services.filter(s => (s.packages || []).length);
      if (!svcs.length) { list.innerHTML = '<div class="state-box"><h3>Packages coming soon</h3><p>Tell us what you need and we will send a written quote.</p><a class="btn btn-primary" href="contact.html">Request a quote</a></div>'; return; }
      jump.innerHTML = svcs.map(s => `<a href="#${s.slug}">${esc(s.title)}</a>`).join("");
      list.innerHTML = svcs.map(s => {
        const samples = AMI.data.projects.filter(p => (s.portfolio || []).includes(p.category)).slice(0, 3);
        const order = (t, price) => `data-order data-kind="service" data-item="${esc(t)}" data-price="${esc(price || "")}"`;
        return `<section class="pk-block" id="${s.slug}"><div class="block-title"><h2>${esc(s.title)}</h2><a class="btn btn-ghost btn-sm" href="/services/${s.slug}">About this service</a></div>
          ${s.packageAudience ? `<p class="muted" style="margin:0 0 20px">${esc(s.packageAudience)}</p>` : ""}
          <div class="pkg-grid">${s.packages.map(p => `<article class="pkg-card"><span class="tag">${esc(p.tier || "Package")}</span><h3>${esc(p.title)}</h3><div class="price-line">${typeof p.price === "number" ? AMI.money(p.price) : "Quote on request"}</div>
            <ul>${(p.features || []).map(f => `<li>${ic("check")}<span>${esc(f)}</span></li>`).join("")}</ul>
            <a class="btn btn-primary btn-sm" href="contact.html?service=${encodeURIComponent(s.value)}&topic=${encodeURIComponent(p.title)}" ${order(p.title, typeof p.price === "number" ? AMI.money(p.price) : "")}>Order this package</a></article>`).join("")}</div>
          ${(s.addons || []).length ? `<h3 class="pk-sub">Paid add-ons</h3><ul class="pk-addons">${s.addons.map(a => `<li><span>${esc(a.title)}</span><strong>${esc(a.price)}</strong><a class="btn btn-ghost btn-sm" href="contact.html?service=${encodeURIComponent(s.value)}&topic=${encodeURIComponent(a.title)}" ${order(a.title, a.price)}>Add</a></li>`).join("")}</ul>` : ""}
          ${samples.length ? `<h3 class="pk-sub">Sample work</h3><div class="pk-samples">${samples.map(p => `<a href="portfolio.html?project=${p.id}"><img src="${p.image}" alt="${esc(p.title)}" width="640" height="360" loading="lazy"><span>${esc(p.title)}</span></a>`).join("")}</div>` : ""}</section>`;
      }).join("");
      AMI.hydrateIcons && AMI.hydrateIcons(list); AMI.observeReveal && AMI.observeReveal(list);
    }).catch(() => { list.innerHTML = '<div class="state-box"><h3>Packages could not load</h3><p>Please <a href="contact.html" style="text-decoration:underline">contact us</a> for prices.</p></div>'; });
  });
})();
