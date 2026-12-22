# Kassai X Offline Configurator

An offline configurator for the **Varmilo Kassai X / Kassai 01** leverless controller (USB `3783:0061`).
It's a single HTML file that talks to the controller over WebHID. It needs no internet, no install
and no account, and can do everything the official web tool (fk2.varmilo.com) does, plus a few things
the official tool doesn't allow.

**Supported models**

| Model | USB product id | Status |
|---|---|---|
| Kassai X / Kassai 01 | `0x61` | Tested on real hardware |
| HA10 | `0x44` | **Experimental**: untested |
| HA10 left-handed | `0x53` | **Experimental**: untested |
| HA10+ | `0x74` | **Experimental**: untested |
| Kassai (`0x40`) | `0x40` | **Experimental**: untested |

Other Varmilo devices (keyboards, foot pedals) share the vendor id but are refused, and nothing is sent to them.

> [!WARNING]
> **Disclaimer: use at your own risk.** This is an unofficial, community-made tool, not affiliated with or endorsed by Varmilo. It was built by reverse-engineering the controller's protocol and is provided "as is", without warranty of any kind. The author is **not responsible** for any damage, data loss, bricked or malfunctioning controllers, voided warranties, or any other consequence of using it. By using this software you accept full responsibility. Take a backup first (see below).

## What it can do

| Tab | Features |
|---|---|
| **Device** | Model, firmware version, pedal detection. **Factory reset**, with an optional backup first. |
| **Profiles** | Named setups (e.g. *Tekken*, *SF6*) you can switch in one click, from the tab or the top-bar switcher. Shows which profile is on the controller now. |
| **Controller map** | Remap the buttons used in controller (console) mode, **including duplicates** (e.g. two buttons sending Up). Xbox or PlayStation labels. Export/import. |
| **SOCD** | Left+Right and Up+Down resolution: Neutral, either direction wins, first input wins, last input wins, or off. |
| **Actuation** | For Hall-effect buttons (5–15 on the Kassai, every main key on the HA10): Mode 1 fixed point, Mode 2 separate press/release, Mode 3 Rapid Trigger, Mode 4 speed RT. Switch travel (1.0/1.5/2.0 mm), keyboard input speed S1–S5, live travel view, actuation reset. |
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

## Android app (experimental)

Chrome on Android can't talk to the controller (no WebHID), so there is a small app that runs the same configurator with Android's USB support underneath.

1. Download `kassai-configurator.apk` from the [latest release](https://github.com/Arajinzz/kassai-offline-configurator/releases/latest) on the phone and install it (allow installing from your browser or file manager when asked).
2. Put the Kassai in **keyboard mode** and plug it into the phone (USB-C to USB-C cable or an OTG adapter).
3. Open the app, tap **Connect** and allow USB access. Everything works as on the PC, including profiles.

Profiles saved in the app stay in the app; use **Export all profiles** on the PC and **Import** in the app to move them over. Exported files go to *Downloads/Kassai*. iPhones can't do this at all (iOS doesn't allow USB HID access).

## HA10 / HA10+ (experimental)

The HA10 family is handled by the same official configurator as the Kassai, and its code shows the same protocol: the same commands for SOCD, actuation, keyboard layers, macros, DK, key test, backup and factory reset. The differences are known from that code and handled here:
- a different button layout and numbering (main keys 1–18, or 1–19 on the HA10+), drawn from the official layout files;
- every main key is Hall-effect, so every key has actuation and Rapid Trigger settings;
- a longer controller-map frame (`55 1B 70 29`, 28 slots) and its own function codes (mirrored on the left-handed model).

None of it has been tested on a real HA10, which is why it's marked experimental:
- Reading settings works as on the Kassai and is safe.
- The **first time** a setting is written, the page asks you to confirm and **saves a full backup file first**.
- Backups, profiles and exported maps/layers are tied to the model, and a file from another model is refused.
- If something ends up wrong, use **Restore all** with the safety backup, or **Factory reset** on the Device tab (the same firmware command the official tool uses).

If you own one, feedback is very welcome: open an issue saying what worked and what didn't.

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

**Profiles (Tekken, SF6, …)**
1. Set up the controller for a game (controller map, SOCD, actuation).
2. Profiles → type a name → **Save current as profile**. By default a profile holds the controller map, SOCD and actuation; tick *Keyboard mode* to include layers, macros and DK as well.
3. To switch, use **Apply to controller** on a profile, or the **Profile** picker and **Apply** in the top bar. It takes a few seconds; the setup is then stored on the controller and works in controller mode and on consoles.
4. The profile currently on the controller gets a green "on the controller now" mark. If your current settings aren't saved in any profile, you're warned before they're overwritten.
5. Profiles are saved in your browser. Use **Export all profiles** to back them up or share them, and **Import** to load them (a full backup file can be imported as a profile too).

Switch travel (1.0/1.5/2.0 mm) is never part of a profile, because it describes the physical buttons installed.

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
android/                Android app (WebView + USB host bridge), built by .github/workflows/android.yml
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
npm run test:profiles # backs up, saves/applies test profiles, then restores the controller
```

## Disclaimer

This software is provided "as is", without warranty of any kind, express or implied. It is not affiliated with, endorsed by or supported by Varmilo. The protocol was reverse-engineered, so some behaviour may be wrong or may change with firmware updates. In no event shall the author be liable for any claim, damages or other liability, including a bricked or damaged controller, lost settings or a voided warranty, arising from the use of this software. Use it at your own risk.
