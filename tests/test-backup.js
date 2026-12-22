const api = require("./harness.js");
(async () => {
  const t0 = Date.now();
  const b = await api.backupAll();
  require("fs").writeFileSync(process.argv[3], JSON.stringify(b, null, 1));
  console.log("backup ok in", Date.now() - t0, "ms");
  console.log("controllerMap", JSON.stringify(b.controllerMap));
  console.log("socd", JSON.stringify(b.socd), "speed", b.inputSpeed, "types", JSON.stringify(b.travelTypes));
  console.log("travel k5", JSON.stringify(b.travel[5]));
  for (const l of [1, 2]) console.log("layer", l, JSON.stringify(b.layers[l].name), Object.entries(b.layers[l].keys).map(([k, a]) => k + ":" + api.actName(a)).join(" "));
  console.log("macro1", b.macros[1], "DK1", JSON.stringify(b.dk[1]));
  api.close();
})().catch(e => { console.error("FAIL", e); api.close(); process.exit(1); });
