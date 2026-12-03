#!/usr/bin/env python3
"""Write the atlas page, its view.json, the case reader shell, the root redirect and years.json.

The site has one collection, clansman/ (an export from the research repo: boan/scripts/121_case_site_export.py). Its
manifest.json gives the titles, the header text, the counts and the timeline's month span.

- atlas/index.html (templates/atlas.html) + atlas/view.json: the map over clansman/atlas/data.json. Links: #case=<id>.
- clansman/reader/index.html (templates/reader.html): the case reader. Links: #<id>.
- index.html redirects to atlas/. The base map is atlas/basemap-<id>.json (1910 counties, copied from rvweb).

Shared assets get a ?v=<content hash>, so a browser never runs new HTML with cached code. Rerun after an export or a
change to assets/ or templates/. All paths are relative (GitHub Pages project path).
"""
import hashlib
import html
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
COLLS = ["clansman"]


def stamp(page, prefix):
    for f in sorted((ROOT / "assets").iterdir()):
        h = hashlib.sha256(f.read_bytes()).hexdigest()[:10]
        page = page.replace(f'"{prefix}assets/{f.name}"', f'"{prefix}assets/{f.name}?v={h}"')
    return page


def write_json(path, obj):
    path.write_text(json.dumps(obj, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


def main():
    ms = []
    for c in COLLS:
        f = ROOT / c / "manifest.json"
        if not f.is_file():
            raise SystemExit(f"{c}/manifest.json not found: run the export first (boan/scripts/121_case_site_export.py)")
        ms.append(json.loads(f.read_text(encoding="utf-8")))
    m = ms[0]
    c = str(m["year"])
    bid = json.loads((ROOT / c / "atlas/data.json").read_text(encoding="utf-8"))["basemap"]
    if not (ROOT / "atlas" / f"basemap-{bid}.json").is_file():
        raise SystemExit(f"atlas/basemap-{bid}.json missing")
    write_json(ROOT / "atlas/view.json", {
        "root": "../", "basemaps": "", "default": m["year"], "month": None, "title": m["atlas_title"],
        "month_span": m.get("month_span"),
        "years": [{"year": m["year"], "label": m["label"], "months": m["months"], "atlas_count": m["atlas_count"],
                   "booking_count": m.get("booking_count"), "export_id": m["export_id"], "full": None,
                   "atlas_dek": m.get("atlas_dek") or ""}]})
    page = (ROOT / "templates/atlas.html").read_text(encoding="utf-8")
    (ROOT / "atlas/index.html").write_text(stamp(page.replace("{{TITLE}}", html.escape(m["atlas_title"])).replace("{{ROOT}}", "../"), "../"),
                                           encoding="utf-8")
    reader = (ROOT / "templates/reader.html").read_text(encoding="utf-8")
    (ROOT / c / "reader/index.html").write_text(stamp(reader.replace("{{TITLE}}", html.escape(m["reader_title"])), "../../"),
                                                encoding="utf-8")
    keep = ("year", "label", "months", "atlas_count", "reader_count", "booking_count", "export_id")
    write_json(ROOT / "years.json", {"years": [{k: x.get(k) for k in keep} for x in ms]})
    (ROOT / "index.html").write_text(f"""<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="refresh" content="0; url=atlas/">
<title>{html.escape(m["atlas_title"])}</title>
<link rel="canonical" href="atlas/">
<p>Opening <a href="atlas/">{html.escape(m["atlas_title"])}</a>.</p>
</html>
""", encoding="utf-8")
    print(f"Built atlas/ ({m['atlas_count']} cases, {m.get('booking_count')} bookings) and {c}/reader/ "
          f"({m['reader_count']} cases); wrote years.json and index.html.")


if __name__ == "__main__":
    main()
