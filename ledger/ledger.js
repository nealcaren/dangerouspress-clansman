/* Booking ledger. Data: data/core.json (bookings, decisions, dossiers, cases, stands, glossary), loaded at start;
   data/evidence.json and data/sources.json, loaded when the first booking is opened. Built by
   dangerouspress-culture/boan/scripts/163_ledger_export.py. Deep links: #S0123 opens a booking. */
(() => {
"use strict";
const $ = s => document.querySelector(s);
const E = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const safeUrl = u => (typeof u === "string" && /^https:\/\//.test(u)) ? u : null;
const relImg = u => (typeof u === "string" && /^\.\.\/clansman\/reader\/img\//.test(u)) ? u : null;

const OUT = {
  performed: ["Performed", "--o-played"], performed_then_stopped: ["Opened, then stopped", "--o-stop"],
  not_played_banned: ["Kept out (ban, order, cancellation)", "--o-stop"],
  not_played_company_cancelled: ["Company cancelled", "--o-cancel"], not_played_other: ["Lost, other reason", "--o-other"],
  unknown: ["Unknown", "--o-unknown"]};
const COV = {superdossier: "Superdossier", case_dossier: "Case dossier only", none: "No dossier"};
const BASIS = {evidence: "On evidence", presumed: "Presumed (default-booking rule)", none: "No outcome"};
const GROUPS = [
  ["Analysis codes", ["outcome", "outcome_basis", "challenge", "challenge_led_by", "challenge_reached_authority", "restricted",
    "restriction_form", "got", "got_cuts", "officials_alone", "pressure", "audience_restriction", "audience_restriction_kind",
    "company_cancel", "race_withdrawal", "nonbrennan", "press_agent_flag"]],
  ["Evidence", ["booking_grade", "outcome_grade", "outcome_source", "n_sources", "n_records", "single_source", "unconfirmed",
    "ledger_outcome", "ledger_presumption", "contradictions"]],
  ["Booking", ["booking_key", "ledger_show_id", "theater", "start", "end", "date_precision", "season", "company",
    "company_basis", "production", "place_id", "county", "county_fips", "region", "region5"]],
  ["Links and provenance", ["challenge_ids", "decision_ids", "decision_types", "case_ids", "case_ids_coded", "superdossier",
    "superdossier_link", "coverage", "code_provenance", "fixes_applied", "notes"]]];
const ZERO_OK = new Set(["challenge", "restricted", "got", "got_cuts", "officials_alone", "audience_restriction",
  "company_cancel", "race_withdrawal", "nonbrennan", "press_agent_flag", "single_source", "unconfirmed"]);

let D, EV = null, SRC = null, evLoading = null;
let rows = [], sortK = "start", sortDir = 1, sel = null;
let proj, gDots, gRoute;

const col = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const outColor = o => col((OUT[o] || OUT.unknown)[1]);
const fmtDate = (a, b) => !a ? "" : (b && b !== a ? `${a} – ${b.slice(5) || b}` : a);
const pill = (txt, sw, cls = "") => `<span class="pill ${cls}">${sw ? `<span class="sw" style="background:${sw}"></span>` : ""}${E(txt)}</span>`;

async function boot() {
  $("#count").textContent = "Loading the ledger…";
  const [core, us] = await Promise.all([fetch("data/core.json").then(r => r.json()), fetch("us.json").then(r => r.json())]);
  D = core;
  D.byId = Object.fromEntries(D.bookings.map(b => [b.booking_id, b]));
  D.ll = {};
  for (const b of D.bookings) if (b.lat && b.lon && b.place_id) D.ll[b.place_id] = [+b.lon, +b.lat];
  D.standOf = {};
  for (const s of D.stands) for (const id of (s.booking_ids || "").split(";").filter(Boolean)) D.standOf[id] = s;
  fillFilters();
  drawMap(us);
  bindTable();
  apply();
  const bl = D.build;
  $("#dek").textContent = `Every known booking of Thomas Dixon's play, 1905–1913: ${bl.n_bookings.toLocaleString()} bookings, ` +
    `${bl.n_core_decisions} decisions by mayors, councils, managers and courts (${bl.n_decisions} decision-table rows in all), ` +
    `${bl.n_records.toLocaleString()} itinerary records, and ${bl.n_sources.toLocaleString()} dossier and case sources, ` +
    `${bl.n_sources_img.toLocaleString()} of them with a clipping of the page. Pick a booking on the map or in the ledger.`;
  $("#foot").innerHTML = `Built ${E(bl.date)} from the canonical booking file of the <i>Clansman</i> study ` +
    `(data/canonical/bookings.csv), the decision table and the superdossiers. Codes are shown as the analysis reads them; ` +
    `hover a code's name for its rule. “No challenge on record” means none was found in the surviving sources. ` +
    `Clippings are cut from Chronicling America, state collections, Dangerous Press, the Internet Archive and ProQuest ` +
    `(fair-use excerpts of public-domain papers). See also the <a href="../atlas/">atlas</a> and the <a href="../clansman/reader/">case reader</a>.`;
  window.addEventListener("hashchange", fromHash);
  fromHash();
}

function opts(id, vals, lab = v => v) {
  $(id).innerHTML = `<option value="">All</option>` + vals.map(v => `<option value="${E(v)}">${E(lab(v))}</option>`).join("");
}
function fillFilters() {
  const u = k => [...new Set(D.bookings.map(b => b[k]).filter(Boolean))].sort();
  opts("#f-season", u("season"));
  opts("#f-region", u("region"));
  opts("#f-outcome", Object.keys(OUT), v => OUT[v][0]);
  opts("#f-basis", Object.keys(BASIS), v => BASIS[v]);
  opts("#f-cov", Object.keys(COV), v => COV[v]);
  opts("#f-company", u("company"), v => v.length === 1 ? `Company ${v}` : v);
  $("#filters").addEventListener("input", apply);
  $("#filters").addEventListener("reset", () => setTimeout(apply));
  $("#filters").addEventListener("submit", e => e.preventDefault());
  $("#legend").innerHTML = ["performed", "not_played_banned", "not_played_company_cancelled", "not_played_other", "unknown"]
    .map(o => `<span><i class="sw" style="background:${outColor(o)}"></i>${E(OUT[o][0])}</span>`).join("") +
    `<span><i class="sw ring"></i>Challenged</span><span><i class="sw" style="background:${outColor("performed")};opacity:.45"></i>Presumed performance</span>`;
}

function filtered() {
  const q = $("#f-q").value.trim().toLowerCase();
  const f = id => $(id).value;
  const [se, re, ou, ba, ch, de, cv, co, cl] = [f("#f-season"), f("#f-region"), f("#f-outcome"), f("#f-basis"),
    f("#f-challenge"), f("#f-dec"), f("#f-cov"), f("#f-company"), $("#f-clip").checked];
  return D.bookings.filter(b =>
    (!q || `${b.city} ${b.state} ${b.theater}`.toLowerCase().includes(q)) && (!se || b.season === se) &&
    (!re || b.region === re) && (!ou || b.outcome === ou) && (!ba || b.outcome_basis === ba) &&
    (!ch || b.challenge === ch) && (!de || (de === "1") === !!b.decision_ids) && (!cv || b.coverage === cv) &&
    (!co || b.company === co) && (!cl || b.n_img > 0));
}

function apply() {
  rows = filtered();
  const k = sortK;
  rows.sort((a, b) => {
    const x = a[k] ?? "", y = b[k] ?? "";
    return (typeof x === "number" ? x - y : String(x).localeCompare(String(y), undefined, {numeric: true})) * sortDir ||
      a.booking_id.localeCompare(b.booking_id);
  });
  const nch = rows.filter(b => b.challenge === "1").length;
  $("#count").textContent = `${rows.length.toLocaleString()} of ${D.bookings.length.toLocaleString()} bookings · ${nch} challenged`;
  renderTable();
  renderDots();
}

function bindTable() {
  document.querySelectorAll("thead th").forEach(th => th.addEventListener("click", () => {
    const k = th.dataset.k;
    sortDir = sortK === k ? -sortDir : 1; sortK = k;
    document.querySelectorAll("thead th").forEach(t => t.removeAttribute("aria-sort"));
    th.setAttribute("aria-sort", sortDir > 0 ? "ascending" : "descending");
    apply();
  }));
  $("#tbl tbody").addEventListener("click", e => {
    const tr = e.target.closest("tr[data-id]");
    if (tr) location.hash = tr.dataset.id;
  });
}

function renderTable() {
  const MAX = 1200;
  $("#tbl tbody").innerHTML = rows.slice(0, MAX).map(b => {
    const o = OUT[b.outcome] || OUT.unknown;
    const nd = (b.decision_ids || "").split(";").filter(Boolean).length;
    return `<tr data-id="${E(b.booking_id)}" aria-selected="${b.booking_id === sel}">
      <td>${E(b.booking_id)}</td><td>${E(fmtDate(b.start, b.end))}</td>
      <td><span class="town">${E(b.city)}</span>, ${E(b.state)}</td><td>${E(b.company)}</td>
      <td>${pill(o[0] + (b.outcome_basis === "presumed" ? " (presumed)" : ""), outColor(b.outcome), b.outcome_basis === "presumed" ? "muted" : "")}</td>
      <td>${b.challenge === "1" ? pill(b.challenge_led_by || "challenged", col("--ring")) : ""}</td>
      <td>${nd ? E(nd + " · " + (b.decision_types || "").split(";")[0]) : ""}</td>
      <td>${E(b.booking_grade)}/${E(b.outcome_grade)}</td><td>${E(COV[b.coverage] || b.coverage)}</td>
      <td class="num">${b.n_ev}</td><td class="num">${b.n_img || ""}</td></tr>`;
  }).join("");
  $("#tblcap").textContent = "Grades: booking/outcome evidence, A (local report after the fact) to E (retrospective only); " +
    "“none” = presumed or unknown. Click a column to sort.";
}

/* ---- map ---- */
function drawMap(us) {
  const W = 960, H = 600;
  const svg = d3.select("#map").append("svg").attr("viewBox", `0 0 ${W} ${H}`);
  const states = topojson.feature(us, us.objects.states);
  proj = d3.geoAlbersUsa().fitExtent([[10, 10], [W - 10, H - 10]], states);
  svg.append("g").selectAll("path").data(states.features).join("path").attr("class", "land").attr("d", d3.geoPath(proj));
  gRoute = svg.append("g");
  gDots = svg.append("g");
  const tip = $("#tip");
  gDots.on("mousemove", e => {
    const b = e.target.__data__;
    if (!b) return;
    tip.hidden = false;
    tip.innerHTML = `<b>${E(b.city)}, ${E(b.state)}</b> · ${E(fmtDate(b.start, b.end))}<br>${E((OUT[b.outcome] || OUT.unknown)[0])}` +
      (b.challenge === "1" ? " · challenged" : "") + (b.decision_ids ? " · decision on record" : "");
    tip.style.left = Math.min(e.clientX + 14, innerWidth - 310) + "px";
    tip.style.top = (e.clientY + 14) + "px";
  }).on("mouseleave", () => { tip.hidden = true; })
    .on("click", e => { if (e.target.__data__) location.hash = e.target.__data__.booking_id; });
  $("#mapcap").textContent = "Each dot is a booking at its county's centre; towns in one county overlap. Selecting a booking draws its company's route that season.";
}

function xy(b) {
  if (!b.lat || !b.lon) return null;
  return proj([+b.lon, +b.lat]);
}

function renderDots() {
  const pts = rows.filter(b => xy(b)).sort((a, b) => (a.challenge === "1") - (b.challenge === "1") || (a.booking_id === sel) - (b.booking_id === sel));
  gDots.selectAll("circle").data(pts, b => b.booking_id).join("circle")
    .attr("class", b => `dot${b.outcome_basis === "presumed" ? " presumed" : ""}${b.challenge === "1" ? " ch" : ""}${b.booking_id === sel ? " sel" : ""}`)
    .attr("r", b => b.booking_id === sel ? 7 : b.challenge === "1" || b.restricted === "1" ? 5 : 3.2)
    .attr("fill", b => outColor(b.outcome))
    .attr("cx", b => xy(b)[0]).attr("cy", b => xy(b)[1]);
}

function drawRoute(b) {
  gRoute.selectAll("*").remove();
  const st = D.standOf[b.booking_id];
  if (!st) return [];
  const run = D.stands.filter(s => s.company === st.company && s.season === st.season)
    .sort((a, c) => a.date_start.localeCompare(c.date_start));
  const pts = run.map(s => D.ll[s.place_id] && proj(D.ll[s.place_id])).filter(Boolean);
  gRoute.append("path").attr("class", "route").attr("d", d3.line()(pts));
  gRoute.selectAll("circle").data(pts).join("circle").attr("class", "stand").attr("r", 2).attr("cx", p => p[0]).attr("cy", p => p[1]);
  return run;
}

/* ---- one booking ---- */
function fromHash() {
  const id = decodeURIComponent(location.hash.slice(1));
  if (D.byId[id]) open(id);
}

async function loadEvidence() {
  if (EV) return;
  evLoading = evLoading || Promise.all([fetch("data/evidence.json").then(r => r.json()), fetch("data/sources.json").then(r => r.json())])
    .then(([ev, src]) => { EV = ev; SRC = src; });
  await evLoading;
}

async function open(id) {
  sel = id;
  const b = D.byId[id];
  document.querySelectorAll("#tbl tbody tr").forEach(tr => tr.setAttribute("aria-selected", tr.dataset.id === id));
  renderDots();
  const run = drawRoute(b);
  const det = $("#detail");
  det.hidden = false;
  det.innerHTML = head(b) + `<p class="loading">Loading the evidence…</p>`;
  det.scrollIntoView({behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start"});
  await loadEvidence();
  if (sel !== id) return;
  const ev = EV[id] || [];
  det.innerHTML = head(b) + summary(b, ev) + `<div class="dgrid"><div class="dcol">${codes(b)}${decisions(b)}${route(b, run)}</div>` +
    `<div class="dcol">${narrative(b, ev)}${evidence(b, ev)}</div></div>`;
  det.querySelectorAll("dt[data-g]").forEach(dt => dt.title = D.glossary[dt.dataset.g] || "");
  const t = det.querySelector("#ev-clipsonly");
  if (t) t.addEventListener("change", () => det.querySelectorAll(".ev[data-img='0']").forEach(x => x.hidden = t.checked));
}

function head(b) {
  const o = OUT[b.outcome] || OUT.unknown;
  const i = rows.findIndex(r => r.booking_id === b.booking_id);
  const prev = i > 0 ? rows[i - 1] : null, next = i >= 0 && i < rows.length - 1 ? rows[i + 1] : null;
  return `<header class="dhead"><span class="id">${E(b.booking_id)} · ${E(b.season)} season · company ${E(b.company)}</span>
    <h2>${E(b.city)}, ${E(b.state)}</h2>
    <div class="meta">${E(fmtDate(b.start, b.end))}${b.theater ? " · " + E(b.theater) : ""}${b.county ? " · " + E(b.county) : ""}</div>
    <div class="pills">${pill(o[0], outColor(b.outcome))}${pill(BASIS[b.outcome_basis] || b.outcome_basis, null, "muted")}
      ${b.challenge === "1" ? pill("Challenged: " + (b.challenge_led_by || "leaders not stated"), col("--ring")) : pill("No challenge on record", null, "muted")}
      ${b.restricted === "1" ? pill("Restricted: " + (b.restriction_form || ""), outColor("not_played_banned")) : ""}
      ${b.audience_restriction === "1" ? pill("Black patrons excluded", null, "warn") : ""}
      ${pill("Evidence " + b.booking_grade + "/" + b.outcome_grade, null, "muted")}${pill(COV[b.coverage] || b.coverage, null, "muted")}
      ${b.nonbrennan === "1" ? pill("Non-Brennan production", null, "warn") : ""}</div>
    <nav class="dnav">${prev ? `<a href="#${E(prev.booking_id)}">← ${E(prev.city)} ${E(prev.start)}</a>` : ""}
      ${next ? `<a href="#${E(next.booking_id)}">${E(next.city)} ${E(next.start)} →</a>` : ""}
      <span class="cap">(previous and next in the ledger as filtered)</span></nav></header>`;
}

function codes(b) {
  return `<section class="box codes"><h3>Codes</h3>` + GROUPS.map(([g, ks]) => {
    const items = ks.filter(k => (b[k] ?? "") !== "" && (b[k] !== "0" || ZERO_OK.has(k)));
    if (!items.length) return "";
    return `<div><h4>${E(g)}</h4><dl>` + items.map(k =>
      `<dt data-g="${E(k)}">${E(k)}</dt><dd class="${b[k] === "0" ? "zero" : ""}">${E(String(b[k]).replace(/;/g, "; "))}</dd>`).join("") + `</dl></div>`;
  }).join("") + `</section>`;
}

const DEC_LAB = {who_asked: "Who asked", decider: "Decider", local_danger_named: "Danger named", refusal_ground: "Refusal ground",
  exclusion_kind: "Exclusion", audience_restriction_by: "Audience restricted by", outcome_at_booking: "At the booking",
  tested_by_return: "Tested by return", held: "Held", years_out: "Years out", next_shown_date: "Next shown",
  traveled_danger_named: "Traveled danger", credit_shift: "Credit changed in travel", reassigned: "Reassigned",
  remembered_as: "Remembered as", pressure: "Pressure on record", challenge_id: "Challenge", challenge_led_by: "Led by",
  challenge_reached: "Reached authority", challenge_outcome: "Challenge outcome", production: "Production", scope: "Scope"};
function decisions(b) {
  const ids = (b.decision_ids || "").split(";").filter(Boolean);
  if (!ids.length) return "";
  return `<section class="box"><h3>Decisions</h3>` + ids.map(id => {
    const d = D.decisions[id] || {};
    const keys = (d.source_keys || "").split(/[;,]/).map(k => k.trim()).filter(Boolean);
    const keyLink = k => {
      if (k.startsWith("case:")) {
        const i = k.lastIndexOf(":"), cid = k.slice(5, i), ck = k.slice(i + 1);
        return `<a class="cite" href="#ev-case-${E(cid)}-${E(ck)}" data-jump>${E(ck)}</a>`;
      }
      return `<a class="cite" href="#ev-sd-${E(d.dossier)}-${E(k)}" data-jump>${E(k)}</a>`;
    };
    return `<div class="dec"><div class="dt">${E(id)} · ${E(d.date)} · ${E(d.decision_type)}</div>
      ${d.local_quote ? `<q>${E(d.local_quote)}</q>` : ""}
      ${d.petitioners_words ? `<div><small>Petitioners' words:</small> <q>${E(d.petitioners_words)}</q></div>` : ""}
      <div class="kv">${Object.entries(DEC_LAB).filter(([k]) => d[k]).map(([k, l]) => `<span>${E(l)}: <b>${E(d[k])}</b></span>`).join("")}</div>
      ${["credit_note", "remembered_note", "pressure_note", "press_agent_note", "ambiguity"].filter(k => d[k]).map(k => `<p class="note">${E(d[k])}</p>`).join("")}
      ${keys.length ? `<div class="kv">Sources: ${keys.map(keyLink).join(" ")}</div>` : ""}
    </div>`;
  }).join("") + `</section>`;
}

function route(b, run) {
  if (!run.length) return "";
  const st = D.standOf[b.booking_id];
  const i = run.indexOf(st);
  const win = run.slice(Math.max(0, i - 5), i + 6);
  return `<section class="box route"><h3>Company ${E(st.company)}, ${E(st.season)}</h3>
    <p class="cap">${run.length} stands on the reconstructed route; ${i + 1} of ${run.length} is this one. Basis: N newspaper-dated, L listed route, I inferred, S slotted.</p>
    <ol>${win.map(s => {
      const bid = (s.booking_ids || "").split(";").filter(Boolean)[0];
      const town = `${E(s.city)}, ${E(s.state)}`;
      return `<li class="${s === st ? "here" : ""}"><span>${E(fmtDate(s.date_start, s.date_end))}</span>
        <span>${bid && D.byId[bid] ? `<a href="#${E(bid)}">${town}</a>` : town}</span><span class="cap">${E((s.basis || "")[0]?.toUpperCase())} · ${E(s.confidence)}</span></li>`;
    }).join("")}</ol></section>`;
}

function summary(b, ev) {
  const sm = b.sum;
  if (!sm) return "";
  const anchorOf = e => e.sd ? `ev-sd-${e.sd}-${e.k}` : `ev-case-${e.case}-${e.k}`;
  const idx = {};
  for (const e of ev.filter(e => e.ref)) {
    for (const key of [e.k, e.ref, e.sd ? `${e.sd}:${e.k}` : `${e.case}/${e.k}`]) if (!(key in idx)) idx[key] = anchorOf(e);
  }
  const cases = (b.case_ids || "").split(";").filter(Boolean);
  const link = k => {
    if (idx[k]) return `<a class="cite" href="#${E(idx[k])}" data-jump>${E(k.split(/[:/]/).pop())}</a>`;
    if (cases.includes(k) && D.cases[k]) return `<a class="cite" href="${E(D.cases[k].reader)}">case file</a>`;
    return `<span class="cite">${E(k.split(/[:/]/).pop())}</span>`;
  };
  return `<section class="summary"><h3>Summary</h3><p>${E(sm.t)} ${sm.c.map(link).join("")}</p>
    <p class="cap">${sm.auto ? "Generated from the booking's codes; no dossier or case file covers this booking."
      : "Written from the dossier passages, decision rows and case file for this booking; the sources are cited by key."}</p>
    ${sm.flag ? (sm.ruled ? `<p class="note">Sources disagree: ${E(sm.flag)} <em>Reviewed (ledger rulings ${E(sm.ruled)}).</em></p>`
                          : `<p class="flag">For review: ${E(sm.flag)}</p>`) : ""}</section>`;
}

function citeLinks(keys, sd) {
  return keys.map(k => `<a class="cite" href="#ev-sd-${E(sd)}-${E(k)}" data-jump>${E(k)}</a>`).join("");
}
function narrative(b, ev) {
  let h = "";
  for (const n of b.nar || []) {
    const dz = D.dossiers[n.sd];
    if (!dz) continue;
    const ps = n.p.map(i => dz.paras[i]);
    const tl = n.t.map(i => dz.tl[i]);
    const bt = n.bt.map(k => [k, dz.by_town[k]]);
    h += `<section class="box narr"><h3>Regional dossier</h3><div class="src">${E(dz.title)}</div>
      ${ps.length ? `<details class="more"><summary>The ${ps.length} passage${ps.length > 1 ? "s" : ""} that name ${E(b.city)}, all years</summary>${ps.map(p => `<p>${E(p.t)} ${citeLinks(p.c, n.sd)}</p>`).join("")}</details>`
        : `<p class="cap">The dossier's account does not name this town; its timeline and sources follow.</p>`}
      ${tl.length ? `<h4>Timeline</h4><ul class="tlist">${tl.map(e => `<li><time>${E(e.d)}</time><span>${E(e.x)} ${e.dec ? `<small>(${E(e.dec)})</small>` : ""} ${citeLinks(e.c, n.sd)}</span></li>`).join("")}</ul>` : ""}
      ${bt.length ? `<details class="more"><summary>Dossier codes for this town</summary><dl class="codes">${bt.map(([k, v]) =>
        `<div><h4>${E(k)}</h4><pre style="white-space:pre-wrap;font:12px ui-monospace,Menlo,monospace;margin:0">${E(JSON.stringify(v, null, 1))}</pre></div>`).join("")}</dl></details>` : ""}
      ${dz.summary ? `<details class="more"><summary>The dossier in brief</summary><p>${E(dz.summary)}</p></details>` : ""}
    </section>`;
  }
  for (const c of (b.case_ids || "").split(";").filter(Boolean)) {
    const cs = D.cases[c];
    if (!cs) continue;
    h += `<section class="box narr"><h3>Case file</h3><div class="src">${E(cs.title)} · <a href="${E(cs.reader)}">open in the case reader</a></div>
      ${cs.summary ? `<p>${E(cs.summary)}</p>` : ""}
      ${cs.paras.length ? `<details class="more" open><summary>Full account (${cs.paras.length} paragraphs)</summary>${cs.paras.map(p =>
        `<p>${E(p.t)} ${p.c.map(k => `<a class="cite" href="#ev-case-${E(c)}-${E(k)}" data-jump>${E(k)}</a>`).join("")}</p>`).join("")}</details>` : ""}
    </section>`;
  }
  return h;
}

const VER = {A: ["On the page image", "A clipping was cut around the quoted words on the page scan."],
  B: ["In the page's OCR", "Each quote is in the page's own OCR text (or a re-read that lines up with it at the same spot); no clipping yet."],
  C: ["Re-read only", "A quote appears only in a machine re-read of the page (GLM-OCR or an image read) that the original OCR does not confirm. Check the page image before relying on it."],
  D: ["Not found", "A quote could not be found in any saved text of the page."],
  "-": ["No quote", "The source is cited without a quotation."]};
function verPill(v) {
  const x = VER[v];
  return x ? `<span class="pill ver v${v === "-" ? "n" : v}" title="${E(x[1])}">${v === "-" ? "" : `<b>${v}</b> `}${E(x[0])}</span>` : "";
}
function evItem(e) {
  const s = e.ref ? SRC[e.ref] || {} : e;
  const anchor = e.sd ? `ev-sd-${e.sd}-${e.k}` : e.case ? `ev-case-${e.case}-${e.k}` : "";
  const url = safeUrl(s.url), img = relImg(s.img);
  const q = (s.q || []).filter(Boolean);
  return `<div class="ev" ${anchor ? `id="${E(anchor)}"` : ""} data-img="${img ? 1 : 0}">
    <div class="eh">${e.k ? `<span class="k">${E(e.k)}</span>` : ""}<span class="paper">${E(s.paper || s.type || "Source")}</span>
      <span>${E(s.date)}</span>${s.type ? `<small>${E(s.type)}</small>` : ""}${e.cls ? `<small>· ${E(e.cls)}</small>` : ""}
      ${e.bg ? `<small>· grades ${E(e.bg)}/${E(e.og)}</small>` : ""}${e.ref ? verPill(s.v) : ""}${url ? `<a href="${E(url)}" target="_blank" rel="noopener">page ↗</a>` : ""}</div>
    ${img ? `<figure><img src="${E(img)}" loading="lazy" alt="Clipping: ${E(s.paper)}, ${E(s.date)}"><figcaption>Clipping cut from the page around the quoted passage.</figcaption></figure>` : ""}
    ${q.map(x => `<span class="qt">${E(x)}</span>`).join("")}
    ${s.note ? `<p class="note">${E(s.note)}</p>` : ""}${e.why ? `<p class="note">${E(e.why)}</p>` : ""}
  </div>`;
}
function evidence(b, ev) {
  const dz = ev.filter(e => e.ref), rec = ev.filter(e => !e.ref);
  const rank = e => (e.kind === "dossier" && e.cls !== "narrative cite" ? 0 : e.kind === "case" ? 1 : 2);
  dz.sort((a, c) => rank(a) - rank(c) || String((SRC[a.ref] || {}).date).localeCompare(String((SRC[c.ref] || {}).date)));
  const nImg = dz.filter(e => (SRC[e.ref] || {}).img).length;
  const vc = {};
  dz.forEach(e => { const v = (SRC[e.ref] || {}).v; if (v) vc[v] = (vc[v] || 0) + 1; });
  const vline = ["A", "B", "C", "D"].filter(v => vc[v]).map(v => `<span title="${E(VER[v][1])}">${v} ${vc[v]}</span>`).join(" · ");
  rec.sort((a, c) => String(a.date).localeCompare(String(c.date)));
  return `<section class="box"><h3>Evidence</h3>
    <div class="evbar"><span>${dz.length} dossier and case sources · ${nImg} clippings · ${rec.length} itinerary records</span>
      ${vline ? `<span class="vline" title="Source verification: A on the page image, B in the page's OCR, C re-read only, D not found">Verified: ${vline}</span>` : ""}
      ${nImg ? `<label class="chk"><input type="checkbox" id="ev-clipsonly"> Only sources with a clipping</label>` : ""}</div>
    ${dz.map(evItem).join("") || `<p class="cap">No dossier covers this booking; the itinerary records below are its evidence.</p>`}
    ${rec.length ? `<details class="recs" ${dz.length ? "" : "open"}><summary>Itinerary records (${rec.length})</summary>${rec.map(evItem).join("")}</details>` : ""}
  </section>`;
}

/* cite links jump within the open booking without changing the booking hash */
document.addEventListener("click", e => {
  const a = e.target.closest("a[data-jump]");
  if (!a) return;
  e.preventDefault();
  const t = document.getElementById(a.getAttribute("href").slice(1));
  if (t) {
    const d = t.closest("details");
    if (d) d.open = true;
    t.scrollIntoView({block: "center"});
    t.style.background = col("--hl");
    setTimeout(() => (t.style.background = ""), 1800);
  }
});

boot().catch(err => { $("#count").textContent = "The ledger could not load: " + err.message; });
})();
