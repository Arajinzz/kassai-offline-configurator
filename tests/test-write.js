const api = require("./harness.js");
const { KB, DK, MACRO, TRAVEL, SOCD, HID } = api;
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
let fails = 0; const check = (name, got, want) => { const ok = eq(got, want); if (!ok) fails++; console.log(ok ? "PASS" : "FAIL", name, ok ? "" : `\n   got  ${JSON.stringify(got)}\n   want ${JSON.stringify(want)}`); };
(async () => {
  // Back up the live controller first; everything is restored to exactly this state at the end.
  const orig = await api.backupAll();
  if (process.argv[3]) require("fs").writeFileSync(process.argv[3], JSON.stringify(orig, null, 1));
  // macro
  const steps = [{ op: "tap", kind: "key", code: 4 }, { op: "delay", ms: 300 }, { op: "text", text: "Hi!" }, { op: "rdelay", min: 20, max: 700 },
                 { op: "down", kind: "key", code: 225 }, { op: "up", kind: "key", code: 225 }, { op: "tap", kind: "consumer", code: 3 }, { op: "tap", kind: "mouse", code: 1 }, { op: "move", dir: "left" }];
  await MACRO.writeRaw(14, MACRO.encode(steps));
  check("macro M14 round trip", MACRO.decode(await MACRO.readRaw(14)), steps);
  // long macro (>504 bytes path)
  const long = Array.from({ length: 63 }, (_, i) => ({ op: "tap", kind: "key", code: 4 + (i % 26) }));  // 63*8 = 504 bytes
  long.push({ op: "delay", ms: 5 });                                                               // 508 bytes = firmware maximum
  await MACRO.writeRaw(14, MACRO.encode(long));
  check("macro M14 508-byte round trip", MACRO.decode(await MACRO.readRaw(14)), long);
  // DK
  const dk = [{ start: 3, end: 12, act: { t: "key", code: 30 } }, { start: 5, end: 9, act: { t: "consumer", code: 3 } },
              { start: 7, end: 14, act: { t: "mouse", code: 2 } }, { start: 1, end: 15, act: { t: "key", code: 31 } }]  // mouse moves are not supported in DK by the firmware;
  await DK.write(14, dk); check("DK14 round trip", await DK.read(14), dk);
  // keyboard actions on layer M5 key 15
  const startLayer = await KB.getLayer();
  await KB.setLayer(5);
  for (const a of [{ t: "combo", mods: 3, code: 4 }, { t: "consumer", code: 6 }, { t: "mouse", code: 4 }, { t: "move", dir: "up" }, { t: "move", dir: "right" },
                   { t: "macro", n: 14 }, { t: "dk", n: 14 }, { t: "none" }, { t: "key", code: 8 }]) {
    await KB.writeKey(15, a); check("M5 key15 " + api.actName(a), await KB.readKey(15), a);
  }
  await KB.writeName(5, "Test-Ñ5"); check("layer M5 name", await KB.readName(5), "Test-Ñ5");
  await KB.setLayer(startLayer);
  // travel modes on key 15
  for (const s of [{ mode: 1, press: 7 }, { mode: 2, press: 5, release: 9 }, { mode: 4, release: 6, speed: 5 }, { mode: 3, press: 4, rt: 6 }]) {
    await TRAVEL.writeKey(15, s); await HID.commit();
    const r = await TRAVEL.readKey(15), e = TRAVEL.encode(s);
    check("travel key15 mode " + s.mode, [r.mode, r.press, r.release, r.speed, r.rt], e);
  }
  // SOCD
  for (const s of [{ enabled: true, horizontal: 2, vertical: 5 }, { enabled: false }, { enabled: true, horizontal: 1, vertical: 1 }]) {
    await SOCD.write(s); const r = await SOCD.read();
    check("SOCD " + JSON.stringify(s), s.enabled ? r : { enabled: r.enabled }, s.enabled ? { vertical: s.vertical, horizontal: s.horizontal, enabled: true } : { enabled: false });
  }
  // restore everything from the original backup and verify by taking a new backup
  await api.restoreAll(orig);
  const after = await api.backupAll();
  for (const k of ["controllerMap", "socd", "travelTypes", "travel", "inputSpeed", "layers", "macros", "dk", "activeLayer"]) check("restore " + k, after[k], orig[k]);
  console.log(fails ? `${fails} FAILURES` : "ALL PASSED");
  api.close();
})().catch(e => { console.error("FAIL", e); api.close(); process.exit(1); });
