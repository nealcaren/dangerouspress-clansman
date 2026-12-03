(async () => {
try {
const M = await SITE.manifest;
const V = `?v=${M.export_id}`; /* the export id keeps a browser from mixing cached files from different exports */
const response = await fetch(`data.json${V}`);
if (!response.ok) throw new Error(`HTTP ${response.status}`);
const DATA = await response.json();
const L = DATA.labels, E = DATA.episodes;
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const col = i => i == null ? "var(--other)" : `var(--k${i % 7})`;
const pcol = s => s.pq ? "var(--other)" : s.press === "black" ? "var(--k0)" : "var(--k1)";
const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const fmt = d => { const [y, m, dd] = d.split("-"); return `${+dd} ${MONTHS[+m - 1]} ${y}`; };
let cur = null, active = null;

function scopeChips(ch) {
  return (ch || []).map(([t, c], i) => `<span class="chip ${c}">${i === 0 ? `<b>${esc(t)}</b>` : esc(t)}</span>`).join("");
}

function cites(ep, ks, ext) {
  const by = Object.fromEntries(ep.sources.map(s => [s.k, s]));
  const links = (ext || []).filter(k => by[k]).map(k => `<a class="cite ext" href="${by[k].url}" target="_blank" rel="noopener"
    title="No clipping shown; opens the full page">[${esc(by[k].paper)}, ${fmt(by[k].date)} ↗]</a>`).join("");
  return links + (ks || []).filter(k => by[k] && by[k].n).sort((a, b) => by[a].n - by[b].n)
    .map(k => `<button class="cite" data-k="${k}" aria-label="Clipping ${by[k].n}">[${by[k].n}]</button>`).join("");
}

/* the index: the intro, filters on who fought the play and the outcome, and a card per case */
const FIL = {type: "", stage: ""};
function renderIndex() {
  routeRequest++;
  cur = null; pager(null);
  const opt = (k, labels) => `<option value="">All</option>` + Object.keys(labels).filter(x => E.some(e => e[k] === x))
    .map(x => `<option value="${esc(x)}"${FIL[k] === x ? " selected" : ""}>${esc(labels[x])} (${E.filter(e => e[k] === x).length})</option>`).join("");
  document.getElementById("main").innerHTML = `<section class="index">
  ${M.reader_intro || ""}
  <p class="filter"><label>Campaign <select id="f-type">${opt("type", L.type || {})}</select></label>
   <label>Outcome <select id="f-stage">${opt("stage", L.stage || {})}</select></label> <span id="f-n"></span></p>
  <div id="cards">${E.map(ep => `<a class="card" href="#${ep.id}" data-type="${esc(ep.type)}" data-stage="${esc(ep.stage)}"><p class="eyebrow">${esc([ep.city, ep.state].filter(Boolean).join(", "))} · ${esc(ep.when)}</p>
    <h3>${esc(ep.title)}</h3><p>${esc(ep.lead)}</p><p class="chips">${scopeChips(ep.chips)}</p>
    <p class="stats">${ep.n_this} sources in ${ep.n_papers} papers · ${ep.n_clips} with text${ep.map ? "" : " · not on the map"}</p></a>`).join("")}</div></section>`;
  const apply = () => { let n = 0; document.querySelectorAll("#cards .card").forEach(c => {
    const v = (!FIL.type || c.dataset.type === FIL.type) && (!FIL.stage || c.dataset.stage === FIL.stage); c.hidden = !v; n += v; });
    document.getElementById("f-n").textContent = `${n} of ${E.length} cases`; };
  document.getElementById("f-type").onchange = ev => { FIL.type = ev.target.value; apply(); };
  document.getElementById("f-stage").onchange = ev => { FIL.stage = ev.target.value; apply(); };
  apply();
  window.scrollTo(0, 0);
}

function timeline(ep) {
  if (!ep.sources.length) return "";
  const ds = ep.sources.map(s => s.date).sort();
  const t0 = Date.parse(ds[0]), t1 = Date.parse(ds[ds.length - 1]), span = Math.max(t1 - t0, 864e5 * 7);
  const week = 864e5 * 7, stack = {};
  let maxh = 0;
  const dots = ep.sources.slice().sort((a, b) => (a.n ? 1 : 0) - (b.n ? 1 : 0)).map(s => {
    const t = Date.parse(s.date), b = Math.floor((t - t0) / week);
    const h = stack[b] = (stack[b] || 0) + (s.n ? 18 : 10);
    maxh = Math.max(maxh, h);
    const left = ((t - t0) / span) * 100;
    const acc = s.pq ? "ProQuest (cited, text not reproduced)" : `${s.press} press`;
    return `<button class="${s.n ? "sel" : ""}" data-k="${s.k}" style="left:calc(${left}% - ${left / 100 * 8}px);bottom:${h - (s.n ? 16 : 8)}px;background:${pcol(s)}"
      data-tip="${esc(`${s.paper}, ${fmt(s.date)}${s.page ? `, p. ${s.page}` : ""} · ${acc}${s.n ? ` · source ${s.n}` : ""}`)}"
      aria-label="${esc(`${s.paper}, ${fmt(s.date)}`)}">${s.n || ""}</button>`;
  }).join("");
  // month ticks, at most 6 labels
  const ticks = [];
  const d0 = new Date(t0), months = [];
  for (let d = new Date(Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth() + 1, 1)); d.getTime() < t1; d.setUTCMonth(d.getUTCMonth() + 1)) months.push(new Date(d));
  const step = Math.ceil(months.length / 4) || 1;
  months.forEach((d, i) => { if (i % step === 0) ticks.push([((d - t0) / span) * 100, `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`]); });
  const axis = [[0, fmt(ds[0])], ...ticks.filter(([p]) => p > 12 && p < 88), [100, fmt(ds[ds.length - 1])]];
  return `<div class="timeline"><p class="eyebrow">Coverage · ${ep.sources.length} sources, ${fmt(ds[0])} to ${fmt(ds[ds.length - 1])}</p>
  <div class="tl" style="height:${maxh + 6}px">${dots}</div>
  <div class="axis">${axis.map(([p, l]) => `<span style="left:${p}%">${esc(l)}</span>`).join("")}</div>
  <p class="legend"><span><i style="background:var(--k0)"></i>Black press</span><span><i style="background:var(--k1)"></i>White press</span>
  <span><i style="background:var(--other)"></i>ProQuest, cited only</span><span>Numbered dots open the source text</span></p></div>`;
}

async function renderEpisode(id, key) {
  const entry = E.find(e => e.id === id);
  if (!entry) return renderIndex();
  const request = ++routeRequest;
  cur = null; pager(entry);
  document.getElementById("main").innerHTML = '<p role="status">Loading case…</p>';
  let ep;
  try {
    /* a combined reader (reconstruction/all/) lists episodes from several exports: entry.base is the export's folder */
    const response = await fetch(`${entry.base || "../"}cases/${encodeURIComponent(id)}.json${entry.v ? `?v=${entry.v}` : V}`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const raw = await response.json();
    ep = raw.reader; ep.txKey = `${entry.base || ""}${ep.tx}`;
    ep.imgBase = entry.base ? `${entry.base}reader/` : "";     /* clipping images are img/<case>/<key>.jpg under reader/ */
    ep.txUrl = `${entry.base ? `${entry.base}reader/` : ""}text/t${String(ep.tx).padStart(2, "0")}.json${entry.v ? `?v=${entry.v}` : V}`;
    if (!ep) throw new Error("Case missing");
  } catch (error) {
    if (request !== routeRequest) return;
    document.getElementById("main").innerHTML = '<p role="alert">Could not load this case. <button type="button" id="retry">Try again</button></p>';
    document.getElementById("retry").onclick = () => renderEpisode(id, key);
    return;
  }
  if (request !== routeRequest) return;
  cur = ep; pager(ep);
  document.querySelectorAll("#eps a").forEach(a => a.getAttribute("href") === "#" + id
    ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  const secs = {};
  ep.summary.forEach(s => {
    const t = L.section[s.section] ?? s.section;
    ((secs[t] ||= {})[s.para || 1] ||= []).push(esc(s.text) + cites(ep, s.cites, s.ext));
  });
  const order = ["", "Background", "The campaign", "Decisions", "Screenings", "Outcome", "Afterward"];
  let body = "";
  for (const t of order) if (secs[t]) {
    let paras = Object.keys(secs[t]).sort((a, b) => a - b).map(p => `<p>${secs[t][p].join(" ")}</p>`);
    if (t === "") { const ti = esc(ep.title); paras[0] = paras[0].replace(ti, `<b>${ti}</b>`); body += `<div class="lead">${paras.join("")}</div>`; continue; }
    body += `<h2>${t}</h2>${paras.join("")}`;
  }
  const leadEnd = body.startsWith('<div class="lead">') ? body.indexOf("</div>") + 6 : 0;
  const facts = ep.info.length ? `<dl class="facts">${ep.info.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>` : "";
  body = body.slice(0, leadEnd) + facts + timeline(ep) + body.slice(leadEnd);
  const gen = ep.generated ? `<div class="gen"><b>Generated account.</b> This case has no written dossier; the account below was generated from the final coding (its actions, decision and outcome) and the coders' quotations. Read it with the codes and sources below.</div>` : "";
  const scope = `<h2>Codes</h2><p class="chips">${scopeChips(ep.chips)}</p>
    ${ep.bases.map(b => `<p class="small muted">${esc(b)}</p>`).join("")}`;
  const people = (ep.people || []).length ? `<h2>People named</h2><div class="tablewrap"><table class="people"><thead><tr><th>Name</th><th>Role</th><th>Side</th><th>Race</th><th>What they did</th></tr></thead><tbody>
    ${ep.people.map(p => `<tr><td>${esc(p.name)}</td><td>${esc(p.role)}${p.org ? `<br><span class="muted">${esc(p.org)}</span>` : ""}</td><td>${esc(p.side)}</td><td>${esc(p.race === "unknown" ? "not stated" : p.race)}</td><td>${esc(p.what)}</td></tr>`).join("")}</tbody></table></div>` : "";
  const leads = (ep.leads || []).length ? `<details class="all"><summary>Leads to other towns and runs (${ep.leads.length})</summary><div class="tablewrap"><table class="leads"><thead><tr><th>Town</th><th>Date</th><th>Kind</th><th>Report</th></tr></thead><tbody>
    ${ep.leads.map(l => `<tr><td>${esc([l.town, l.state].filter(Boolean).join(", "))}</td><td>${esc(l.date || "")}</td><td>${esc(l.what || "")}</td><td>${esc(l.summary)}</td></tr>`).join("")}</tbody></table></div></details>` : "";
  const disputes = (ep.conflicts || []).length ? `<h2>Disputed points</h2>${ep.conflicts.map(x => `<div class="acct"><h3><span>${esc(x.field)}</span></h3>
    <ul>${x.versions.map(v => `<li>${esc(v.value)}${cites(ep, v.cites.filter(k => ep.sources.find(s => s.k === k && s.n)), v.cites.filter(k => !ep.sources.find(s => s.k === k && s.n)))}</li>`).join("")}</ul>
    ${x.note ? `<p class="small muted">${esc(x.note)}</p>` : ""}</div>`).join("")}` : "";
  const openq = (ep.open_questions || []).length ? `<h2>Open questions</h2><ul>${ep.open_questions.map(q => `<li>${esc(q)}</li>`).join("")}</ul>` : "";
  const linked = (ep.linked || []).length ? `<h2>Related cases</h2><ul>${ep.linked.map(x => `<li>${E.some(e => e.id === x.id) ? `<a href="#${esc(x.id)}">${esc(x.title || x.id)}</a>` : esc(x.title || x.id)}
    <span class="muted">(${esc(x.relation)})</span>${x.note ? ` ${esc(x.note)}` : ""}</li>`).join("")}</ul>` : "";
  const rest = ep.sources.slice().sort((a, b) => a.date.localeCompare(b.date));
  const all = `<details class="all" open><summary>All ${ep.sources.length} sources</summary><ol class="srclist">
    ${rest.map(s => `<li><span class="n">${s.n ? `<button class="cite" data-k="${s.k}">[${s.n}]</button>` : ""}</span>
      <span class="d"><span class="sw" style="background:${pcol(s)}"></span><span class="chip">${s.press}</span> ${s.url ? `<a href="${s.url}" target="_blank" rel="noopener">${esc(s.paper)}</a>` : esc(s.paper)}, ${fmt(s.date)}${s.page ? `, p. ${esc(s.page)}` : ""}${s.rel === "passing" ? " · passing" : ""}</span>
      <span class="d muted">${esc(s.note)}</span></li>`).join("")}</ol>
    ${ep.searches ? `<p class="small muted">${ep.searches} searches in the dossier's research.</p>` : ""}</details>`;
  const clips = ep.sources.filter(s => s.n).sort((a, b) => a.n - b.n);
  document.getElementById("main").innerHTML = `<div class="ep"><article class="article">
    <p class="eyebrow">${esc([ep.city, ep.state].filter(Boolean).join(", "))} · ${esc(ep.when)}</p>
    <h1 tabindex="-1">${esc(ep.title)}</h1>${ep.parent ? `<p class="parent">Part of <b>${esc(ep.parent.title)}</b>. Related: ${ep.parent.cases.map(c => `<a href="#${c.id}">${esc(c.title)}</a>`).join(" · ")}</p>` : ""}<p class="chips">${scopeChips(ep.chips)}</p>
    <div class="text">${gen}${body}</div>${scope}${people}${disputes}${openq}${linked}${leads}<h2>Sources</h2>${all}
    <p class="small muted">Numbered citations open the source's text beside the account; grey links open a ProQuest article, cited but not reproduced (ProQuest Historical Newspapers, subscription).</p>
    </article>
    <aside class="desk" aria-label="Source texts"><div class="tabs" role="tablist">${clips.map(s =>
      `<button role="tab" data-k="${s.k}" aria-selected="false" title="${esc(`${s.paper}, ${fmt(s.date)}`)}"><span class="sw" style="background:${pcol(s)}"></span>${s.n}</button>`).join("")}</div>
    <div class="clip" id="clip" role="tabpanel"></div></aside></div>`;
  show(key && ep.sources.find(s => s.k === key && s.n) ? key : clips[0]?.k, false);
  window.scrollTo(0, 0);
  if (routed) document.querySelector(".article h1")?.focus({preventScroll: true});
}

const linkName = u => /dangerouspress\.org/.test(u) ? "Full page on Dangerous Press" : /chroniclingamerica|loc\.gov/.test(u) ? "Page on Chronicling America"
  : /archive\.org/.test(u) ? "Issue on the Internet Archive" : /proquest/.test(u) ? "ProQuest (subscription)" : /galileo/.test(u) ? "Page on Georgia Historic Newspapers" : "Source page";
function claimsFor(ep, k) {
  const out = [];
  ep.summary.forEach(s => { if ((s.cites || []).includes(k)) out.push(s.text); });
  ep.accounts.forEach(a => { if ((a.cites || []).includes(k)) out.push(`${a.label} (account)`); });
  return out;
}

/* article text lives in text/tNN.json (shard ep.tx), fetched the first time an episode's clipping is shown */
const TX = {};
function textOf(ep, k) {
  const t = TX[ep.txKey];
  return t && !(t instanceof Promise) ? ((t[ep.id] || {})[k] || "") : null;
}
function show(k, scroll = true) {
  const ep = cur; if (!ep || !k) return;
  if (!(ep.txKey in TX)) {
    TX[ep.txKey] = fetch(ep.txUrl).then(r => r.ok ? r.json() : {}).catch(() => ({}))
      .then(j => { TX[ep.txKey] = j; if (cur === ep && active) show(active, false); });
  }
  const s = ep.sources.find(x => x.k === k);
  if (!s) return;
  active = k;
  document.querySelectorAll(".tabs button").forEach(b => b.setAttribute("aria-selected", b.dataset.k === k));
  document.querySelectorAll("button.cite, .tl button").forEach(b => b.classList.toggle("on", b.dataset.k === k));
  const by = Object.fromEntries(ep.sources.map(x => [x.k, x]));
  const parts = (s.group || [k]).map(g => by[g]).filter(Boolean);
  const imgs = parts.map(p => (p.img ? `<figure><img src="${/^https?:/.test(p.img) ? p.img : (ep.imgBase || "") + p.img}" loading="lazy" alt="Clipping from the ${esc(p.paper)}, ${fmt(p.date)}${p.page ? `, page ${esc(p.page)}` : ""}"><figcaption>${esc(p.img_note || "Cut from the page scan")}</figcaption></figure>` : "")
    + (!p.n ? "" : p.img ? `<details><summary>Text as read (${esc(p.label || "OCR")})</summary><pre>${esc(textOf(ep, p.k) ?? "Loading text…")}</pre></details>`
      : `<div class="wtext"><p class="small muted">Text as read (${esc(p.label || "OCR")}); open the page for the scan.</p><pre>${esc(textOf(ep, p.k) ?? "Loading text…")}</pre></div>`)).join("");
  const acc = null;
  const cl = claimsFor(ep, k);
  document.getElementById("clip").innerHTML = `<header><span class="src"><i>${esc(s.paper)}</i>, ${fmt(s.date)}, p. ${s.page}</span>
    ${acc ? `<span class="chip"><span class="sw" style="background:${col(s.acc)}"></span>${esc(acc)}</span>` : ""}
    <span class="chip">${s.press} press</span>
    ${s.url ? `<a href="${s.url}" target="_blank" rel="noopener">${linkName(s.url)} ↗</a>` : ""}</header>
    <p class="note">${esc(s.note)}</p>${s.quotes.map(q => `<blockquote>${esc(q)}</blockquote>`).join("")}${imgs}
    ${cl.length ? `<div class="claimlist">Backs ${cl.length} statement${cl.length > 1 ? "s" : ""}:<ul>${cl.slice(0, 8).map(t => `<li>${esc(t)}</li>`).join("")}${cl.length > 8 ? `<li>and ${cl.length - 8} more</li>` : ""}</ul></div>` : ""}`;
  document.getElementById("clip").scrollTop = 0;
  if (scroll && matchMedia("(max-width:980px)").matches) document.querySelector(".desk").scrollIntoView({block: "start"});
}

/* compact header: prev / n of N / next, and a finder over titles, places and dates */
const label = ep => `${ep.title} · ${[ep.city, ep.state].filter(Boolean).join(", ")} · ${ep.when}`;
document.getElementById("eplist").innerHTML = E.map(ep => `<option value="${esc(label(ep))}"></option>`).join("");
const find = document.getElementById("find");
function jump() {
  const v = find.value.trim().toLowerCase(); if (!v) return;
  const ep = E.find(e => label(e).toLowerCase() === v) || E.find(e => label(e).toLowerCase().includes(v));
  if (ep) { location.hash = ep.id; find.value = ""; find.blur(); }
}
find.addEventListener("change", jump);
find.addEventListener("keydown", e => { if (e.key === "Enter" && !e.isComposing && e.keyCode !== 229) jump(); });
function pager(ep) {
  const el = document.getElementById("pager");
  if (!ep) { el.innerHTML = `${E.length} cases`; return; }
  const i = E.findIndex(e => e.id === ep.id), a = E[i - 1], b = E[i + 1];
  el.innerHTML = `<a href="#overview">All cases</a>${a ? `<a href="#${a.id}" title="${esc(a.title)}">&larr; Previous</a>` : ""}`
    + `<span>${i + 1} of ${E.length}</span>${b ? `<a href="#${b.id}" title="${esc(b.title)}">Next &rarr;</a>` : ""}`;
}
document.addEventListener("click", e => {
  const g = e.target.closest("button[data-go]");
  if (g) { document.getElementById(g.dataset.go)?.scrollIntoView({behavior: "smooth"}); return; }
  const b = e.target.closest("button[data-k]");
  if (!b || !cur) return;
  const s = cur.sources.find(x => x.k === b.dataset.k);
  if (s && s.n) show(s.k);
  else if (s && !s.url) return;
  else if (s) window.open?.(s.url, "_blank", "noopener");
});
const tip = document.getElementById("tip");
document.addEventListener("pointerover", e => {
  const b = e.target.closest("[data-tip]");
  if (!b) return void (tip.hidden = true);
  tip.textContent = b.dataset.tip; tip.hidden = false;
  const r = b.getBoundingClientRect();
  tip.style.left = Math.min(r.left, innerWidth - 300) + "px"; tip.style.top = (r.top - 40) + "px";
});
document.addEventListener("focusin", e => { const b = e.target.closest("[data-tip]"); if (!b) tip.hidden = true; });
function route() {
  const h = location.hash.slice(1);
  const m = h.match(/^([a-z0-9-]+?)(?:-([A-Z]+\d+))?$/);
  if (m && !E.some(e => e.id === m[1])) { const e2 = E.find(e => e.id === h); if (e2) return renderEpisode(h); }
  m ? renderEpisode(m[1], m[2]) : renderIndex();
}
let routed = false, routeRequest = 0;
addEventListener("hashchange", () => {
  routed = true;
  if (document.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches) document.startViewTransition(route);
  else route();
});
route();

} catch (error) {
console.error(error);
const notice = document.createElement("p");
notice.setAttribute("role", "alert");
notice.textContent = `The page data could not be loaded (${error.message}). Please reload; if it persists, serve this site over HTTP.`;
document.body.prepend(notice);
}
})();
