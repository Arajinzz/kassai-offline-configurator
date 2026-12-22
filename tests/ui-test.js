const fs = require("fs"), { JSDOM } = require("jsdom"), NodeHID = require("node-hid");
const html = fs.readFileSync(process.argv[2], "utf8");
const info = NodeHID.devices(0x3783, 0x0061).find(d => d.usagePage === 0xff00);
const nd = new NodeHID.HID(info.path); const ls = [];
const dev = { vendorId: 0x3783, productId: 0x61, productName: "Kassai X", opened: true, collections: [{ usagePage: 0xff00 }],
  open: async () => {}, sendReport: async (id, b) => nd.write([id, ...b]), addEventListener: (t, f) => ls.push(f) };
nd.on("data", d => { const u = new Uint8Array(d); ls.forEach(f => f({ data: { buffer: u.buffer } })); });
const dom = new JSDOM(html, { runScripts: "outside-only", pretendToBeVisual: true });
const w = dom.window, errors = [];
w.addEventListener("error", e => errors.push("window error: " + e.message));
w.navigator.hid = { getDevices: async () => [dev], requestDevice: async () => [dev], addEventListener: () => {} };
w.alert = m => errors.push("alert: " + m); w.confirm = () => true; w.URL.createObjectURL = () => "blob:x";
const src = html.slice(html.indexOf("<script>") + 8, html.lastIndexOf("</script>"));
w.eval(src);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const $ = s => w.document.querySelector(s), $$ = s => [...w.document.querySelectorAll(s)];
(async () => {
  await sleep(1500);
  console.log("status:", $("#status").textContent);
  for (const btn of $$("nav button")) {
    btn.click(); await sleep(2500);
    const pg = $(".page.on"); const keys = pg.querySelectorAll(".key").length;
    const warn = [...pg.querySelectorAll(".warn")].map(e => e.textContent);
    console.log(`tab ${btn.textContent.padEnd(18)} keys=${keys} text="${pg.textContent.replace(/\s+/g, " ").slice(0, 110)}"`, warn.length ? "WARN " + warn : "");
    if (btn.textContent === "Keyboard mode") { pg.querySelector('.key[data-key="5"]').click(); await sleep(200); console.log("   kb editor:", pg.querySelector(".card h2:nth-of-type(2)")?.textContent); }
    if (btn.textContent === "Controller map") { pg.querySelector('.key[data-key="9"]').click(); await sleep(200); console.log("   gp picker buttons:", pg.querySelectorAll(".grid3 button").length); }
    if (btn.textContent === "Actuation") { pg.querySelector('.key[data-key="6"]').click(); await sleep(200); console.log("   travel editor:", pg.querySelector(".card h2")?.textContent, "| mode:", pg.querySelector(".card select")?.value); }
  }
  $$("nav button")[0].click(); await sleep(1500);
  console.log("log tail:\n" + $("#log").textContent.split("\n").slice(-8).join("\n"));
  console.log(errors.length ? "ERRORS:\n" + errors.join("\n") : "no errors");
  nd.close(); process.exit(0);
})();
