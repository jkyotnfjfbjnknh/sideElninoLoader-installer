//#region Errors
window.onerror = function (message, source, line, column, error) {
  let msg = message;

  if (error && error.stack) {
    msg += `\n${error.stack}`;
  } else {
    msg += `\n@${source}:${line}:${column}`;
  }

  logger.error(msg);
  return true;
};

window.onunhandledrejection = function (event) {
  const err = event.reason;

  let msg = err && err.message ? err.message : String(err);

  if (err && err.stack) {
    msg += `\n${err.stack}`;
  }

  logger.error(msg);
};
//#endregion

//#region Loader
const LOAD_TIMEOUT_MS = 15000;
const CACHE_TAG = String(Date.now());

// Base URL for the rest of the src/ chain. Derived from where main.js itself
// was loaded from, so if index.html fell back to the GitHub Pages copy of
// main.js, its dependencies are pulled from the same origin rather than from
// the (possibly broken) host the page is served on.
const CHAIN_BASE = (function () {
  const self = document.currentScript && document.currentScript.src;
  // Strip the trailing "src/main.js" (and any query string) to get the root
  // that contains the src/ directory.
  const m = self && self.match(/^(.*\/)src\/main\.js(?:\?.*)?$/);
  return m ? m[1] : '';
})();

function load_script(src) {
  if (CHAIN_BASE && src.indexOf('://') === -1) {
    src = CHAIN_BASE + src;
  }
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error(`Timeout loading script: ${src}`));
    }, LOAD_TIMEOUT_MS);

    function cleanup() {
      clearTimeout(timer);
      script.onload = null;
      script.onerror = null;
      script.remove();
    }

    // Keep the URL exactly as written: the offline AppCache manifest keys
    // include the query string, so cache-busting `?v=` URLs would miss it.
    script.src = src;
    script.onload = () => {
      cleanup();
      resolve();
    };
    script.onerror = () => {
      cleanup();
      reject(new Error(`Failed to load script: ${src}`));
    };

    document.head.appendChild(script);
  });
}
//#endregion

//#region Bootstrap
async function main() {
  await load_script('src/core.js');
  logger.init();
  mark_time('main: start');

  version.init();

  await load_script('src/firmware/supported.js');

  if (version.console !== 5) throw new Error(`Unsupported console ${version.console}`);

  // Autodetect firmware, show it under the brand, and gate on the supported list.
  const fw_supported =
    typeof SUPPORTED_FIRMWARES !== 'undefined' && SUPPORTED_FIRMWARES.indexOf(FW_VERSION) !== -1;
  show_firmware(FW_VERSION, fw_supported);

  if (!fw_supported) {
    const list =
      typeof SUPPORTED_FIRMWARES !== 'undefined' ? SUPPORTED_FIRMWARES.join(', ') : '(none)';
    logger.info(`Firmware ${FW_VERSION} is not supported by ElNino.`);
    logger.info(`Supported firmwares: ${list}.`);
    set_status('Unsupported firmware');
    return;
  }

  logger.info(`Detected PS5 firmware ${FW_VERSION} — supported.`);

  await load_script(`src/firmware/offsets/${FW_VERSION}.js`);
  if (typeof OFFSETS === 'undefined' || OFFSETS.firmware !== FW_VERSION) {
    throw new Error(`Offsets do not match firmware ${FW_VERSION}`);
  }
  if (OFFSETS.calibrated === false) {
    logger.info(`offsets: placeholder values for ${FW_VERSION}`);
  }
  await load_script(`src/firmware/calibration/${FW_VERSION}.js`);
  if (typeof GEOMETRY === 'undefined' || GEOMETRY.firmware !== FW_VERSION) {
    throw new Error(`Calibration does not match firmware ${FW_VERSION}`);
  }
  if (!GEOMETRY.calibrated) {
    logger.info(`geometry: placeholder values for ${FW_VERSION}`);
  }
  await load_script('src/firmware/impl.js');
  await load_script('src/webkit/arw.js');
  await load_script('src/native/boot.fast.js');
  await load_script('src/native/rop.js');
  await load_script('src/native/call.js');
  await load_script('src/native/arena.js');
  await load_script('src/userland.js');
  await load_script('src/webkit/fontranges-entry.js');
  mark_time('main: scripts loaded');

  const result = await fontranges_main();
  mark_time('main: chain returned');

  if (!result.ok) {
    logger.error(`verdict: ${result.verdict}`);
    return;
  }

  show_success();
  logger.info(`pid = ${result.verdict}`);

  // Chain is done and elfldr is up on 127.0.0.1:9021. Hand it the autoloader
  // payload with a TOP-LEVEL NAVIGATION to elfldr's ?uri endpoint (not XHR: a
  // navigation to http://127.0.0.1 is not mixed-content-blocked, and elfldr's
  // sceHttp fetch then downloads + spawns the ELF itself). The payload looks
  // for ps5_autoloader/autoload.txt on USB or /data and otherwise starts
  // Payload Manager.
  try {
    // Diagnostic switches: ?noautoload=1 (or ?nopld=1) skips the handoff and
    // leaves the console on this page; ?autoloaddelay=<ms> changes the wait
    // (default 3000); ?autoload=<url> overrides the payload ELF URL.
    const params = new URLSearchParams(window.location.search || '');
    if (params.get('noautoload') === '1' || params.get('nopld') === '1') {
      logger.info('Autoload skipped (?noautoload=1) - console stays on this page.');
      set_status('Jailbroken (autoload skipped)');
      return;
    }
    const delayRaw = params.get('autoloaddelay') || params.get('plddelay') || '';
    const delayMatch = /^(\d+)$/.exec(delayRaw);
    const delay = delayMatch ? Math.max(0, Math.min(60000, Number(delayMatch[1]))) : 3000;
    // The installer writes the bundled unified autoloader (with Payload
    // Manager NG embedded) to internal storage, so handoff is fully offline.
    // elfldr's ?uri= endpoint accepts file:/ paths.
    const defaultUrl = 'file:/data/side_elnino_loader/autoload.elf';
    const payloadUrl = params.get('autoload') || defaultUrl;
    const dest = 'http://127.0.0.1:9021/?uri=' + encodeURIComponent(payloadUrl);
    logger.info('');
    logger.info('=== Jailbreak complete - starting autoloader payload now ===');
    logger.info(`via elfldr: ${dest}`);
    set_status('Starting autoloader...');
    setTimeout(() => { try { window.location.href = dest; } catch (e) {} }, delay);
  } catch (e) {
    logger.error(`autoload: ${(e && e.message) || e}`);
  }
}
//#endregion

//#region Firmware UI
// Shows the autodetected firmware under the brand line and colours it by support.
function show_firmware(fw, supported) {
  try {
    const el = document.getElementById('fw-detect');
    if (!el) return;
    el.textContent = `PS5 firmware ${fw} — ${supported ? 'supported' : 'not supported'}`;
    el.classList.remove('fw-ok', 'fw-bad');
    el.classList.add(supported ? 'fw-ok' : 'fw-bad');
    el.hidden = false;
  } catch (ignore) {}
}

// Updates the console status pill (e.g. "Ready" -> "Unsupported firmware").
function set_status(text) {
  try {
    const t = document.getElementById('status-text');
    if (t) t.textContent = text;
  } catch (ignore) {}
}

// Shown once when the chain succeeds: a success banner at the bottom (the green
// twin of the red restart banner) telling the user the jailbreak is done.
function show_success() {
  try {
    const el = document.getElementById('success-banner');
    if (el) {
      el.textContent =
        'Jailbreak complete! ElNino rode the wave all the way in — your PS5 is yours now. Go have some fun.';
      el.hidden = false;
    }
    set_status('Jailbroken');
  } catch (ignore) {}
}
//#endregion

main().catch((error) => logger.error((error && error.stack) || error));
