# Kassai X Offline Configurator

An offline configurator for the **Varmilo Kassai X / Kassai 01** leverless controller (USB `3783:0061`).
It's a single HTML file that talks to the controller over WebHID. It needs no internet, no install
and no account, and can do everything the official web tool (fk2.varmilo.com) does, plus a few things
the official tool doesn't allow.

> Unofficial project, not affiliated with Varmilo. Use at your own risk, and take a backup first (see below).

## What it can do

| Tab | Features |
|---|---|
| **Device** | Model, firmware version, pedal detection. **Factory reset**, with an optional backup first. |
| **Controller map** | Remap the buttons used in controller (console) mode, **including duplicates** (e.g. two buttons sending Up). Xbox or PlayStation labels. Export/import. |
| **SOCD** | Left+Right and Up+Down resolution: Neutral, either direction wins, first input wins, last input wins, or off. |
| **Actuation** | For Hall-effect buttons 5–15: Mode 1 fixed point, Mode 2 separate press/release, Mode 3 Rapid Trigger, Mode 4 speed RT. Switch travel (1.0/1.5/2.0 mm), keyboard input speed S1–S5, live travel view, actuation reset. |
| **Keyboard mode** | Layers M1–M5 (renameable). Each button can send a key, combo, media key, mouse button or move, macro, dynamic keystroke or FN. Layer export/import, keyboard reset. |
| **Macros** | M1–M14 step editor: tap/press/release, delay, random delay, typed text, mouse moves (max 508 bytes each). |
| **Dynamic keystroke** | DK1–DK14: up to 4 actions per button depending on press depth. |
| **Input test** | Shows what a game sees in controller mode (buttons, resolved direction, press log with timestamps). Works without connecting. |
| **Key test** | Lights up physical buttons with their key numbers, in keyboard mode. |
| **Backup all / Restore all** | Every setting in one JSON file. |

## Quick start

1. Put the Kassai in **keyboard mode** and plug it in. You can only configure it in this mode (see below).
2. Open `kassai-offline.html` in **Chrome or Edge**. Firefox and Safari don't support WebHID.
3. Click **Connect**, choose *Kassai 01 / Kassai X*, then **Connect**. After that, the page reconnects automatically.
4. Click **Backup all…** and keep the file safe.

If the Connect dialog shows nothing when the page is opened from disk, serve it locally (it still runs offline):

```
cd path\to\this\repo
python -m http.server 8000 --bind 127.0.0.1
```

Then open http://127.0.0.1:8000/kassai-offline.html.

## Keyboard mode vs controller mode

- **Configuring needs keyboard mode.** In controller mode the Kassai presents itself as an Xbox 360 controller
  (`0C12:08F1`, the console interface board). That mode has no configuration channel, for either this tool or
  the official one.
- **Settings carry over.** Everything is stored on the controller, so the controller map, SOCD and actuation set in
  keyboard mode also apply in controller mode, on PC and on consoles.
- Typical workflow: change settings in keyboard mode, switch to controller mode, and check them in the
  **Input test** tab (press a button once so the browser detects the gamepad).
- Keyboard-mode layers, macros and dynamic keystrokes only apply in keyboard mode.

## How-tos

**Two buttons on the same direction (e.g. an extra Up)**
Controller map → click the button → pick *Up* → **Write to device**. An orange outline means the change isn't saved yet.

**Tournament-style SOCD**
SOCD → Left+Right = *Neutral*, Up+Down = *Up wins* (or *Neutral*, depending on the ruleset). Changes apply immediately.

**Rapid Trigger**
Actuation → click buttons (or *Select all*) → Mode 3 → set the initial actuation and RT sensitivity → **Save to selected**.
Turn on *Live travel view* to see how deep each button is pressed. Leaving the tab turns it off again.

**Swapped in buttons with a different travel**
Actuation → select those buttons → choose 1.0 / 1.5 / 2.0 mm under *Installed switch travel*.

**Macro on a button**
Macros → pick M1–M14 → add steps → **Save macro**. Then Keyboard mode → click a button → action type *Macro* → Apply.

**Undo everything**
Device → **Back up, then factory reset…**, or **Restore all…** with an earlier backup.

## Known limits

- Macros hold at most **508 bytes**. The official UI allows 512, but the firmware drops the last 4.
- Dynamic keystroke slots can't store **mouse moves**; the firmware corrupts them, so the option is hidden.
- **Key disable** (for blind plugs) isn't in the UI: only "enabled" has been confirmed on hardware.
- **Firmware updates** aren't handled. Use Varmilo's flasher.
- The button positions on screen are approximate. Use *Key test* to confirm which number is which button.

## Repository layout

```
kassai-offline.html     the app (open this)
PROTOCOL.md             reverse-engineered HID protocol
tools/kassai.py         small CLI for the controller map (pip install hidapi)
tools/factory-defaults.json   full backup of a factory-fresh unit (usable with "Restore all")
tests/                  hardware-in-the-loop tests (Node + node-hid + jsdom)
```

## Tests

The tests drive the real controller (plugged in, keyboard mode) through the same code the page uses.

```
cd tests
npm install
npm run backup       # read-only full backup to tools/full-backup-latest.json
npm run test:write   # backs up, writes test values to unused slots, then restores and verifies
npm run test:ui      # opens every tab in a headless DOM against the controller
npm run test:pad     # input-test tab with a simulated gamepad (no hardware needed)
```
