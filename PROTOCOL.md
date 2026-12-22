# Varmilo Kassai X (Kassai 01) HID protocol

Reverse engineered from the official web configurator (fk2.varmilo.com, Dec 2026) and verified on
hardware `3783:0061`, firmware 2026120411. Everything in this file was tested on the device, except
where it says otherwise.

## Transport
- Vendor interface: interface 2, usage page `0xFF00`, 64-byte input/output reports, report id 0.
- Frame: `55 n (55+n) cmd payload…`, zero-padded to 64 bytes. `cmd | 0x80` is the read variant.
- Writes are acknowledged with `55 00 55 F2`. Reads reply with the read or write cmd in byte 3
  (keyboard-key reads reply with the key's *action* cmd, 0x20–0x27).
- Commit/persist: `55 01 56 13 F2` (sometimes no reply).

## Device
| What | Frame | Reply |
|---|---|---|
| Hardware id | `55 0C 61 90 01` | bytes 5–9 |
| Firmware | `55 0C 61 90 02` | bytes 5–14 as decimal digits, first 10 chars = yyyymmddNN |
| Pedal | `55 03 58 92 05` | byte 6 (1 = attached) |
| Active keyboard layer | `55 03 58 92 03` / set `55 03 58 12 03 L` | byte 5 |
| Unsolicited layer change | input `55 .. .. 15 L` | |

## Controller (gamepad) map
- Read `55 0E 63 A9 00 00` → byte `k+3` = function of physical key k (1–24).
- Write `55 18 6D 29 f1..f24` (no commit needed).
- Keys: 1–4 direction buttons, 5–15 main buttons, 16–19 top-left function buttons, 21–24 pedal.
- Functions: 1–4 Up/Right/Down/Left (used on keys 1–4), 21–24 Up/Right/Down/Left (used on other keys),
  5 Back, 6 X, 7 Y, 8 RB, 9 LB, 10 A, 11 B, 12 RT, 13 LT, 14 LS, 15 RS, 16 Start, 17 Guide, 18 Unused, 19 Update.
- **Duplicates are accepted by the firmware.** Only the official UI prevents them (its editor can only swap two buttons).

## SOCD
- Read `55 01 56 94 a` (a: 1 = vertical, 2 = horizontal, 3 = enabled flag; 0 means off) → byte 5.
- Set `55 02 57 14 a m`: m 1 Neutral, 2 Left/Up wins, 3 Right/Down wins, 4 first input, 5 last input.
- Off: `55 02 57 14 03 00`. To turn it back on, set both axes.

## Actuation (Hall-effect keys 5–15)
- Switch travel types: read `55 03 58 D3` → byte `4+k` (1 = 1.0 mm, 2 = 1.5 mm, 3 = 2.0 mm);
  write `55 10 65 53 02 00 00 00 00 t5..t15`.
- Per key: read `55 02 57 D1 k` → `[5]=mode [6]=press [7]=release [8]=speed [9]=rt` (0.1 mm units).
  Write `55 06 5B 51 k mode b6 b7 b8 b9` (no ack), then commit.
  - mode 1: `press press 0 0`; mode 2: `press release 0 0`; mode 3 (RT): `press press rt rt`;
    mode 4: `0 release speed 0`. rt is 2–8 (2–5 on 1.0 mm switches); speed is 2–8.
- Factory reset: `55 02 57 11 05` + commit.
- Keyboard input speed S1–S5: read `55 03 58 96 01` → byte 5; write `55 03 58 16 01 s`.
- Live travel stream: `55 03 58 12 04 01` (off with `…04 00`). Events arrive as `[3]=0x12 [5]=key [7]=depth`.

## Keyboard mode (layers M1–M5)
- Select the layer first (`55 03 58 12 03 L`), then read/write keys 1–24 on it.
- Read `55 01 56 A0 k`. Writes (all followed by commit):
  - key `55 02 57 20 k 01 usage`; none = usage 0
  - FN `55 02 57 20 k 03 00`. The official tool writes it twice, with `55 03 58 12 01 02` / `…01 01` around it.
  - consumer `55 02 57 22 k code` (1 Vol+, 2 Vol−, 3 Mute, 4 Mail, 6 Play/Pause, 7 Next, 8 Prev, 9 My Computer, 10 Calc, 11 Media, 13/14 Brightness ±)
  - mouse button `55 02 57 25 k b` (1 L, 2 R, 4 M); mouse move `55 02 57 25 k 0 x y` (x/y = 20 or 235)
  - macro `55 02 57 24 k 03 n`; DK slot `55 02 57 27 k n`; combo `55 04 59 23 k mods usage`
- Layer name: read `55 18 6D A8 L` (10 UTF-16BE chars from byte 5); write `55 18 6D 28 L chars…` + commit.
- Factory reset (all layers): `55 02 57 11 04` + commit.

## Macros M1–M14
- Read chunk q = 1..10: `55 02 57 C0 n q` → 56 bytes from byte 6.
- Write chunks `55 58 AD 40 n q data56…`, then terminator `55 0A 5F 40 n 0A` (≤ 504 bytes), or resend chunk 10
  (505–508 bytes). **The firmware keeps at most 508 bytes**, even though the official UI allows 512.
- 4-byte records: `[1 key|5 consumer|3 mouse, 01 down/81 up, code, flag]` (flag 3 = tap pair, 5 = typed text),
  `[02 lo hi 00]` delay ms, `[06 minlo maxlo maxhi<<4|minhi]` random delay, `[04 x y 00]` mouse move. Empty = `FF FF FF FF`.

## Dynamic keystroke DK1–DK14
- Read `55 02 57 D2 n`; write `55 24 79 52 n s1 e1 s2 e2 s3 e3 s4 e4 act1..act4` + commit.
- Each action is 6 bytes: key `20 00 01 usage 00 00`, consumer `22 00 code 00 00 00`, mouse button `25 00 b 00 00 00`.
- Mouse moves are **not** stored correctly by the firmware (the values come back corrupted).
- What the window bytes mean was inferred from the official tool, not measured.

## Key test (matrix)
- Enable `55 03 58 12 02 01`, disable `…02 00`, then restore the layer.
- Events: `[3]=action cmd [4]=key [9]=2 down / 1 up`.

## Factory reset
- `55 02 57 11 02` (acknowledged with `55 00 55 F2`, no commit needed) resets everything. Verified for:
  controller map, SOCD, actuation, input speed, keyboard layers and names, macros, DK slots and key-disable.
- Narrower resets: `55 02 57 11 04` keyboard layers, `55 02 57 11 05` actuation (each followed by commit).

## Key disable (not in the UI)
- Read `55 01 56 AB` → bytes 4–27; write `55 13 68 2B b1..b24`.
- Factory reset sets every key to `01`, which confirms that `01` means enabled. The 00/FF mix seen before the
  reset was uninitialised memory. `00` = disabled is taken from the official UI and hasn't been tested on hardware.

## HA10 family (from the official configurator's code; untested on hardware)
Products: HA10 `0x44`, HA10 left-handed `0x53`, HA10+ `0x74` (same vendor id `0x3783`). The official tool uses separate
"HA10…" page components that send the same commands as the Kassai ("LDH…") pages, except:
- **Keys:** main keys 1–18 (HA10+: 1–19), function keys 19–22 (HA10+: 20–23, defaults Tab/ESC/Win+G/Right in keyboard mode),
  pedal/extra keys 24–27 (HA10+: 25–28). Key 23 (HA10+: 24) is not used.
- **Actuation:** every main key is Hall-effect. Travel types: read `55 03 58 D3` → byte `4+k` per key; write
  `55 10 65 53 02 t1..t19` (one byte per key 1–19; the Kassai frame is the same layout with keys 1–4 = 0 and 15 keys).
- **Controller map:** read `55 1B 70 A9 00 00` → byte `k+3` per slot; write `55 1B 70 29 s1..s28`.
  Function codes (HA10 / HA10+ offset by one from 19 on): 2 Back, 4 Left (left-handed: Right), 5 Down, 6 Right (left-handed: Left),
  7 X, 8 Y, 9 RB, 10 LB, 11 A, 12 B, 13 RT, 14 LT, 15 LS (left-handed: RS), 16 Up, 17 RS (left-handed: LS),
  19 Start, 20 Guide, 21 Unused, 22 Update, 24–27 Up/Right/Down/Left (pedal). Codes 1, 3, 18 (and 19 on the HA10+) have no label.
- SOCD, keyboard layers (`A0`/`20`–`27`, names `A8`/`28`), macros (`C0`/`40`), DK (`D2`/`52`), input speed, live travel,
  key test, device info and factory reset (`55 02 57 11 02`) use the same frames as the Kassai.
