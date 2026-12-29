# Devcontainer

Adapted from the `@h-arnold/streonor-s15-webhid` driver repository's
devcontainer so that a browser running **inside** this container can reach the
Streonor S15 (`1500:3005`) over WebHID.

## Contents

- `Dockerfile` — based on `mcr.microsoft.com/devcontainers/javascript-node:26`;
  pins Node `26.15.1` / npm `12.2.3` via nvm (also satisfies the driver
  package's `engines` requirement), and installs Chromium, `usbutils`, the
  Playwright MCP server, and the X11 tooling used for scripted hardware tests
  (`xvfb`, `xdotool`, `x11-utils`, `imagemagick`). Also bakes the WebHID
  policy below into the image.
- `devcontainer.json` — runs the container as **root** (required under
  rootless Docker: container root maps to the host user, while any other
  container user maps to an unmapped sub-uid and loses access to the
  bind-mounted workspace and USB device nodes), bind-mounts the host
  `/dev/bus/usb`, allows the USB character-device major (189) through the
  device cgroup, and runs `--privileged` (which is also what makes the host's
  `/dev/hidraw*` nodes visible inside the container).
- `webhid-policy.json` — Chromium enterprise policy
  (`WebHidAllowDevicesForUrls`) that pre-grants the deck (vendor `5376` =
  `0x1500`, product `12293` = `0x3005`) to the dev-server origin. The
  Dockerfile copies it to `/etc/chromium/policies/managed/webhid-policy.json`.
  See [The Chromium WebHID policy](#the-chromium-webhid-policy).
- `connect-deck.mjs` — repeatable end-to-end connection test: launches headed
  Chromium on a virtual display, clicks the app's connect button, drives the
  native WebHID chooser, and verifies the connection. See
  [Repeatable connection test](#repeatable-connection-test).
- `playwright-mcp.config.json` — Playwright MCP browser config: system
  Chromium at `/usr/bin/chromium`, `--no-sandbox` (mandatory as root),
  headless, with a persistent profile at `/root/.playwright-mcp-profile` so
  granted WebHID permissions survive across sessions. Works out of the box
  with the baked-in policy for headless device enumeration (no config change
  needed — the policy is machine-wide, not per-profile).
- `99-streonor-s15.rules` — **host-side** udev rule (not used inside the
  container) that grants access to the deck's USB and hidraw device nodes.
- `../.mcp.json` — registers the Playwright MCP server with the globally
  installed `playwright-mcp` and the config above.

## Host prerequisites (one-time)

Rootless containers inherit host file permissions, so the deck's USB nodes are
not writable without this rule — Chromium then fails `HIDDevice.open()` with
`NotAllowedError: Failed to open the device`.

```sh
sudo cp .devcontainer/99-streonor-s15.rules /etc/udev/rules.d/
sudo udevadm control --reload-rules
sudo udevadm trigger
```

Then **unplug and replug the deck** and confirm it appears:

```sh
lsusb | grep 1500:3005
```

Both rules in the file matter: Chromium's WebHID opens the deck's
`/dev/hidrawN` node (verified with `fuser /dev/hidraw1` while connected), so
the `hidraw` rule is required; the `usb` rule covers usbfs access for native
tooling. Also stop all other deck owners (vendor software, native drivers,
other browser tabs) before hardware tests — WebHID needs exclusive access.

## Applying these changes

The USB bind mount, device cgroup rule, and baked-in policy only take effect
on a fresh container: run **Dev Containers: Rebuild Container**, then verify
inside the container:

```sh
lsusb | grep 1500:3005
ls /etc/chromium/policies/managed/webhid-policy.json
```

The bind mount is a **live view**: unplugging and replugging the deck shows up
in the container automatically — no container restart needed.

## Browser flows for WebHID

WebHID needs a secure context (`http://localhost:5173` qualifies) and a
Chromium with read/write access to the deck's device nodes. Two constraints
shape every flow:

- `navigator.hid.requestDevice()` (what the app's connect button calls) always
  opens a **native device chooser**. Headless Chromium cannot render it — the
  promise pends forever with no error — so the button flow needs a headed
  browser, real or virtual.
- `navigator.hid.getDevices()` (the driver's `StreonorS15.restore()` path)
  needs no chooser, and the baked-in [policy](#the-chromium-webhid-policy)
  pre-grants the deck to the dev-server origin, so headless enumeration works
  in any profile with no setup.

1. **Host browser.** Open the forwarded
   `http://localhost:5173/simpleSoundboard/` in desktop Chromium on the host.
   The host browser uses the host's own USB access; the container only serves
   the dev server.
2. **In-container, headless (Playwright MCP or scripts).** Launch via the MCP
   server from `.mcp.json` or any script using `/usr/bin/chromium`. The deck
   is enumerable via `navigator.hid.getDevices()` / `StreonorS15.restore()`
   thanks to the policy — but the app's connect **button** still pends forever
   headless, because its chooser cannot render. Use this flow for
   `restore()`-based code, not for testing the button.
3. **In-container, headed on the host desktop.** If the host X socket _and_
   its Xauthority are forwarded into the container, a headed Chromium window
   appears on the host desktop and you click through the chooser once. The
   socket alone is not enough — `xdotool getdisplaygeometry` fails with
   "Authorization required" without the cookie. To enable this, add to
   `runArgs` in `devcontainer.json`:
   ```jsonc
   "--volume", "/tmp/.X11-unix:/tmp/.X11-unix",
   "--env", "DISPLAY",
   "--volume", "${localEnv:HOME}/.Xauthority:/root/.Xauthority:ro"
   ```
4. **In-container, headed on a virtual display (recommended for tests).** No
   host cooperation needed: `connect-deck.mjs` starts Xvfb, drives the whole
   button flow, and verifies the result. See below.

## Repeatable connection test

`connect-deck.mjs` automates flow 4 — the app's connect button, the native
chooser, and verification — so hardware tests can be re-run on demand while
implementing key-to-sound mapping:

```sh
# Terminal 1: dev server (skip if already running)
npm run dev -- --host 0.0.0.0 --port 5173

# Terminal 2: connect and verify
node .devcontainer/connect-deck.mjs
```

Expected output ends with:

```text
page state: {"buttonText":"🟢","buttonTitle":"Stream Deck connected","toast":"Stream Deck connected!","toastShown":true}
hid devices: [{"productName":"HOTSPOTEKUSB HID DEMO","opened":true}]
DECK CONNECTED
```

Exit code `0` means connected and verified; `1` means failure, with
screenshots saved to `/tmp/s15-connect-failure-root.png` (the whole virtual
screen, including the chooser) and `/tmp/s15-connect-failure-page.png`.

What it does:

1. Starts Xvfb on `:99` (1280x900x24) unless the display is already reachable.
2. Launches headed system Chromium via `playwright-core` (a pinned dev
   dependency; `executablePath` is `/usr/bin/chromium`) with a persistent
   profile.
3. Clicks `#connectDeckBtn` through Playwright (real user activation).
4. Waits for the chooser to render by sampling a screen pixel that is white
   only while the chooser's device list is open.
5. Drives the chooser with `xdotool`: clicks the deck row, then **Connect**,
   at offsets from the measured browser-window origin.
6. Polls the page until the button turns 🟢 (or a failure toast appears), then
   reports `navigator.hid.getDevices()` open state.

Environment overrides:

| Variable          | Default                                               | Purpose                                                                                                                                  |
| ----------------- | ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `DECK_URL`        | `http://localhost:5173/simpleSoundboard/?deckDebug=1` | App URL (`?deckDebug=1` enables the app's `[deck]`/`[player]` debug logging)                                                             |
| `DECK_PROFILE`    | `/tmp/s15-connect-profile`                            | Chromium profile dir                                                                                                                     |
| `DECK_DISPLAY`    | `:99`                                                 | X display (started via Xvfb if unreachable)                                                                                              |
| `DECK_HOLD_SEC`   | `0`                                                   | Keep the browser open N seconds after connecting — press deck keys meanwhile; `[deck]`/`[player]` diagnostics log to the browser console |
| `DECK_ROW_XY`     | `340,167`                                             | Chooser device-row offset from the window origin                                                                                         |
| `DECK_CONNECT_XY` | `507,493`                                             | Chooser Connect-button offset from the window origin                                                                                     |

Example — connect, then hold for 60 s while you press keys on the deck:

```sh
DECK_HOLD_SEC=60 node .devcontainer/connect-deck.mjs
```

The default chooser offsets were measured on Chromium 156 with a 1288x851
window on a 1280x900 Xvfb screen. If a Chromium upgrade moves the chooser
layout, the script fails verification and the failure screenshot shows the
chooser: re-measure the row and Connect button centers relative to the browser
window's top-left corner (the script logs the window geometry) and pass them
via `DECK_ROW_XY` / `DECK_CONNECT_XY`.

To verify at the OS level that the browser really holds the deck while a
session is open (e.g. during `DECK_HOLD_SEC`):

```sh
fuser -v /dev/hidraw1 /dev/hidraw2
```

## The Chromium WebHID policy

`webhid-policy.json` grants the deck to the dev-server origin machine-wide:

```json
{
  "WebHidAllowDevicesForUrls": [
    {
      "urls": ["http://localhost:5173", "http://127.0.0.1:5173"],
      "devices": [{ "vendor_id": 5376, "product_id": 12293 }]
    }
  ]
}
```

- Effect: `navigator.hid.getDevices()` returns the deck in **any** Chromium
  profile on this machine, headless included — no chooser, no per-profile
  grant. In the headed chooser the deck additionally shows as "Paired".
- It does **not** suppress the chooser for `requestDevice()` — the app's
  button still asks every time (that is what `connect-deck.mjs` drives).
- The Dockerfile copies it to `/etc/chromium/policies/managed/`; Chromium
  reads every `.json` there at startup. Confirm it is active at
  `chrome://policy`.
- If the dev-server port or origin changes, update `urls` and rebuild the
  container (or edit the installed copy directly for a quick test).
- To revoke the grant: delete `/etc/chromium/policies/managed/webhid-policy.json`
  and restart Chromium. The policy contains no secrets; it only names a USB
  vendor/product pair and a localhost origin.

## Troubleshooting

- **`lsusb` in the container does not list the deck** — check `lsusb` on the
  host first. If the deck is missing there too, it is unplugged or owned by
  another process. If it lists on the host but not in the container, the bind
  mount or device cgroup rule is missing (rebuild the container).
- **Permission denied / `NotAllowedError` when Chromium opens the deck** — the
  host udev rule is missing, or it was installed after the deck was plugged
  in; run `udevadm trigger` and replug. Remember the **hidraw** rule is the
  one WebHID actually uses.
- **Clicking the connect button headless appears to do nothing** — expected:
  `requestDevice()` pends forever because the native chooser cannot render
  headless. Use `connect-deck.mjs` (headed on Xvfb) to test the button, or
  `StreonorS15.restore()` for headless code paths.
- **`connect-deck.mjs` reports "device chooser did not appear"** — the deck is
  unplugged, owned by another process (WebHID needs exclusive access), or
  `requestDevice()` rejected; the failure screenshot shows the browser state.
- **`connect-deck.mjs` reports "connection not confirmed"** — the chooser
  opened but the clicks missed (layout changed after a Chromium upgrade) or
  the deck refused the open. Check `/tmp/s15-connect-failure-root.png`,
  re-measure the offsets (see [Repeatable connection test](#repeatable-connection-test)),
  and confirm with `fuser -v /dev/hidraw1` whether any process holds the deck.
- **Headless `navigator.hid.getDevices()` returns an empty list** — the policy
  is missing or not read: check `ls /etc/chromium/policies/managed/` and
  `chrome://policy`, and rebuild the container after Dockerfile changes.
- **Host-desktop headed flow fails with "Authorization required"** — the X
  socket is forwarded but the Xauthority cookie is not; mount it (flow 3
  above) or use the Xvfb flow instead.
- **Rebuild after changing the Dockerfile** — run **Dev Containers: Rebuild
  Container**. The persistent MCP profile under `/root` does not survive a
  rebuild (the baked-in policy does).
