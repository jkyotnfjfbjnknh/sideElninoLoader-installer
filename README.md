# ElNino eymenhuda's Fork Autoloader

An offline homescreen autoloader for PS5 firmware **14.00 – 14.42**, combining:

- **[ElNino](https://github.com/BreadJS/elnino)** — [eymenhuda's fork](https://github.com/eymenhuda/elnino) as the WebKit + kernel exploit chain, and
- **[ps5-webkit-autoloader](https://github.com/itsPLK/ps5-webkit-autoloader)** as the installer / AppCache framing.

The ElNino page is embedded inside the installer ELF, cached by the PS5 browser (AppCache), and installed on the homescreen as **ElNino eymenhuda's Fork**. Launching the app runs the whole ElNino jailbreak from the local cache — **no PC, DNS or web server required**.

After the jailbreak succeeds and elfldr is listening on `127.0.0.1:9021`, the page hands off to the bundled **ps5-unified-autoloader** payload, which either runs your `autoload.txt` list or opens the embedded **Payload Manager**.

## Download

- Release page: [elnino-v1.0.4](https://github.com/eymenhuda/elnino-autoloader/releases/tag/elnino-v1.0.4)
- Installer ELF: [`eymenhuda-elninoautoloader.elf`](https://github.com/eymenhuda/elnino-autoloader/releases/download/elnino-v1.0.4/eymenhuda-elninoautoloader.elf)

## Features

- **Firmware 14.00 – 14.42** support (14.00, 14.10, 14.20, 14.22, 14.23, 14.40, 14.42 offsets/calibrations bundled).
- **Fully offline chain**: the ElNino page is embedded in the installer, verified by AppCache, and served from the local cache afterwards. Cache-busting query strings and the remote `breadjs.github.io` fallback were removed so offline loading always hits the cache.
- **Homescreen app** named **ElNino eymenhuda's Fork**, with the project's `project-logo.png` as its icon (512×512) and the installer page logo.
- **Automatic payload handoff**: after the ElNino chain succeeds, elfldr downloads and starts the bundled unified-autoloader ELF from raw.githubusercontent.com. It runs `ps5_autoloader/autoload.txt` if present, otherwise launches the Payload Manager.
- **Self-contained installer**: exposes the cached page over `127.0.0.1:18182`, serves `/install` and shuts down after installing. Uses title ID `ELNA00001` so it does not collide with the upstream Wobkot autoloader app.
- **Diagnostics without required parameters**: sensible defaults work out of the box; optional URL switches are listed below.
- **No Wobkot / Relapse dependency**: only the lean ElNino page files are staged (30 files, ~2 MB less than the upstream staging).

## Install (on the PS5)

While the console is already jailbroken (Payload Manager / elfldr running):

1. Send `eymenhuda-elninoautoloader.elf` to the PS5 via elfldr or Payload Manager.
2. The browser opens and caches the ElNino page; the **ElNino eymenhuda's Fork** app is added to the homescreen and the installer exits by itself.
3. Reboot the PS5 once.
4. Launch **ElNino eymenhuda's Fork** from the homescreen. The ElNino chain runs automatically; when it finishes, the autoloader payload starts.

If an exploit attempt fails, fully power-cycle the PS5 (standby/restart is not enough) before trying again.

## Payloads (`autoload.txt`)

After the chain succeeds, elfldr loads the unified-autoloader ELF from:

```
https://raw.githubusercontent.com/eymenhuda/elnino-autoloader/main/payloads/autoload.elf
```

That payload looks for `ps5_autoloader/autoload.txt` on a USB drive (`/mnt/usb0` – `/mnt/usb7`) or in `/data`:

- **File found** — listed payloads are loaded (same format as upstream unified-autoloader; `@sync` and `!<ms>` delays supported).
- **No file** — the embedded **Payload Manager** starts so you can send ELFs from a PC.

> **Internet note:** the ElNino chain itself works completely offline. Only the final handoff ELF is loaded from `/data/elnino_autoloader/autoload.elf` via elfldr's `file:/` URI (no internet required).

### Diagnostics (optional URL switches)

Append to the app's library URL (or to the ElNino page URL when testing in a browser). Defaults work without any parameters.

| Parameter | Default | Effect |
| :-------- | :-----: | :----- |
| `?noautoload=1` or `?nopld=1` | off | Stop after the jailbreak, stay on the result page |
| `?autoloaddelay=<ms>` or `?plddelay=<ms>` | `3000` | Wait before handing off to elfldr (0–60000) |
| `?autoload=<url>` | bundled raw URL | Override the autoloader payload ELF URL |

ElNino's own timing/tuning switches (`?timing=0`, `?wait=<ms>`, `?spin=<ms>`, `?gpuwait=<ms>`) are documented in the [ElNino fork README](https://github.com/eymenhuda/elnino#url-options-fork-additions).

## What changed from upstream ps5-webkit-autoloader

- **v1.0.4:** switched the embedded payload back to the original **Payload Manager v0.6.6** stock theme (no UI theme overrides).
- **v1.0.3:** switched the embedded payload from Payload Manager NG to the original **Payload Manager v0.6.6**, rebuilt with the latest PS5 Payload SDK (`dfcd88c`, firmware **1.00-14.42**) and a minimal monochrome UI (flat corners, single font, black & white only).
- **v1.0.2:** embedded the unified autoloader and installed it to `/data/elnino_autoloader/autoload.elf`; the page now uses `file:/` handoff, fully offline.
- **v1.0.1:** updated `frontend/elnino` with upstream ElNino 14.42 support (offsets `14.42.js`, boot/FontRanges `14.40 || 14.42` branches, commits `3a15add` and `d5c21ce`).
- Replaced the Wobkot/Relapse `frontend/autoloader` page with the self-contained **ElNino** frontend under `frontend/elnino/` (own WebKit/kernel chain, bundled `elfldr.elf`, firmware offsets/calibrations for 14.00–14.42).
- Added `tools/build_elnino_page.py` to stage the ElNino page for the embedded registry; removed the modular Wobkot/remote-loader staging from the `page` target.
- Installer page, pointer page and on-console HTTP server now accept **14.00–14.42** instead of Wobkot's 3.00–13.60.
- Branding and identity: app name **ElNino eymenhuda's Fork**, title ID `ELNA00001`, port `18182`, process name `elna.elf`, logo from `project-logo.png` (`assets/icon0.png` is a committed 512×512 copy), version bumped to `1.0.1`.
- ElNino page adapted for offline AppCache use (fixed `src/main.js`, no cache-busting `?v=` query strings, no remote fallback, no `boot.original.js`/`boot.js` staged).
- `src/main.js` hands off to the bundled unified-autoloader ELF (`payloads/autoload.elf`, v0.1.8 with original Payload Manager v0.6.6 for 14.00-14.42) via elfldr's `?uri=` endpoint, with `?noautoload=1`, `?autoloaddelay=<ms>` and `?autoload=<url>` diagnostics.
- Added a GitHub Actions workflow (`.github/workflows/build.yml`) that builds `installer.elf` in the PS5 payload SDK Docker image on every push to `main`, uploads it as a build artifact, and publishes `eymenhuda-elninoautoloader.elf` to the `elnino-v1.0.4` release.

## Repository layout

```
frontend/elnino/          Embedded ElNino page (index.html, styles.css, src/, elfldr.elf)
frontend/installer-page/  Browser installer page served by the installer ELF
frontend/pointer/         Homescreen app entry page (firmware check + redirect)
payloads/autoload.elf     Bundled ps5-unified-autoloader ELF with original Payload Manager v0.6.6 (monochrome UI)
tools/build_elnino_page.py  Stages the ElNino page into build/autoloader
tools/gen_version.py      Version header + assets/param.json (app title from param.json.template)
src/                      Installer C sources (HTTP server, AppCache /install flow)
assets/                   param.json.template, committed icon0.png / icon.ico (from project-logo.png)
.github/workflows/build.yml  Docker SDK build + release upload
```

## Build

No local Docker is required. Every push to `main` triggers **GitHub Actions → Build ElNino Autoloader**, which:

1. checks out the repository with submodules (`third_party/ps5-webkit-remote-loader`),
2. builds the SDK Docker image and runs `make clean all` (`BUILD_TYPE=stable`),
3. uploads `installer.elf` as a build artifact,
4. copies it to `eymenhuda-elninoautoloader.elf` and uploads it to the `elnino-v1.0.4` release with `--clobber`.

The build can also be started manually from the Actions tab (`workflow_dispatch`).

## Troubleshooting

- **"Unsupported firmware" on the installer page** — the installer only supports 14.00–14.42; update the console or use the appropriate exploit.
- **App not on homescreen after installer exits** — make sure the console was rebooted once after install.
- **Chain failed** — power-cycle the PS5 completely and launch the app again.
- **Jailbreak succeeds but payloads not loaded** — check the console has internet access for the raw.githubusercontent.com handoff, and that `ps5_autoloader/autoload.txt` is in the USB root or `/data`. With no file, Payload Manager should open instead.
- **Stuck on result page** — verify you are not using `?noautoload=1`/`?nopld=1` and that the delay is sufficient (`?autoloaddelay=5000`).

## Credits

- **BreadJS**, **Ascend**, **GK1899** — ElNino
- **eymenhuda** — ElNino fork (speed/timing tuning, monochrome UI, autoloader integration) and this autoloader
- **itsPLK** — ps5-webkit-autoloader, ps5-unified-autoloader, ps5-elfldr
- **ufm42, soniciso1, john-tornblom** and contributors — upstream WebKit / Relapse / SDK work
- **sidharthify**, **n13ldo** and ElNino contributors — firmware 14.00 / 14.40 support

## License

- **v1.0.2:** embedded the unified autoloader with Payload Manager NG v0.7.8 (14.23-compatible) and installed it to `/data/elnino_autoloader/autoload.elf`; the page now uses `file:/` handoff, fully offline.`n- **v1.0.1:** updated `frontend/elnino` with upstream ElNino 14.42 support by BreadJS (offsets `14.42.js`, boot/FontRanges `14.40 || 14.42` branches, commits `3a15add` and `d5c21ce`).

## sideElninoLoader fork

Fork of eymenhuda/elnino-autoloader (GPL-3.0), rebranded: titleId SIDE00001, local port 18183, data dir /data/side_elnino_loader. Independent AppCache origin from the upstream installer.
