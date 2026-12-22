const fs = require("fs"), { JSDOM } = require("jsdom"), NodeHID = require("node-hid");
const html = fs.readFileSync(process.argv[2], "utf8");
const info = NodeHID.devices(0x3783, 0x0061).find(d => d.usagePage === 0xff00);
const nd = new NodeHID.HID(info.path); const ls = [];
const dev = { vendorId: 0x3783, productId: 0x61, productName: "Kassai X", opened: true, collections: [{ usagePage: 0xff00 }],
  open: async () => {}, sendReport: async (id, b) => nd.write([id, ...b]), addEventListener: (t, f) => ls.push(f) };
nd.on("data", d => { const u = new Uint8Array(d); ls.forEach(f => f({ data: { buffer: u.buffer } })); });
const dom = new JSDOM(html, { runScripts: "outside-only", pretendToBeVisual: true, url: "http://127.0.0.1/" });
const w = dom.window, errors = [];
w.addEventListener("error", e => errors.push(e.message));
w.navigator.hid = { getDevices: async () => [dev], requestDevice: async () => [dev], addEventListener: () => {} };
w.alert = m => errors.push("alert: " + m); w.confirm = m => { console.log("  confirm:", m.split("\n")[0]); return true; }; w.prompt = () => null;
w.URL.createObjectURL = () => "blob:x"; w.HTMLAnchorElement.prototype.click = function () {};
w.__done = (fails) => { console.log(errors.length ? "ERRORS " + errors : "no page errors"); console.log(fails ? fails + " FAILURES" : "ALL PASSED"); nd.close(); process.exit(0); };
const test = `
(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const until = async f => { for (let i = 0; i < 200; i++) { if (f()) return true; await sleep(100); } return false; };
  await until(() => HID.dev && S.info);
  const orig = await backupAll();
  console.log("current state matches factory:", profileMatches(FACTORY_PROFILE, await readFastState()));
  console.log("cur socd", JSON.stringify((await readFastState()).socd), "orig travel5", JSON.stringify(orig.travel?.[5]), "speed", JSON.stringify(orig.inputSpeed));
  const cases = [
    ["SOCD off", () => SOCD.write({ enabled: false })],
    ["SOCD H left wins", () => SOCD.write({ enabled: true, horizontal: 2, vertical: 1 })],
    ["SOCD last wins", () => SOCD.write({ enabled: true, horizontal: 5, vertical: 5 })],
    ["travel k6 RT press 5", async () => { await TRAVEL.writeKey(6, { mode: 3, press: 5, rt: 2 }); await HID.commit(); }],
    ["travel k6 RT rt 4", async () => { await TRAVEL.writeKey(6, { mode: 3, press: 3, rt: 4 }); await HID.commit(); }],
    ["input speed", () => TRAVEL.writeSpeed(1)],
    ["map key 5 -> X", async () => { const m = await GP.read(); m[5] = 6; await GP.write(m); }],
  ];
  for (const [n, f] of cases) {
    await PROF.apply(FACTORY_PROFILE);
    const base = profileMatches(FACTORY_PROFILE, await readFastState());
    await f(); await sleep(200);
    const st = await readFastState();
    console.log((profileMatches(FACTORY_PROFILE, st) ? "BUG still matches " : "ok detected       ") + n, "| base", base, "| socd", JSON.stringify(st.socd), "| t6", JSON.stringify(st.travel[6]));
  }
  await restoreAll(orig);
  const after = await backupAll();
  console.log("restored:", ["controllerMap", "socd", "travel", "inputSpeed", "layers", "macros", "dk"].every(k => JSON.stringify(after[k]) === JSON.stringify(orig[k])));
  __done(0);
})().catch(e => { console.log("EXC " + e.stack); __done(99); });`;
w.eval(html.slice(html.indexOf("<script>") + 8, html.lastIndexOf("</script>")) + "\n" + test);
setTimeout(() => { console.log("TIMEOUT"); nd.close(); process.exit(1); }, 200000);
