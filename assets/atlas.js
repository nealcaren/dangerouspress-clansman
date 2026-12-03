(async () => {
try {
/* The Clansman atlas: one collection (view.json lists it and where its files are, root). Each case is a booked run of
   the play, placed at its 1910 county and coloured by who fought it; every booking of the play (runs.csv) is a small
   grey dot underneath, and a booking that was contested is larger and darker and opens its case. The timeline runs
   month by month across view.month_span. Adapted from the Atlas of Anti-Black Violence (dangerouspress-rvweb). */
const get = url => fetch(url).then(r => { if (!r.ok) throw new Error(`HTTP ${r.status} for ${url}`); return r.json(); });
/* view.json is always revalidated; the collection's files carry its export id, so a browser never pairs new code with
   an older export it has cached */
const V = await fetch("view.json", {cache: "no-cache"}).then(r => { if (!r.ok) throw new Error(`HTTP ${r.status} for view.json`); return r.json(); });
const YEARS = V.years.slice(), BY = Object.fromEntries(YEARS.map(y => [y.year, y]));
const ROOT = V.root;
const NS = "http://www.w3.org/2000/svg";
/* who fought the play: the map's colour categories (reader-only "not a run" cases are not mapped) */
const CATS = [
 {k:"black_campaign", label:"Black campaign", short:"Black campaign", v:"--c1"},
 {k:"joint", label:"Black and white residents together", short:"Black and white campaign", v:"--c2"},
 {k:"white_campaign", label:"White residents or white press alone", short:"White opposition only", v:"--c3"},
 {k:"unclear_campaign", label:"Campaign, sponsors unclear", short:"Sponsors unclear", v:"--c4"},
 {k:"officials_alone", label:"Officials acted alone", short:"Officials alone", v:"--c5"},
 {k:"no_campaign", label:"No campaign reported", short:"No campaign", v:"--c6"}].map(c => ({...c, test: e => e.type === c.k}));
/* a second legend row filters on what happened to the run: kept off, stopped, cut or delayed (filled) or shown (ring) */
const OUT = [
 {k:"off", label:"Kept off, stopped, cut or delayed", cls:"solid", test:e=>!!e.off},
 {k:"on", label:"Shown, or outcome unknown", cls:"ring", test:e=>!e.off}];
const SEC = {lead:"", background:"Background", campaign:"The campaign", decisions:"Decisions", screenings:"Screenings",
 outcome:"Outcome", afterward:"Afterward"};
const MON = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const el = (n, a = {}, p) => { const x = document.createElementNS(NS, n); for (const k in a) x.setAttribute(k, a[k]); if (p) p.appendChild(x); return x; };
const states = {AL:"Alabama",AZ:"Arizona",AR:"Arkansas",CA:"California",CO:"Colorado",CT:"Connecticut",DE:"Delaware",DC:"District of Columbia",FL:"Florida",GA:"Georgia",ID:"Idaho",IL:"Illinois",IN:"Indiana",IA:"Iowa",KS:"Kansas",KY:"Kentucky",LA:"Louisiana",ME:"Maine",MD:"Maryland",MA:"Massachusetts",MI:"Michigan",MN:"Minnesota",MS:"Mississippi",MO:"Missouri",MT:"Montana",NE:"Nebraska",NV:"Nevada",NH:"New Hampshire",NJ:"New Jersey",NM:"New Mexico",NY:"New York",NC:"North Carolina",ND:"North Dakota",OH:"Ohio",OK:"Oklahoma",OR:"Oregon",PA:"Pennsylvania",RI:"Rhode Island",SC:"South Carolina",SD:"South Dakota",TN:"Tennessee",TX:"Texas",UT:"Utah",VT:"Vermont",VA:"Virginia",WA:"Washington",WV:"West Virginia",WI:"Wisconsin",WY:"Wyoming",IT:"Indian Territory"};
const fmtD = s => { const [y, m, d] = (s || "").split("-").map(Number); return !y ? "" : !m ? String(y) : !d ? `${MON[m - 1]} ${y}` : `${MON[m - 1]} ${d}, ${y}`; };

/* episodes, with dates kept at the precision the record gives: "~" or prec "approx" reads "about" */
const loaded = {};
function prep(y, ep) {
  const raw = ep.date || "", approx = raw.startsWith("~") || ep.prec === "approx";
  let [yr, m, d] = raw.replace("~", "").split("-").map(Number);
  if (!m) m = d = undefined;
  const prec = !m ? "year" : ep.prec === "week" && d ? "week" : d && ep.prec !== "month" ? "day" : "month";
  let t0, t1, t;
  if (prec === "day") { t = Date.UTC(yr, m - 1, d); t0 = t1 = t; }
  else if (prec === "week") { t = Date.UTC(yr, m - 1, d); t0 = t - 3 * 864e5; t1 = t + 3 * 864e5; }
  else if (prec === "month") { t0 = Date.UTC(yr, m - 1, 1); t1 = Date.UTC(yr, m, 0); t = (t0 + t1) / 2; }
  else { t0 = Date.UTC(yr, 0, 1); t1 = Date.UTC(yr, 11, 31); t = t1 + 864e5; }
  const base = prec === "day" ? `${MON[m - 1]} ${d}, ${yr}` : prec === "week" ? `week of ${MON[m - 1]} ${d}, ${yr}`
    : prec === "month" ? `${MON[m - 1]} ${yr}` : `${yr}, month unknown`;
  return {...ep, coll: y, key: `${y}:${ep.dir}`, t, t0, t1, prec, yr, m, d, cat: CATS.find(c => c.test(ep)) || CATS[CATS.length - 1],
    when: (approx && prec !== "year" ? "about " : "") + base, place: [ep.city, ep.state].filter(Boolean).join(", ") || states[ep.state] || ep.state};
}
function load(y) {
  return loaded[y] ||= get(`${ROOT}${y}/atlas/data.json?v=${BY[y].export_id}`).then(g => ({...g,
    E: g.episodes.map(ep => prep(y, ep)),
    B: (g.bookings || []).map((b, i) => { const [yr, m] = (b.date || "").split("-").map(Number);
      return {...b, i, yr, m, key: `b${i}`, place: (b.towns.length ? b.towns.join(", ") + ", " : "") + b.state}; })}));
}
const first = await load(YEARS[YEARS.length - 1].year);
const G = await get(`${V.basemaps}basemap-${first.basemap}.json`);
const STAGE = (first.labels || {}).stage || {}, TYPEL = (first.labels || {}).type || {};

/* controls: search, state, outcome, month */
const controls = document.createElement("div");
controls.className = "filters";
controls.innerHTML = `<label class="grow">Search cases<input id="case-search" type="search" placeholder="Town, person, or keyword" autocomplete="off"></label>
<label>State<select id="state-filter"></select></label>
<label>Outcome<select id="stage-filter"></select></label>
<label id="month-wrap">Month<select id="month-filter"></select></label>
<button id="clear-filters" type="button">Clear filters</button><span id="filter-count" role="status" aria-live="polite"></span>`;
document.getElementById("legend").before(controls);
const search = controls.querySelector("#case-search"), stateFilter = controls.querySelector("#state-filter"),
  stageFilter = controls.querySelector("#stage-filter"), monthFilter = controls.querySelector("#month-filter");
const on = new Set(CATS.map(c => c.k)), onO = new Set(OUT.map(d => d.k));
let showBookings = true;
let E = [], B = [], sel = null, cur = null;
const inMonth = (yr, m) => !monthFilter.value || (monthFilter.value.includes("-") ? `${yr}-${m}` === monthFilter.value : m === Number(monthFilter.value));
function matches(e) {
  const q = search.value.trim().toLocaleLowerCase();
  return on.has(e.cat.k) && OUT.some(d => onO.has(d.k) && d.test(e)) && (!stateFilter.value || e.state === stateFilter.value)
    && (!stageFilter.value || e.stage === stageFilter.value) && inMonth(e.yr, e.m) &&
    (!q || [e.title,e.city,e.state,states[e.state],e.county,e.summary,e.decision].filter(Boolean).join(" ").toLocaleLowerCase().includes(q));
}
const bMatches = b => showBookings && (!stateFilter.value || b.state === stateFilter.value) && inMonth(b.yr, b.m);
[search,stateFilter,stageFilter,monthFilter].forEach(x => x.addEventListener(x === search ? "input" : "change", applyFilter));
const listHash = () => location.pathname + location.search;
function resetFilters() {
  search.value = stateFilter.value = stageFilter.value = monthFilter.value = "";
  CATS.forEach(c => on.add(c.k)); OUT.forEach(d => onO.add(d.k)); showBookings = true;
  leg.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", "true"));
}
controls.querySelector("#clear-filters").onclick = () => { resetFilters(); applyFilter(); };

/* legend: who fought the play; what happened to the run; the bookings layer */
const leg = document.getElementById("legend");
CATS.forEach(c => {
  const b = document.createElement("button");
  b.type = "button"; b.setAttribute("aria-pressed", "true"); c.btn = b;
  b.onclick = () => { on.has(c.k) ? on.delete(c.k) : on.add(c.k); b.setAttribute("aria-pressed", on.has(c.k)); applyFilter(); };
  leg.appendChild(b);
});
leg.insertAdjacentHTML("beforeend", `<span class="brk"></span>`);
OUT.forEach(d => {
  const b = document.createElement("button");
  b.type = "button"; b.setAttribute("aria-pressed", "true"); d.btn = b;
  b.onclick = () => { onO.has(d.k) ? onO.delete(d.k) : onO.add(d.k); b.setAttribute("aria-pressed", onO.has(d.k)); applyFilter(); };
  leg.appendChild(b);
});
const bkBtn = document.createElement("button");
bkBtn.type = "button"; bkBtn.setAttribute("aria-pressed", "true");
bkBtn.onclick = () => { showBookings = !showBookings; bkBtn.setAttribute("aria-pressed", showBookings); applyFilter(); };
leg.appendChild(bkBtn);

/* marks share one drawing rule: filled when the run was kept off, stopped, cut or delayed; a ring when it was shown */
function mark(g, e, x, y, r, sw = 2.5) {
  const col = `var(${e.cat.v})`;
  if (e.off) r += sw / 2; /* a ring's stroke sits half outside its radius: match the filled dot's visible size */
  return el("circle", {cx: x, cy: y, r, "data-r": r, fill: e.off ? col : "var(--sheet)", stroke: e.off ? "none" : col,
    "stroke-width": e.off ? 0 : sw}, g);
}
let hooks = new Map(); // episode key -> [g elements]
function wire(g, e) {
  g.classList.add("mk"); g.setAttribute("tabindex", "0"); g.setAttribute("role", "button");
  g.setAttribute("aria-label", `${e.title}, ${e.when}, ${e.place}`);
  g.addEventListener("pointerenter", () => { clearTimeout(tipT); hover(e); anchorTip(g); });
  g.addEventListener("pointerleave", () => hideSoon());
  g.addEventListener("focus", () => { clearTimeout(tipT); hover(e); anchorTip(g); });
  g.addEventListener("blur", () => hover(null));
  g.addEventListener("click", () => openEp(e));
  g.addEventListener("keydown", ev => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); openEp(e); } });
  (hooks.get(e.key) || hooks.set(e.key, []).get(e.key)).push(g);
}

/* map: base layers drawn once; then the bookings and the cases */
const W = G.w, H = G.h;
const ms = el("svg", {viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Map of the United States with 1910 county lines, every booking of The Clansman and the cases"});
const mapEl = document.getElementById("map");
mapEl.appendChild(ms);
const NSS = {"vector-effect": "non-scaling-stroke"}; /* lines keep their width when zoomed */
el("path", {d: G.nation, fill: "var(--land)", stroke: "none"}, ms);
el("path", {d: Object.values(G.counties).join(""), fill: "none", stroke: "var(--county)", "stroke-width": .4, ...NSS}, ms);
el("path", {d: G.states, fill: "none", stroke: "var(--state)", "stroke-width": .8, "stroke-linejoin": "round", ...NSS}, ms);
const hov = el("path", {d: "", fill: "var(--hl)", stroke: "var(--ink)", "stroke-width": 1.2, ...NSS}, ms);
const bg = el("g", {class: "bookings"}, ms);
const mg = el("g", {}, ms);

/* pan and zoom: move the viewBox; sizeMarks keeps the marks the same size on screen */
const vb = {x: 0, y: 0, w: W, h: H}, ZMAX = 16;
const zc = document.createElement("div"); zc.className = "zoom";
zc.innerHTML = `<button type="button" aria-label="Zoom in">+</button><button type="button" aria-label="Zoom out">&minus;</button>`
  + `<button type="button" aria-label="Show the whole map" title="Whole map">&#x2922;</button>`;
mapEl.appendChild(zc);
const [zin, zout, zall] = zc.querySelectorAll("button");
function clampV(v) {
  const w = Math.min(W, Math.max(W / ZMAX, v.w)), h = w * H / W;
  return {x: Math.min(W - w, Math.max(0, v.x)), y: Math.min(H - h, Math.max(0, v.y)), w, h};
}
let lastW = W;
function setVB() {
  Object.assign(vb, clampV(vb));
  ms.setAttribute("viewBox", `${vb.x} ${vb.y} ${vb.w} ${vb.h}`);
  const z = tgt.w < W - .01; mapEl.classList.toggle("zoomed", vb.w < W - .01);
  zout.disabled = zall.disabled = !z; zin.disabled = tgt.w <= W / ZMAX + .01;
  if (Math.abs(vb.w - lastW) > 1e-6) { lastW = vb.w; sizeMarks(); }
}
/* zooms glide: each frame moves the view part way to the target (width in log space, x/y in step so the point under
   the cursor stays put); drags and pinches set both and draw on the next frame */
let tgt = {...vb}, raf = 0;
const still = matchMedia("(prefers-reduced-motion:reduce)");
function frame() {
  raf = 0;
  const a = still.matches ? 1 : .2, dw = tgt.w - vb.w;
  const w = Math.abs(dw) < 1e-3 ? tgt.w : Math.exp(Math.log(vb.w) + (Math.log(tgt.w) - Math.log(vb.w)) * a);
  const lam = Math.abs(dw) < 1e-3 ? a : (w - vb.w) / dw;
  vb.x += (tgt.x - vb.x) * lam; vb.y += (tgt.y - vb.y) * lam; vb.w = w;
  if (Math.abs(tgt.w - vb.w) < .01 && Math.abs(tgt.x - vb.x) < .05 && Math.abs(tgt.y - vb.y) < .05) Object.assign(vb, tgt);
  setVB();
  if (vb.w !== tgt.w || vb.x !== tgt.x || vb.y !== tgt.y) raf = requestAnimationFrame(frame);
}
const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };
function jump(v) { tgt = clampV(v); Object.assign(vb, tgt); kick(); }
function toUser(cx, cy, b = vb) { const r = ms.getBoundingClientRect(); return [b.x + (cx - r.left) / r.width * b.w, b.y + (cy - r.top) / r.height * b.h]; }
function zoomAt(f, cx, cy) { /* f > 1 zooms in, around the screen point (cx, cy); repeated calls build on the target */
  const r = ms.getBoundingClientRect(), fx = cx == null ? .5 : (cx - r.left) / r.width, fy = cy == null ? .5 : (cy - r.top) / r.height;
  const ux = tgt.x + fx * tgt.w, uy = tgt.y + fy * tgt.h, w = Math.min(W, Math.max(W / ZMAX, tgt.w / f));
  tgt = clampV({x: ux - fx * w, y: uy - fy * (w * H / W), w}); kick();
}
zin.onclick = () => zoomAt(2);
zout.onclick = () => zoomAt(.5);
zall.onclick = () => { tgt = {x: 0, y: 0, w: W, h: H}; kick(); };
ms.addEventListener("wheel", ev => {
  if (!ev.ctrlKey && !ev.metaKey) return; /* plain scrolling still scrolls the page; trackpad pinches arrive with ctrlKey */
  ev.preventDefault(); hover(null);
  zoomAt(Math.min(2, Math.max(.5, Math.exp(-ev.deltaY * (ev.deltaMode ? .05 : .006)))), ev.clientX, ev.clientY);
}, {passive: false});
ms.addEventListener("dblclick", ev => { ev.preventDefault(); zoomAt(ev.shiftKey ? .5 : 2, ev.clientX, ev.clientY); });
const ptrs = new Map();
let pan = null, pinch = null, moved = false;
const mid = () => { const p = [...ptrs.values()]; return [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2, Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1])]; };
function startGesture() {
  pan = pinch = null;
  if (ptrs.size === 1) { const [x, y] = [...ptrs.values()][0]; pan = {x, y, vb: {...vb}}; }
  if (ptrs.size === 2) { const [mx, my, d] = mid(); pinch = {d: Math.max(d, 1), vb: {...vb}, u: toUser(mx, my)}; }
}
ms.addEventListener("pointerdown", ev => {
  if (ev.pointerType === "mouse" && ev.button !== 0) return;
  ptrs.set(ev.pointerId, [ev.clientX, ev.clientY]); if (ptrs.size === 1) moved = false; tgt = {...vb}; startGesture();
});
ms.addEventListener("pointermove", ev => {
  if (!ptrs.has(ev.pointerId)) return;
  ptrs.set(ev.pointerId, [ev.clientX, ev.clientY]);
  const r = ms.getBoundingClientRect();
  if (pinch && ptrs.size === 2) {
    const [mx, my, d] = mid(); moved = true; hover(null);
    const w = Math.min(W, Math.max(W / ZMAX, pinch.vb.w * pinch.d / Math.max(d, 1))), h = w * H / W;
    jump({x: pinch.u[0] - (mx - r.left) / r.width * w, y: pinch.u[1] - (my - r.top) / r.height * h, w});
  } else if (pan && ptrs.size === 1) {
    const dx = ev.clientX - pan.x, dy = ev.clientY - pan.y;
    if (!moved && Math.hypot(dx, dy) < 5) return;
    if (!moved) { moved = true; hover(null); ms.classList.add("drag"); ms.setPointerCapture(ev.pointerId); }
    jump({x: pan.vb.x - dx / r.width * pan.vb.w, y: pan.vb.y - dy / r.height * pan.vb.h, w: pan.vb.w});
  }
});
function endPtr(ev) { if (!ptrs.delete(ev.pointerId)) return; ms.classList.remove("drag"); startGesture(); }
ms.addEventListener("pointerup", endPtr); ms.addEventListener("pointercancel", endPtr);
ms.addEventListener("click", ev => { if (moved) { ev.stopPropagation(); ev.preventDefault(); moved = false; } }, true);

/* keep map marks a readable, tappable size when the map is drawn small (phones) or zoomed */
function sizeMarks() {
  const k = Math.max(1, Math.min(2.6, W / Math.max(1, ms.clientWidth) * 0.55)) * vb.w / W;
  E.forEach(e => { const h = e.mapHit, c = e.mapMark; if (!c) return; const rr = 5.5 * k + (e.off ? 1.25 * Math.min(k, 1.6) : 0);
    h.setAttribute("r", 11 * k); c.setAttribute("r", rr); c.dataset.r = rr;
    if (!e.off) c.setAttribute("stroke-width", 2.5 * Math.min(k, 1.6)); });
  B.forEach(b => { const c = b.mapMark; if (!c) return; const rr = (b.contested ? 2.7 : 1.6) * Math.max(k, .35);
    c.setAttribute("r", rr); c.dataset.r = rr; if (b.mapHit) b.mapHit.setAttribute("r", Math.max(rr, 5 * k)); });
}
addEventListener("resize", sizeMarks);

/* bookings: small grey dots, larger and darker when the run was contested; those with a case open it */
function drawBookings() {
  bg.textContent = "";
  B.forEach(b => {
    const g = el("g", {}, bg);
    if (b.case) { b.mapHit = el("circle", {cx: b.x, cy: b.y, r: 5, fill: "transparent"}, g); }
    b.mapMark = el("circle", {cx: b.x, cy: b.y, r: b.contested ? 2.7 : 1.6, "data-r": b.contested ? 2.7 : 1.6,
      fill: b.contested ? "var(--bk2)" : "var(--bk)", stroke: b.contested ? "var(--sheet)" : "none", "stroke-width": b.contested ? .6 : 0}, g);
    b.mapG = g;
    g.classList.add("bk");
    if (b.case) g.classList.add("link");
    g.addEventListener("pointerenter", () => { clearTimeout(tipT); hoverB(b); anchorTip(g); });
    g.addEventListener("pointerleave", () => hideSoon());
    if (b.case) {
      g.setAttribute("tabindex", "0"); g.setAttribute("role", "button");
      g.setAttribute("aria-label", `Booking, ${b.place}, ${b.season} season: open its case`);
      const go = () => { const e = E.find(x => x.dir === b.case); if (e) openEp(e); };
      g.addEventListener("click", go);
      g.addEventListener("keydown", ev => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); go(); } });
    }
  });
}

/* timeline: a column per month across view.month_span (earlier or later dates fold into the end columns). Each case is
   one dot, stacked by type, then date; grey bars behind give every booking that month. */
const tlEl = document.getElementById("tl"), tlCap = document.getElementById("tlcap");
function drawTimeline() {
  tlEl.textContent = "";
  const TW = 960, L = 8, R = 8, AW = TW - L - R;
  const [[Y0, M0], [Y1, M1]] = V.month_span || [[1905, 9], [1914, 5]], NM = (Y1 - Y0) * 12 + M1 - M0 + 1;
  const ix = (yr, m) => Math.min(NM - 1, Math.max(0, (yr - Y0) * 12 + m - M0));
  const cols = Array.from({length: NM}, (_, i) => { const m = (M0 - 1 + i) % 12, yr = Y0 + Math.floor((M0 - 1 + i) / 12);
    return {label: `${MON[m]} ${yr}`, m: m + 1, yr, year: m === 0 || i === 0 ? yr : null}; });
  const byC = cols.map(() => []), nb = cols.map(() => 0);
  E.forEach(e => byC[e.prec === "year" ? NM - 1 : ix(e.yr, e.m)].push(e));
  B.forEach(b => { if (b.yr && b.m) nb[ix(b.yr, b.m)]++; });
  const CW = AW / NM, DS = Math.min(13, CW), xs = cols.map((_, c) => L + c * CW);
  const catIx = c => CATS.indexOf(c);
  byC.forEach(list => list.sort((a, b) => catIx(a.cat) - catIx(b.cat) || a.t - b.t));
  const rows = Math.max(6, ...byC.map(l => l.length)), PADT = 14, TH = PADT + rows * DS + 30, base = PADT + rows * DS + 2;
  const ts = el("svg", {viewBox: `0 0 ${TW} ${TH}`, role: "img", "aria-label": "Cases and bookings by month"});
  tlEl.appendChild(ts);
  const label = (x, y, t, size, fill = "var(--muted)", anchor = "middle") => {
    const tx = el("text", {x, y, "text-anchor": anchor, fill, "font-size": size}, ts); tx.textContent = t; };
  /* bookings per month, scaled to the plot height */
  const bmax = Math.max(1, ...nb), bh = (rows * DS - 4) / bmax;
  nb.forEach((n, c) => { if (!n) return;
    const r = el("rect", {x: xs[c] + .6, y: base - n * bh, width: Math.max(.5, CW - 1.2), height: n * bh, fill: "var(--bkbar)"}, ts);
    const t = el("title", {}, r); t.textContent = `${cols[c].label}: ${n} booking${n > 1 ? "s" : ""}`; });
  cols.forEach((col, c) => { if (!col.year) return;
    el("line", {x1: xs[c], x2: xs[c], y1: PADT - 10, y2: base + 20, stroke: "var(--rule)", "stroke-width": 1}, ts);
    label(xs[c] + 3, base + 16, col.year, 12, "var(--ink)", "start"); });
  el("line", {x1: L, x2: TW - R, y1: base, y2: base, stroke: "var(--state)", "stroke-width": 1}, ts);
  const r0 = DS * .34, sw = Math.max(1.2, DS * .18);
  byC.forEach((list, c) => {
    const x = xs[c] + CW / 2;
    list.forEach((e, i) => {
      const y = base - DS / 2 - 1 - i * DS, g = el("g", {}, ts);
      el("rect", {x: x - DS / 2, y: y - DS / 2, width: DS, height: DS, fill: "transparent"}, g);
      mark(g, e, x, y, r0, sw); wire(g, e); e.tlG = g;
    });
  });
  tlCap.innerHTML = `Each dot is a case, in the month of its decision (else its first protest, else its run), grouped by type. `
    + `Grey bars behind: every booking of the play that month (the tallest, ${bmax}).`;
}

/* show the collection: marks, filters, header, timeline */
const titleEl = document.getElementById("title"), dekEl = document.getElementById("dek");
async function showYear(y) {
  if (sel === y) return;
  const data = await load(y);
  sel = y; cur = null; hover(null);
  E = data.E.slice().sort((a, b) => a.t - b.t); B = data.B;
  hooks = new Map(); mg.textContent = "";
  drawBookings();
  [...E].sort((a, b) => (b.off ? 1 : 0) - (a.off ? 1 : 0)).forEach(e => {
    const g = el("g", {}, mg); el("circle", {cx: e.x, cy: e.y, r: 11, fill: "transparent"}, g);
    e.mapHit = g.firstChild; e.mapMark = mark(g, e, e.x, e.y, 5.5); wire(g, e); e.mapG = g; e.tlG = null;
  });
  const st = [...new Set(E.map(e => e.state).concat(B.map(b => b.state)).filter(Boolean))].sort((a, b) => (states[a] || a).localeCompare(states[b] || b));
  stateFilter.innerHTML = `<option value="">All states</option>` + st.map(s => `<option value="${esc(s)}">${esc(states[s] || s)}</option>`).join("");
  const stages = Object.keys(STAGE).filter(k => E.some(e => e.stage === k));
  stageFilter.innerHTML = `<option value="">All outcomes</option>` + stages.map(k => `<option value="${esc(k)}">${esc(STAGE[k])} (${E.filter(e => e.stage === k).length})</option>`).join("");
  const [[Y0, A0], [Y1, A1]] = V.month_span || [[1905, 9], [1914, 5]], opts = [];
  for (let i = 0; i <= (Y1 - Y0) * 12 + A1 - A0; i++) { const m = (A0 - 1 + i) % 12 + 1, yr = Y0 + Math.floor((A0 - 1 + i) / 12);
    opts.push(`<option value="${yr}-${m}">${MON[m - 1]} ${yr}</option>`); }
  monthFilter.innerHTML = `<option value="">All months</option>` + opts.join("");
  resetFilters();
  CATS.forEach(c => { c.btn.innerHTML = `<span class="dot" style="background:var(${c.v})"></span>${esc(c.label)} <span class="muted">${E.filter(e => e.cat === c).length}</span>`; });
  OUT.forEach(d => { d.btn.innerHTML = `<span class="${d.cls}"></span>${esc(d.label)} <span class="muted">${E.filter(d.test).length}</span>`; });
  bkBtn.innerHTML = `<span class="bkdot"></span><span class="bkdot big"></span>Every booking, small; contested, larger <span class="muted">${B.length} · ${B.filter(b => b.contested).length}</span>`;
  titleEl.textContent = V.title || BY[y].label;
  document.title = titleEl.textContent;
  dekEl.innerHTML = BY[y].atlas_dek || "";
  const nEl = document.getElementById("n"); if (nEl) nEl.textContent = E.length;
  const nCounty = E.filter(e => e.loc === "county").length, nState = E.filter(e => e.loc === "state").length;
  document.getElementById("mapcap").innerHTML = `County lines as of 1910 (Atlas of Historical County Boundaries). The county under a selected case is outlined. `
    + `${nCounty} cases sit at the centre of their 1910 county, ${nState} state-level cases at the state, and ${E.length - nCounty - nState} at their town; cases and bookings in one county are spread a little so each can be selected. `
    + `Bookings are the play's runs by county and season (${B.length}, from the trade papers and local press); a contested booking opens its case. `
    + `Drag to pan; zoom with the buttons, a double-click, a pinch, or Ctrl/⌘ and the scroll wheel.`;
  drawTimeline(); sizeMarks();
}

/* tooltip + linked highlight */
const tip = document.getElementById("tip");
/* the tip stays put beside its mark and stays open while the pointer is on it, so it can be clicked */
let tipE = null, tipT = 0, highlighted = null;
function hideSoon() { clearTimeout(tipT); tipT = setTimeout(() => hover(null), 350); }
tip.addEventListener("pointerenter", () => clearTimeout(tipT));
tip.addEventListener("pointerleave", () => hideSoon());
tip.addEventListener("click", () => { if (tipE) { const e = tipE.dir ? tipE : E.find(x => x.dir === tipE.case); hover(null); if (e) openEp(e); } });
function anchorTip(g) { const r = g.getBoundingClientRect(); placeTip(r.right - 4, r.top + r.height / 2 - 12, r); }
function hover(e) {
  tipE = e;
  if (highlighted) (hooks.get(highlighted.key) || []).forEach(g => { const c = g.querySelector("circle[data-r]"); c.setAttribute("r", c.dataset.r); });
  if (e) (hooks.get(e.key) || []).forEach(g => { const c = g.querySelector("circle[data-r]"); c.setAttribute("r", +c.dataset.r * 1.5); });
  highlighted = e;
  const selected = e || cur;
  hov.setAttribute("d", selected && G.counties[selected.ahcb] ? G.counties[selected.ahcb] : "");
  if (e && e.mapG) mg.appendChild(e.mapG);
  if (!e) { tip.hidden = true; return; }
  tip.innerHTML = `<b>${esc(e.title)}</b><div class="m">${esc(e.when)} · ${esc(e.place)}${e.county ? ` · ${esc(e.county)} Co.` : ""}</div>`
    + `<div class="m">${esc(e.cat.short)} · ${esc(STAGE[e.stage] || e.stage)}</div>${esc(e.summary)}`;
  tip.hidden = false;
}
function hoverB(b) {
  hover(null); tipE = b;
  hov.setAttribute("d", G.counties[b.ahcb] || "");
  const c = b.case && E.find(x => x.dir === b.case);
  tip.innerHTML = `<b>Booking: ${esc(b.place)}</b><div class="m">${esc(b.season)} season · first dated ${esc(fmtD(b.date))}${b.county ? ` · ${esc(b.county)} Co.` : ""}</div>`
    + (b.contested ? `Contested${b.black_led ? " (Black-led)" : ""}${b.got ? "; a ban or concession won" : ""}${b.stopped ? "; the run was stopped" : ""}. ` : b.stopped ? "Not staged as booked. " : "No fight reported. ")
    + (b.basis === "presumed" ? "Shown is presumed: scheduled, with no report of a fight or a cancellation. " : "")
    + (c ? `<div class="h">Open the case: ${esc(c.title)}</div>` : "");
  tip.hidden = false;
}
function placeTip(x, y, r) {
  const w = tip.offsetWidth, h = tip.offsetHeight;
  let l = x + 4, t = y;
  if (l + w > innerWidth - 8) l = (r ? r.left + 4 : x) - w - 4;
  if (t + h > innerHeight - 8) t = innerHeight - h - 8;
  tip.style.left = Math.max(8, l) + "px"; tip.style.top = Math.max(8, t) + "px";
}

/* side panel */
const side = document.getElementById("sidein");
const marks = e => [e.mapG, e.tlG].filter(Boolean);
const caseHash = e => `#case=${encodeURIComponent(e.dir)}`;
function showList(updateUrl = true) {
  if (cur) marks(cur).forEach(g => g.classList.remove("selected"));
  cur = null; hov.setAttribute("d", "");
  if (updateUrl) history.pushState(null, "", listHash());
  side.innerHTML = `<p class="eyebrow">Cases by date</p><h2>${E.length} runs of the play, ${esc(BY[sel].label)}</h2>
   <p class="cap">Select one to read its account.</p><ul class="list" id="list"></ul>`;
  const ul = side.querySelector("#list");
  E.forEach(e => {
    const li = document.createElement("li"); li.dataset.cat = e.cat.k; e.listItem = li;
    const sw = e.off ? `<span class="dot" style="background:var(${e.cat.v})"></span>` : `<span class="ring2" style="border-color:var(${e.cat.v})"></span>`;
    const dl = (e.prec === "day" || e.prec === "week" ? MON[e.m - 1].slice(0, 3) + " " + e.d : e.prec === "month" ? MON[e.m - 1].slice(0, 3) : "?") + ` ${e.yr}`;
    li.innerHTML = `<button type="button">${sw}<span class="d">${dl}</span><span>${esc(e.title)}<br><span class="d">${esc(e.place)} · ${esc(STAGE[e.stage] || "")}</span></span></button>`;
    const b = li.firstChild;
    b.onclick = () => openEp(e); b.onmouseenter = () => { clearTimeout(tipT); hover(e); const g = (hooks.get(e.key) || [])[0]; if (g) anchorTip(g); }; b.onmouseleave = () => hideSoon();
    b.onfocus = () => hov.setAttribute("d", G.counties[e.ahcb] || ""); b.onblur = () => hov.setAttribute("d", "");
    ul.appendChild(li);
  });
  const empty = document.createElement("p"); empty.id = "no-results"; empty.className = "cap"; empty.textContent = "No cases match these filters."; side.appendChild(empty);
  applyFilter();
}
async function openEp(e, updateUrl = true) {
  if (cur) marks(cur).forEach(g => g.classList.remove("selected"));
  cur = e; hover(null);
  marks(e).forEach(g => g.classList.add("selected"));
  if (updateUrl && location.hash !== caseHash(e)) history.pushState(null, "", caseHash(e));
  side.innerHTML = `<button class="back" type="button" id="back">← All cases</button><p>Loading account…</p>`;
  side.querySelector("#back").onclick = () => showList();
  if (matchMedia("(max-width:1040px)").matches) document.getElementById("side").scrollIntoView({block: "start"});
  try {
    const response = await fetch(`${ROOT}${e.coll}/cases/${encodeURIComponent(e.dir)}.json?v=${BY[e.coll].export_id}`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const detail = await response.json();
    if (cur !== e) return;
    e.text = detail.atlas?.text || [];
  } catch (error) {
    if (cur !== e) return;
    side.innerHTML = `<button class="back" type="button" id="back">← All cases</button><p role="alert">Could not load this account. Please try again.</p><button type="button" id="retry">Retry</button>`;
    side.querySelector("#back").onclick = () => showList();
    side.querySelector("#retry").onclick = () => openEp(e);
    return;
  }
  const where = e.loc === "state" ? "state-level case, shown at the state" : e.county ? `${e.county} County, ${e.county_state || e.state}` + (e.fips && e.fips[0] ? ` (FIPS ${e.fips[0].fips})` : "") : "not assigned";
  const facts = [["Date", e.when], ["Place", e.place], ["1910 county", where], ["Campaign", TYPEL[e.type] || e.type],
    ["Outcome", STAGE[e.stage] || e.stage]].concat(e.decision ? [["Decision", e.decision]] : [])
    .concat([["Sources", `${e.n_sources}: Black press ${e.n_black}, white press ${e.n_white}`]]);
  const text = (e.text || []).map(s => (SEC[s.section] === "" ? "" : `<h3>${esc(SEC[s.section] || s.section.replace(/_/g, " "))}</h3>`)
    + s.paras.map(p => `<p>${esc(p)}</p>`).join("")).join("");
  side.innerHTML = `<button class="back" type="button" id="back">← All cases</button>
   <p class="eyebrow">${esc(e.cat.short)} · ${esc(STAGE[e.stage] || e.stage)}</p><h2>${esc(e.title)}</h2>
   <dl class="facts">${facts.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join("")}</dl>
   ${e.doubt ? `<div class="doubt"><b>Note:</b> ${esc(e.doubt)}</div>` : ""}
   ${text}
   <p><a class="more" href="${caseHash(e)}">Link to this case</a></p>
   <p><a class="more" href="${ROOT}${e.coll}/reader/#${encodeURIComponent(e.dir)}" target="_blank" rel="noopener">Sources, codes and people in the case reader ↗</a></p>`;
  side.querySelector("#back").onclick = () => { showList(); };
  document.getElementById("side").scrollTop = 0;
  if (matchMedia("(max-width:1040px)").matches) document.getElementById("side").scrollIntoView({behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth", block: "start"});
  else side.querySelector("#back").focus({preventScroll: true});
  hov.setAttribute("d", G.counties[e.ahcb] || "");
}
function applyFilter() {
  let count = 0;
  E.forEach(e => {
    const visible = matches(e); if (visible) count++;
    marks(e).forEach(g => { g.classList.toggle("dim", !visible); g.setAttribute("tabindex", visible ? "0" : "-1"); g.setAttribute("aria-hidden", visible ? "false" : "true"); });
    if (e.listItem) e.listItem.hidden = !visible;
  });
  let nb = 0;
  B.forEach(b => { const v = bMatches(b); if (v) nb++; if (b.mapG) { b.mapG.classList.toggle("gone", !v); if (b.case) b.mapG.setAttribute("tabindex", v ? "0" : "-1"); } });
  controls.querySelector("#filter-count").textContent = `${count} of ${E.length} cases · ${nb} of ${B.length} bookings`;
  const empty = document.getElementById("no-results"); if (empty) empty.hidden = count !== 0;
  if (cur && !matches(cur)) showList();
}
/* #case=<id> opens a case */
async function route() {
  const params = new URLSearchParams(location.hash.slice(1));
  await showYear(V.default && BY[V.default] ? V.default : YEARS[YEARS.length - 1].year);
  const id = params.get("case");
  const e = id && E.find(item => item.dir === id);
  if (e) {
    if (!matches(e)) { resetFilters(); applyFilter(); }
    if (!side.querySelector("#list") && !cur) showList(false);
    openEp(e, false);
    const width = W / 2; tgt = clampV({x:e.x-width/2, y:e.y-(width*H/W)/2, w:width}); kick();
  } else showList(false);
}
addEventListener("popstate", route);
addEventListener("hashchange", route);
setVB();
await route();

} catch (error) {
console.error(error);
const notice = document.createElement("p");
notice.setAttribute("role", "alert");
notice.textContent = `The page data could not be loaded (${error.message}). Please reload; if it persists, serve this site over HTTP.`;
document.body.prepend(notice);
}
})();
