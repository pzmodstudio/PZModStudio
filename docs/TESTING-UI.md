# Testing the UI without the app

Studio's screens run in plain Vite with every backend call answered from a recording. No Rust build,
no game, no Zomboid folder, no window on the user's desktop.

## 1. Record (real app, opt-in)

In the background, no window on the user's screen (about 2 min for every module):

```powershell
npm run ui:record -- --name real [--module hub,mods,diagnostics] [--lang es] [--quiet 2500] [--max 180000]
```

- Starts `tauri dev` with `VITE_UI_RECORD`, `PZ_UI_BACKGROUND=1` (debug builds only: the window opens
  off screen, out of the taskbar, never focused) and its own WebView2 profile in the temp folder
  (`pz-ui-record-webview`), so the user's open app is left alone. It needs port 1420 free.
- Drives the page over CDP: each module waits until no backend call is in flight and none is new for
  `--quiet` ms, at most `--max` ms. Saves the recording, closes the dev app. Log: `<name>.log`.
- The recording keeps the app language (`language`); `ui:shot` uses it unless `--lang` is given.

By hand: `VITE_UI_RECORD` set when the dev server starts:

```powershell
$env:VITE_UI_RECORD = 'browse-big-list'; npm run tauri dev
```

- Every `invoke` (from `@tauri-apps/api/core`) and every event the UI `listen`s to is kept as
  command + args + result (or error). Vite swaps those two imports for `app/code/src/testMode/shimCore.ts` /
  `shimEvent.ts` only in this mode; a normal `npm run dev` or any build is untouched.
- Saved every 5 s to `private/test-recordings/<name>.json` (gitignored) by `save_ui_recording_cmd`,
  which refuses in release builds. `window.__pzRecorder` in the devtools: `.save('other-name')`,
  `.clear()`, `.count()`.
- Fields whose names look secret (password, token, api key, secret, auth, cookie, credential,
  webhook, session id) are stored as `[redacted]`. Bytes are dropped. One entry per command and
  argument set (newest wins, 50 per command), 30 payloads per event.
- Click through the screens you want to test, then close the app.

## 2. Test mode (plain Vite, no Tauri)

Started by the driver (it sets `PZ_UI_TEST=1`). The page loads `app/code/src/testMode/boot.ts` first, which
installs `mockIPC` (events mocked too) from `@tauri-apps/api/mocks` when Tauri is absent:

- `?rec=<name>` picks `private/test-recordings/<name>.json`, else `app/code/scripts/ui-test/fixtures/<name>.json`
  (`demo` is a small hand-made fixture: edit `fixtures/make-demo.mjs`, then
  `node app/code/scripts/ui-test/fixtures/make-demo.mjs app/code/scripts/ui-test/fixtures/demo.json`).
- A call is answered with the recorded result for the same args, else the command's newest result.
- A command never recorded gets a safe empty value (`[]`, `''`, `0`, `false`, `{}` read from the
  `invoke<T>` types in `src/`, else `null`) and is listed once in the console and in the report.
- Recorded events are emitted again right after the UI starts listening to them.
- Nothing reaches the backend, and the driver blocks every request that is not to its own server.
- `window.__pzTestMode.missing` lists the commands that had no recording.

## 3. Shoot

```powershell
npm run ui:shot -- --rec demo --kit survival,none --module browse,monitor,diagnostics --out private/ui-shots/run1 --video
```

| Option | Meaning |
| :--- | :--- |
| `--rec` | recording name (default `demo`) |
| `--kit` | `survival`, `lab`, `country`, `military`, `occult` or `none`; a comma list shoots each |
| `--theme` | `survival` (Glass, default) or `classic`, for `--kit none` |
| `--lang` | app language; default: the recording's |
| `--module` | `hub`, `mods`, `diagnostics`, `browse`, `downloads`, `servers`, `profiles`, `saves`, `whatsnew`, `maps`, `merger`, `monitor`, `developer`, `settings`, or `key:Control+8` |
| `--view` | `simple` or `complete` (default) |
| `--out` | folder for `<module>-<kit>.png`, `report-<kit>.json`, `video-<kit>.mp4` (default `private/ui-shots/<time>`) |
| `--port` | Vite port, 1430–1449 only (default: the first free one in that range; 1420 is the user's dev server) |
| `--video` | records the run with the page's screencast and encodes it with `ffmpeg` from PATH |
| `--fresh` | keeps the first-run tour, splash and hints |
| `--online` | lets the page reach the internet |
| `--width` `--height` `--settle` `--timeout` | viewport, wait after each step (ms), load timeout (ms) |

It uses the installed Microsoft Edge headless (`playwright-core`, `channel: 'msedge'`); no browser is
downloaded. Splash, tour, hints and the Simple offer are skipped unless `--fresh`. Page errors and
the commands without a recording go to `report-<kit>.json`.

## 4. Several workers at once

Each run starts its own Vite on its own free port with its own dep cache
(`node_modules/.vite-ui/<port>`) and its own browser profile, so runs in parallel do not meet.
Give each run its own `--out`. Never use port 1420 (the user's `npm run tauri dev`).

## Wiki shots

```powershell
node app/code/scripts/ui-test/wiki-shots.mjs [--only folder-map,hub] [--lang es,fr]
```

Makes the wiki's pictures from `docs/app/shots.json` (what to open, which element to crop, which languages)
into `docs/app/img/<lang>/<id>.webp`, or `docs/app/img/<id>.webp` for a shot marked `shared`. It reuses
section 3's machinery with the `demo` fixture only (it refuses to run when a private recording of the same
name exists), on the 1430-1449 ports, in headless Edge with a throwaway profile. Each still is at most 720 px
wide and 58 KB, encoded with `ffmpeg` from PATH; the guard test in `wiki/wikiTemplate.test.ts` holds the budget.
What a shot shows comes from the fixture: add data in `fixtures/make-demo.mjs`, not by shooting a real recording.

## Leftover processes

`npm run procs` lists the test and dev processes (headless Edge, ui:shot Vite, the dev app, ffmpeg) with their
age and whether their parent is gone; `npm run procs -- --clean` closes the stale ones (orphaned 30+ min, or a test
process 12+ h old). It never touches the released exe, the game or Steam. Another project's processes are reported
to its coordinator, not closed (WORKFLOW.md, Processes).

## Files

- `app/code/src/testMode/`: recording format, recorder, replay, boot, shims (+ tests).
- `app/code/scripts/ui-test/`: Vite plugin, defaults scanner, server, shooter, video, fixtures.
- `app/code/scripts/ui-shot.mjs`: the CLI.
- `app/code/src-tauri/src/ui_recording.rs`: the save command.
