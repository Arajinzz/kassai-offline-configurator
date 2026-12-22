// Minimal navigator.hid for the Android app: forwards WebHID calls from kassai-offline.html to the
// app's USB host bridge (window.KassaiUsb, see MainActivity.kt). Loaded before the page's own script.
(function () {
  "use strict";
  if (navigator.hid || !window.KassaiUsb) return;
  const B = window.KassaiUsb;
  const devs = new Map();                       // usb device name -> HIDDevice-like object
  const hidListeners = { connect: [], disconnect: [] };
  const permWaiters = {};

  const b64e = u8 => { let s = ""; for (let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]); return btoa(s); };
  const b64d = s => { const t = atob(s), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return u; };
  const list = () => { try { return JSON.parse(B.list()); } catch (e) { return []; } };

  function wrap(info) {
    let d = devs.get(info.id);
    if (d) return d;
    const listeners = new Set();
    d = {
      vendorId: info.vendorId,
      productId: info.productId,
      productName: info.productName,
      opened: false,
      collections: info.usagePages.map(u => ({ usagePage: u, usage: u, inputReports: [], outputReports: [], featureReports: [] })),
      oninputreport: null,
      async open() {
        if (d.opened) return;
        const err = B.open(info.id);
        if (err) throw new DOMException(err, "NotAllowedError");
        d.opened = true;
      },
      async close() { B.close(info.id); d.opened = false; },
      async forget() { await d.close(); devs.delete(info.id); },
      async sendReport(reportId, data) {
        const u8 = data instanceof Uint8Array ? data : new Uint8Array(data.buffer ? data.buffer : data);
        const err = B.send(info.id, reportId | 0, b64e(u8));
        if (err) throw new DOMException(err, "NetworkError");
      },
      async sendFeatureReport() { throw new DOMException("Feature reports are not supported", "NotSupportedError"); },
      async receiveFeatureReport() { throw new DOMException("Feature reports are not supported", "NotSupportedError"); },
      addEventListener(type, fn) { if (type === "inputreport") listeners.add(fn); },
      removeEventListener(type, fn) { listeners.delete(fn); },
      _emit(u8) {
        const ev = { data: new DataView(u8.buffer), reportId: 0, device: d };
        listeners.forEach(fn => { try { fn(ev); } catch (e) { console.error(e); } });
        if (typeof d.oninputreport === "function") d.oninputreport(ev);
      },
    };
    devs.set(info.id, d);
    return d;
  }

  const matches = (info, filters) => !filters || !filters.length || filters.some(f =>
    (f.vendorId == null || f.vendorId === info.vendorId) &&
    (f.productId == null || f.productId === info.productId) &&
    (f.usagePage == null || info.usagePages.includes(f.usagePage)));

  const hid = {
    async getDevices() { return list().filter(i => i.permitted).map(wrap); },
    async requestDevice(options) {
      const found = list().filter(i => matches(i, options && options.filters));
      if (!found.length) {
        alert("No Kassai found over USB.\n\nPut the controller in keyboard mode and plug it into the phone (USB-C cable or OTG adapter), then tap Connect again.");
        return [];
      }
      const info = found[0];
      if (!info.permitted) {
        const ok = await new Promise(resolve => { permWaiters[info.id] = resolve; B.requestPermission(info.id); });
        if (!ok) return [];
      }
      return [wrap(info)];
    },
    addEventListener(type, fn) { (hidListeners[type] = hidListeners[type] || []).push(fn); },
    removeEventListener(type, fn) { const a = hidListeners[type] || []; const i = a.indexOf(fn); if (i >= 0) a.splice(i, 1); },
  };

  // Called from MainActivity
  window.__kassaiUsb = {
    onPermission(id, ok) { const w = permWaiters[id]; delete permWaiters[id]; if (w) w(!!ok); },
    onInput(id, s) { const d = devs.get(id); if (d) d._emit(b64d(s)); },
    onDetach(id) {
      const d = devs.get(id); if (!d) return;
      d.opened = false; devs.delete(id);
      (hidListeners.disconnect || []).forEach(fn => fn({ device: d }));
    },
    onAttach() {
      for (const i of list()) {
        if (!i.permitted || devs.has(i.id)) continue;
        const d = wrap(i);
        (hidListeners.connect || []).forEach(fn => fn({ device: d }));
      }
    },
  };

  Object.defineProperty(navigator, "hid", { value: hid, configurable: true });

  // The WebView cannot download blob: links, so exported files are handed to the app (saved in Downloads/Kassai).
  const nativeClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (this.download && this.href && this.href.startsWith("blob:")) {
      const name = this.download;
      fetch(this.href).then(r => r.text()).then(t => B.saveFile(name, t));
      return;
    }
    return nativeClick.call(this);
  };
})();
