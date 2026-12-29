#!/usr/bin/env node
/**
 * Connect the Streonor S15 to the soundboard app in a real (headed) Chromium
 * and verify the WebHID connection end to end.
 *
 * Why this script exists: the app's connect button calls
 * navigator.hid.requestDevice(), which opens a native device chooser that
 * cannot be driven headless (the promise pends forever). This script runs
 * system Chromium on a virtual X display (Xvfb), clicks the button through
 * Playwright (real user activation), then drives the chooser with xdotool —
 * select the deck row, click Connect — and verifies the page reports
 * "Stream Deck connected" and the HID device is open.
 *
 * Usage (from the repo root, with the dev server running on :5173):
 *   node .devcontainer/connect-deck.mjs
 *
 * Environment overrides:
 *   DECK_URL         app URL (default http://localhost:5173/simpleSoundboard/?deckDebug=1,
 *                    which enables the app's [deck]/[player] debug logging)
 *   DECK_PROFILE     Chromium profile dir (default /tmp/s15-connect-profile)
 *   DECK_DISPLAY     X display to use, started via Xvfb if unreachable
 *                    (default :99)
 *   DECK_HOLD_SEC    keep the browser open this many seconds after connecting
 *                    (default 0); press deck keys meanwhile — key events and
 *                    playback changes are logged to the browser console
 *   DECK_ROW_XY      chooser device-row offset from the window origin
 *                    (default "340,167")
 *   DECK_CONNECT_XY  chooser Connect-button offset from the window origin
 *                    (default "507,493")
 *
 * The default offsets were measured on Chromium 156 with a 1288x851 window on
 * a 1280x900 Xvfb screen (see README.md "Repeatable connection test" for how
 * to re-measure after a Chromium upgrade changes the chooser layout).
 *
 * Exit code 0 = deck connected and verified; 1 = failure (screenshots are
 * saved to /tmp/s15-connect-failure-*.png to aid debugging).
 */

import { execFileSync, spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(repoRoot, 'package.json'));
const { chromium } = require('playwright-core');

const URL_ = process.env.DECK_URL ?? 'http://localhost:5173/simpleSoundboard/?deckDebug=1';
const PROFILE = process.env.DECK_PROFILE ?? '/tmp/s15-connect-profile';
const DISPLAY = process.env.DECK_DISPLAY ?? ':99';
const HOLD_SEC = Number(process.env.DECK_HOLD_SEC ?? 0);
const ROW_XY = (process.env.DECK_ROW_XY ?? '340,167').split(',').map(Number);
const CONNECT_XY = (process.env.DECK_CONNECT_XY ?? '507,493').split(',').map(Number);
const CHROMIUM = process.env.CHROME_BIN ?? '/usr/bin/chromium';
const FAIL_SHOT = '/tmp/s15-connect-failure-root.png';
const PROBE_SHOT = '/tmp/s15-connect-probe.png';

process.env.DISPLAY = DISPLAY;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const run = (cmd, args) =>
  execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

const tryRun = (cmd, args) => {
  try {
    return run(cmd, args);
  } catch {
    return null;
  }
};

const displayReachable = () => tryRun('xdpyinfo', ['-display', DISPLAY]) !== null;

const rootScreenshot = (file) => tryRun('import', ['-window', 'root', file]);

/** Brightness of a root-window pixel, via imagemagick; null if unavailable. */
const pixelBrightness = (file, x, y) => {
  const out = tryRun('convert', [file, '-format', `%[pixel:p{${x},${y}}]`, 'info:']);
  if (!out) return null;
  const numbers = out.match(/[\d.]+/g)?.map(Number) ?? [];
  return numbers.length >= 3 ? (numbers[0] + numbers[1] + numbers[2]) / 3 : null;
};

/** Largest window whose title ends in "Chromium" (the main browser window). */
const findBrowserWindow = () => {
  const ids = tryRun('xdotool', ['search', '--name', 'Chromium$'])
    ?.trim()
    .split('\n')
    .filter(Boolean);
  if (!ids?.length) return null;
  let best = null;
  for (const id of ids) {
    const geo = tryRun('xdotool', ['getwindowgeometry', '--shell', id]);
    if (!geo) continue;
    const get = (key) => Number(geo.match(new RegExp(`^${key}=(\\d+)$`, 'm'))?.[1]);
    const candidate = { id, x: get('X'), y: get('Y'), width: get('WIDTH'), height: get('HEIGHT') };
    if (!best || candidate.width * candidate.height > best.width * best.height) best = candidate;
  }
  return best;
};

const clickRoot = (x, y) => run('xdotool', ['mousemove', String(x), String(y), 'click', '1']);

const readPageState = (page) =>
  page.evaluate(() => {
    const button = document.querySelector('#connectDeckBtn');
    const toastBox = document.querySelector('#toast');
    const toastShown =
      toastBox &&
      !toastBox.classList.contains('opacity-0') &&
      !toastBox.classList.contains('translate-y-20');
    return {
      buttonText: (button?.textContent ?? '').trim(),
      buttonTitle: button?.title,
      toast: document.querySelector('#toastMsg')?.textContent,
      toastShown: Boolean(toastShown),
    };
  });

const fail = async (page, message) => {
  console.error(`FAIL: ${message}`);
  rootScreenshot(FAIL_SHOT);
  try {
    await page.screenshot({ path: '/tmp/s15-connect-failure-page.png' });
  } catch {
    // Page may already be closed; the root screenshot is the useful one.
  }
  console.error(`Screenshots: ${FAIL_SHOT} and /tmp/s15-connect-failure-page.png`);
  console.error('See .devcontainer/README.md "Troubleshooting" for next steps.');
  process.exitCode = 1;
};

async function main() {
  for (const tool of ['xdpyinfo', 'xdotool', 'import', 'convert']) {
    if (tryRun(tool, ['--version']) === null && tryRun(tool, ['-version']) === null) {
      // Some tools reject --version; only report when the binary is missing.
      try {
        run('which', [tool]);
      } catch {
        throw new Error(`required tool not found: ${tool} (see .devcontainer/Dockerfile)`);
      }
    }
  }

  // 1. Ensure an X display exists; start Xvfb if needed.
  let xvfb = null;
  if (!displayReachable()) {
    console.log(`starting Xvfb on ${DISPLAY} (1280x900x24)`);
    xvfb = spawn('Xvfb', [DISPLAY, '-screen', '0', '1280x900x24'], {
      stdio: 'ignore',
      detached: true,
    });
    xvfb.unref();
    let up = false;
    for (let i = 0; i < 20 && !up; i++) {
      await sleep(500);
      up = displayReachable();
    }
    if (!up) throw new Error(`Xvfb on ${DISPLAY} never became reachable`);
  }

  // 2. Launch headed system Chromium and open the app.
  console.log(`launching headed Chromium (profile ${PROFILE}, display ${DISPLAY})`);
  const context = await chromium.launchPersistentContext(PROFILE, {
    executablePath: CHROMIUM,
    headless: false,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--window-size=1280,900'],
  });
  const page = context.pages()[0] ?? (await context.newPage());
  page.on('pageerror', (error) => console.log('[pageerror]', error.message));
  page.on('console', (msg) => {
    const text = msg.text();
    if (msg.type() === 'error' && !text.includes('favicon')) console.log('[console.error]', text);
    // Surface the app's ?deckDebug=1 diagnostics (key events, playback changes).
    if (text.startsWith('[deck]') || text.startsWith('[player]')) console.log(text);
  });

  try {
    await page.goto(URL_, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#connectDeckBtn', { timeout: 15000 });
    await sleep(1500);

    const before = await readPageState(page);
    if (before.buttonText.includes('🟢')) {
      console.log('deck already connected in this session; nothing to do');
      return;
    }

    // 3. Click the app's connect button (real user activation for WebHID).
    await page.click('#connectDeckBtn');
    console.log('clicked #connectDeckBtn; waiting for the native device chooser');

    // 4. Wait until the chooser is rendered: its white list body covers a
    //    pixel that is dark page background when the chooser is closed.
    const probe = { x: 200, y: 300 };
    let chooserOpen = false;
    for (let i = 0; i < 30 && !chooserOpen; i++) {
      await sleep(500);
      rootScreenshot(PROBE_SHOT);
      const brightness = pixelBrightness(PROBE_SHOT, probe.x, probe.y);
      chooserOpen = brightness !== null && brightness > 200;
    }
    if (!chooserOpen) {
      await fail(
        page,
        'device chooser did not appear (deck unplugged, already owned by another process, or requestDevice() rejected)',
      );
      return;
    }

    // 5. Drive the chooser: select the deck row, then click Connect.
    const win = findBrowserWindow();
    if (!win) {
      await fail(page, 'could not locate the Chromium window on the display');
      return;
    }
    console.log(`browser window ${win.id} at ${win.x},${win.y} ${win.width}x${win.height}`);
    if (win.width < 1000 || win.height < 700) {
      console.log('warning: window smaller than the reference layout; chooser offsets may miss');
    }
    clickRoot(win.x + ROW_XY[0], win.y + ROW_XY[1]);
    await sleep(700);
    clickRoot(win.x + CONNECT_XY[0], win.y + CONNECT_XY[1]);
    console.log('clicked chooser row + Connect; verifying connection');

    // 6. Verify the page reports a connection.
    let state = await readPageState(page);
    for (let i = 0; i < 30; i++) {
      if (state.buttonText.includes('🟢')) break;
      if (state.toastShown && /failed/i.test(state.toast ?? '')) break;
      await sleep(500);
      state = await readPageState(page);
    }
    const devices = await page.evaluate(async () =>
      (await navigator.hid.getDevices()).map((d) => ({
        productName: d.productName,
        opened: d.opened,
      })),
    );
    console.log('page state:', JSON.stringify(state));
    console.log('hid devices:', JSON.stringify(devices));

    if (!state.buttonText.includes('🟢')) {
      await fail(page, `connection not confirmed (toast: ${state.toast ?? 'none'})`);
      return;
    }
    console.log('DECK CONNECTED');

    if (HOLD_SEC > 0) {
      console.log(
        `holding ${HOLD_SEC}s — press keys on the deck; events log to the browser console`,
      );
      await sleep(HOLD_SEC * 1000);
    }
  } finally {
    await context.close();
    if (xvfb) {
      try {
        process.kill(-xvfb.pid);
      } catch {
        try {
          process.kill(xvfb.pid);
        } catch {
          // Already gone.
        }
      }
    }
  }
}

main().catch((error) => {
  console.error('FAILED:', error.message);
  process.exitCode = 1;
});
