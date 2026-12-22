"""Kassai X controller-mode map tool (talks to the vendor HID interface, usage page 0xFF00)."""
import sys, json, time, hid

VID, PID = 0x3783, 0x0061
FUNCS = {1:"Up(btn)",2:"Right(btn)",3:"Down(btn)",4:"Left(btn)",5:"Back",6:"X",7:"Y",8:"RB",9:"LB",
         10:"A",11:"B",12:"RT",13:"LT",14:"LS",15:"RS",16:"Start",17:"Guide",18:"Unused",19:"Update",
         21:"Up",22:"Right",23:"Down",24:"Left"}

def open_dev():
    for d in hid.enumerate(VID, PID):
        if d["usage_page"] == 0xFF00:
            h = hid.device(); h.open_path(d["path"]); return h
    sys.exit("Kassai vendor interface not found")

def xfer(h, frame, want=lambda r: True, timeout=0.5):
    h.write(bytes([0]) + bytes(frame).ljust(64, b"\0"))   # report id 0 + 64 bytes
    end = time.time() + timeout
    while time.time() < end:
        r = h.read(65, 50)
        if r and want(r): return list(r)
    raise TimeoutError("no reply")

def read_map(h):
    r = xfer(h, [85, 14, 99, 41 + 128, 0, 0], lambda r: r[0] == 85 and r[3] in (41, 169))
    return r, {k: r[k + 3] for k in range(1, 25)}

def write_map(h, m):
    frame = [85, 24, 109, 41] + [m[k] for k in range(1, 25)]
    return xfer(h, frame, lambda r: r[0] == 85)

if __name__ == "__main__":
    h = open_dev()
    cmd = sys.argv[1] if len(sys.argv) > 1 else "read"
    if cmd == "read":
        raw, m = read_map(h)
        print("raw:", " ".join(f"{b:02x}" for b in raw[:32]))
        for k, v in m.items(): print(f"key {k:2}: {v:3}  {FUNCS.get(v, '?')}")
        if len(sys.argv) > 2: json.dump(m, open(sys.argv[2], "w"), indent=1); print("saved", sys.argv[2])
    elif cmd == "write":          # write <json file of {key: func}>
        m = {int(k): int(v) for k, v in json.load(open(sys.argv[2])).items()}
        print("reply:", " ".join(f"{b:02x}" for b in write_map(h, m)[:32]))
        _, back = read_map(h)
        print("readback matches" if back == m else f"READBACK DIFFERS: {back}")
