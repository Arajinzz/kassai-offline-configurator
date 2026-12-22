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
  let fails = 0; const ok = (n, c) => { console.log((c ? "PASS " : "FAIL ") + n); if (!c) fails++; };
  const until = async f => { for (let i = 0; i < 200; i++) { if (f()) return true; await sleep(100); } return false; };
  const pg = () => document.querySelector("#pg-profiles");
  const cardFor = name => [...pg().querySelectorAll(".card")].find(c => c.querySelector("b")?.textContent === name);
  const isActive = name => !!cardFor(name)?.textContent.includes("on the controller now");
  await until(() => HID.dev && S.info);
  const orig = await backupAll();                     // restored at the end
  const savedProfiles = localStorage.getItem("kassai.profiles.v1");
  localStorage.removeItem("kassai.profiles.v1");
  await PROF.apply(FACTORY_PROFILE);                  // start from a known state
  show("profiles"); await until(() => cardFor("Factory defaults"));
  ok("factory profile shown as active on a factory controller", isActive("Factory defaults"));
  const save = async name => { const inp = pg().querySelector("input[type=text]"); inp.value = name;
    [...pg().querySelectorAll("button")].find(b => b.textContent === "Save current as profile").click(); await until(() => cardFor(name)); };
  await save("Tekken"); ok("Tekken saved and active", isActive("Tekken"));
  // make an SF6 setup on the controller
  const m = await GP.read(); m[18] = 21; await GP.write(m);
  await SOCD.write({ enabled: true, horizontal: 1, vertical: 2 });
  await TRAVEL.writeKey(5, { mode: 1, press: 5 }); await HID.commit();
  show("profiles"); await until(() => cardFor("Factory defaults")); await sleep(300);
  ok("nothing active after manual changes", !isActive("Factory defaults") && !isActive("Tekken"));
  await save("SF6"); ok("SF6 saved and active", isActive("SF6"));
  console.log("  SF6 summary: " + cardFor("SF6").querySelector(".note[style]")?.textContent);
  const sf6 = PROF.list().find(p => p.name === "SF6"), tek = PROF.list().find(p => p.name === "Tekken");
  await applyProfile(PROF.all().find(p => p.id === "factory"));
  ok("apply Factory -> controller matches factory", profileMatches(FACTORY_PROFILE, await readFastState()));
  await applyProfile(sf6);
  const st = await readFastState();
  ok("apply SF6 -> controller matches SF6", profileMatches(sf6, st) && st.controllerMap[18] === 21 && st.socd.vertical === 2 && st.travel[5].mode === 1);
  await until(() => cardFor("SF6")); await sleep(300); ok("profiles tab shows SF6 active", isActive("SF6"));
  // header quick switcher
  $("profSel").value = tek.id; $("bProfApply").click(); await sleep(400); await until(() => !$("busy").classList.contains("on"));
  ok("header switcher applies Tekken", profileMatches(tek, await readFastState()));
  ok("header select lists all profiles", [...$("profSel").options].map(o => o.textContent).join("|") === "— choose profile —|Tekken|SF6|Factory defaults");
  ok("profiles persisted in localStorage", JSON.parse(localStorage.getItem("kassai.profiles.v1")).length === 2);
  // put the controller and storage back exactly as they were
  await restoreAll(orig);
  if (savedProfiles) localStorage.setItem("kassai.profiles.v1", savedProfiles); else localStorage.removeItem("kassai.profiles.v1");
  const after = await backupAll();
  ok("controller restored to its pre-test state", ["controllerMap", "socd", "travel", "inputSpeed", "layers", "macros", "dk"].every(k => JSON.stringify(after[k]) === JSON.stringify(orig[k])));
  __done(fails);
})().catch(e => { console.log("EXC " + e.stack); __done(99); });`;
w.eval(html.slice(html.indexOf("<script>") + 8, html.lastIndexOf("</script>")) + "\n" + test);
setTimeout(() => { console.log("TIMEOUT"); nd.close(); process.exit(1); }, 110000);
