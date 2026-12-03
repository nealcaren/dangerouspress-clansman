/* Loaded by the case reader (<collection>/reader/): the collection's manifest and the header links to the atlas and
   the story. */
window.SITE = (() => {
  const manifest = fetch("../manifest.json", {cache: "no-cache"}).then(r => { if (!r.ok) throw new Error(`HTTP ${r.status} for manifest.json`); return r.json(); });
  manifest.then(() => {
    const nav = document.getElementById("years");
    if (nav) nav.innerHTML = `<a href="../../atlas/">Map</a><a href="https://dangerouspress.org/stories/a-thousand-nights/">A Thousand Nights</a>`;
  }).catch(() => {});
  return {manifest};
})();
