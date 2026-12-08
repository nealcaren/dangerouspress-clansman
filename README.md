# The Clansman on the Road, 1905–1914: case site

A static site (GitHub Pages, no build service) with a page for every case of the *Clansman* study: the fights over
Thomas Dixon's play *The Clansman* as it toured from September 1905 to the spring of 1914. It is modelled on the Atlas
of Anti-Black Violence (`~/GitHub/dangerouspress-rvweb`); the code was copied and adapted here, and that repo is
unchanged. The story built on these cases is [A Thousand Nights](https://dangerouspress.org/stories/a-thousand-nights/).

- **Atlas**, `atlas/` (the site root redirects there). Every booking of the play (913 county-seasons, 1905–06 to
  1913–14) is a small grey dot; a contested booking is larger and darker, and a booking with a case opens it. Each case
  that is a run of the play (133) is a coloured dot at its 1910 county, coloured by who fought the play: Black campaign,
  Black and white together, white residents or press alone, sponsors unclear, officials alone, no campaign. A filled dot
  means the play was kept off, stopped, cut or delayed; a ring, shown or unknown. Filters: actor type and outcome rings
  (legend), outcome, state, month, and search. The timeline runs month by month, with grey bars for all bookings that
  month. Links: `atlas/#case=<id>`.
- **Case reader**, `clansman/reader/`. All 158 cases, including the 25 that are not a run of the play (reader only).
  Each page has the account with citations, the final codes in plain language, the people named, disputed points, open
  questions, related cases, leads to other towns and every source; numbered sources open their text beside the
  account. Links: `clansman/reader/#<id>`, or `#<id>-<key>` to open a source.

- **Booking ledger**, `ledger/`. Every booking of the play (1,044, 1905–1913) from the study's canonical booking file,
  one row per booking, with the codes the analysis uses (hover a code for its rule), the decision rows on it, the
  passages of its superdossier and case file that name the town, the company's route that season, and every evidence
  item: itinerary records with their quotes, dossier and case sources with clippings of the page. Filters for season,
  region, outcome and its basis, challenge, decisions, dossier coverage, company and clippings. Links: `ledger/#S0530`.
  Built by `boan/scripts/163_ledger_export.py` (data in `ledger/data/`); clippings share the reader's image tree
  (`clansman/reader/img/`, superdossier sources under `sd-<dossier>/`), cut by `122_case_site_clips.py --jobs
  data/derived/ledger_clip_jobs.json`.

All paths are relative, so the site works under a GitHub Pages project path.

## Rebuild

```sh
# 1. export (research repo, laptop, a few seconds): replaces clansman/ whole
cd ~/GitHub/dangerouspress-culture/boan
uv run scripts/121_case_site_export.py            # --fit also refits the map projection and prints its error

# 2. shells, view.json, years.json (this repo)
cd ~/GitHub/dangerouspress-clansman
python3 scripts/build_site.py
python3 scripts/check_pages.py                     # validator: must end "OK"
python3 -m http.server 8000                         # http://localhost:8000/ (the pages fetch JSON; a server is required)
```

Rerunning the export replaces `clansman/` (including its reader shell), so always run `build_site.py` after it. After
editing `assets/` or `templates/`, run `build_site.py` (it stamps asset URLs with content hashes).

## Layout

```text
index.html                       # redirect to atlas/ (build_site.py)
atlas/index.html, view.json      # the atlas page (templates/atlas.html) and its view (build_site.py)
atlas/basemap-ac0d9ef44493.json  # 1910 counties, states and nation as SVG paths (copied from rvweb; 960 x 602.4)
assets/                          # atlas.js, reader.js, site.js, atlas.css, reader.css, theme.css (ink and vermilion)
templates/                       # page shells: atlas.html, reader.html
scripts/build_site.py            # writes the shells and view.json
scripts/check_pages.py           # validator
clansman/                        # THE EXPORT (replaced whole by 121; do not edit by hand)
  manifest.json                  # export id, titles, header texts, month_span, counts, research revision and input hash
  atlas/data.json                # episodes (runs with a case) and bookings (every run), basemap id, labels
  reader/data.json               # reader index and labels
  reader/index.html              # reader shell (build_site.py)
  cases/<id>.json                # {id, atlas: {text} or null, reader: full record}
  reader/text/tNN.json           # source texts, 12 shards keyed by case id, then source key
docs/data-export-spec.md         # the rvweb publication contract this follows (copy)
```

The contract is the rvweb one (docs/data-export-spec.md) with these changes: atlas `type` is the actor category and
`stage` the outcome; `off` (true or false) replaces `killed`; `loc` may be `state`; `atlas/data.json` has a
`bookings` list; the manifest has `month_span` and `booking_count`; the reader record adds `type`, `stage`,
`generated`, `people`, `leads`, `open_questions` and `linked`, and sources carry `pq` and `docid`.

## Data sources

All in `~/GitHub/dangerouspress-culture/boan/`, read only:

- **Cases**: every file in `checks/coding_full/final/` (158), the final double-coded, reconciled codes. A case with
  `booking_check = pass` is a run of the play and goes on the map; `not_a_run` cases are reader only.
- **Accounts and sources**: `cases/<id>/dossier.json` (title, place, span, short summary, narrative with citations,
  conflicts, open questions, related cases, sources) and `cases/<id>/texts/` (source texts). Five cases have no
  narrative: the four built from ProQuest clips (Athens, Ga., 1907-04; Wilmington, Del., 1906-03; Syracuse, N.Y.,
  1905-12; Paterson, N.J., 1906-12) and Philadelphia 1906-10 (split from the April 1906 dossier, with no folder of its
  own). Their short accounts are generated from the final coding (actions, decision, outcome, and the coders' quotations
  from public sources), and the page says so. Their sources are the files the codes quote.
- **Bookings**: `data/derived/clansman_itinerary/runs.csv` (every run, county by season) and `towns.csv` (the towns
  named for each county and season).
- **Map points**: `data/site_export/site_geo.json` (1910 county and state points on this base map, from
  `scripts/48_site_geo.py`). Cases sit at the centre of their 1910 county (`loc = county`); state-level cases at the state
  (`loc = state`). Counties the base map file has no FIPS for (nine Louisiana bookings, Alexandria, La.) are placed from
  the county's latitude and longitude, and Suffolk, Va. (Nansemond County) from the town's, with the projection fitted
  to the rvweb episodes: EPSG:5070 Albers, then an affine map to the 960-unit SVG (mean error 0.04 units, max 0.07,
  over 1,083 episodes; `--fit` reprints it).

Classification (from the final codes): **actor type** is `not_a_run` for a booking that was not a run; for a contested
run, `joint` when Black and white residents contested it together (`contest_by = black_white` or `white_opposition =
with_black`), `white_campaign` when only white residents or the white press did, `black_campaign` when Black residents
did, else `unclear_campaign`; for an uncontested run, `officials_alone` when officials decided anyway, else
`no_campaign`. **Outcome** comes from `final_outcome`, `won` and `held`: banned or withdrawn and it held, banned then
reversed, cut, delayed, ban not in force or defied, protest refused and shown, shown, not staged with no ban, unknown.
The date is the decision date, else the first protest, else the start of the run.

## ProQuest clips

Texts whose file name starts with `pq__` are clips from ProQuest Historical Newspapers. They are fair-use excerpts of
public-domain newspapers (1905-14) and are published like any other source (Neal, 2026-12-03): quoted, their text shown
beside the account, and cited by paper, date and page with a link to `https://www.proquest.com/docview/<docid>`.

## GitHub Pages

Not yet published. To publish: create the repository, push, then in **Settings → Pages** choose **Deploy from a
branch**, the branch and `/ (root)`.
