// Runs the protocol half of kassai-offline.html in Node with node-hid standing in for WebHID.
const fs = require("fs"), NodeHID = require("node-hid");
const html = fs.readFileSync(process.argv[2], "utf8");
let js = html.slice(html.indexOf("<script>") + 8, html.indexOf("/* =========================== UI helpers"));
const bk = html.slice(html.indexOf("/* =========================== Backup / restore all"), html.indexOf("/* =========================== Connect"));
const info = NodeHID.devices(0x3783, 0x0061).find(d => d.usagePage === 0xff00);
const dev = new NodeHID.HID(info.path);
const listeners = [];
const webhid = { productName: "Kassai", productId: 0x61, opened: true,
  sendReport: async (id, buf) => { dev.write([id, ...buf]); },
  addEventListener: (t, fn) => listeners.push(fn) };
dev.on("data", d => { const u = new Uint8Array(d); listeners.forEach(f => f({ data: { buffer: u.buffer } })); });
global.document = { getElementById: () => ({ textContent: "", scrollTop: 0 }) };
const ctx = `${js}\n${bk}\nmodule.exports={HID,GP,SOCD,TRAVEL,KB,DK,MACRO,backupAll,restoreAll,S,actName};`;
const m = { exports: {} }; new Function("module", "require", ctx)(m, require);
const api = m.exports; api.HID.dev = webhid; webhid.addEventListener("inputreport", api.HID.onReport);
api.close = () => dev.close();
module.exports = api;
