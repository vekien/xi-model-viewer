// File access backend. In the Tauri app this uses IPC commands; when opened in
// a plain browser it falls back to the dev server's /fs endpoints (scripts/serve.py).

const isTauri = () => !!window.__TAURI__;

// Build version, injected by vite from ui/package.json. Only used in browser dev
// mode — the Tauri shell reports its own (release-stamped) version instead.
const BUILD_VERSION = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '';

async function tauriInvoke(cmd, args) {
  return window.__TAURI__.core.invoke(cmd, args);
}

// One native picker at a time. They block until the user answers, so a second
// request while one is open would stack another dialog on top of it and the
// user would be answering pickers they never asked for. Late callers get null,
// the same as a cancel.
let pickerOpen = false;
async function pickOnce(cmd, initial, extra) {
  if (!isTauri() || pickerOpen) return null;
  pickerOpen = true;
  try {
    return await tauriInvoke(cmd, { initial: initial || null, ...extra });
  } finally {
    pickerOpen = false;
  }
}

// The browser's own file chooser (browser dev mode has no native picker): the
// first file picked, read by `read(file)`, or null on cancel or a failed read.
function browseFile(accept, read) {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept ?? '';
    input.hidden = true;
    const done = (value) => { input.remove(); resolve(value); };
    input.addEventListener('change', async () => {
      const file = input.files?.[0];
      if (!file) { done(null); return; }
      try { done(await read(file)); } catch { done(null); }
    });
    input.addEventListener('cancel', () => done(null));
    document.body.appendChild(input);
    input.click();
  });
}

// Streamed xi runs go one at a time. Their lines arrive on one event channel
// (`xi-log` / `xi-err`) that every live listener hears, so two runs at once —
// Randomise inspecting the effect and the sound together — read each other's
// output, and two JSON values interleaved parse as neither. A chain of
// promises queues the callers; each starts when the one before has finished.
let xiStreamChain = Promise.resolve();

export const backend = {
  /**
   * Scale the whole UI (1 = 100%). In Tauri this is real webview zoom — same as
   * Ctrl+/- in a browser, so canvas hit-testing stays exact. Browser dev mode
   * falls back to CSS zoom on the root.
   */
  async setUiScale(scale) {
    const z = Number(scale) || 1;
    if (isTauri()) {
      const wv = window.__TAURI__?.webview?.getCurrentWebview?.();
      if (wv?.setZoom) {
        try { await wv.setZoom(z); return; } catch { /* fall through */ }
      }
    }
    document.documentElement.style.zoom = z === 1 ? '' : String(z);
    // Real zoom resizes the layout viewport and fires resize; CSS zoom fires
    // nothing at all — not resize, not visualViewport, not a ResizeObserver on
    // the root — even though every layout measurement just changed. Say so, so
    // anything that sizes itself against the viewport (the sequencer panel
    // fitting itself back on screen, canvases re-measuring) still hears it.
    window.dispatchEvent(new Event('resize'));
  },

  async listDir(path) {
    if (isTauri()) return tauriInvoke('list_dir', { path });
    const res = await fetch(`/fs/list?path=${encodeURIComponent(path)}`);
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async readFile(path) {
    if (isTauri()) {
      const data = await tauriInvoke('read_file', { path });
      return data instanceof ArrayBuffer ? data : new Uint8Array(data).buffer;
    }
    const res = await fetch(`/fs/read?path=${encodeURIComponent(path)}`);
    if (!res.ok) throw new Error(await res.text());
    return res.arrayBuffer();
  },

  /** True if a file (not directory) exists at path. */
  async fileExists(path) {
    if (isTauri()) return tauriInvoke('file_exists', { path });
    const res = await fetch(`/fs/exists?path=${encodeURIComponent(path)}`);
    if (!res.ok) return false;
    return (await res.text()) === '1';
  },

  /**
   * First existing path among candidates, or the last non-empty candidate
   * (so a subsequent read still surfaces a useful missing-file error).
   */
  async resolvePrefer(candidates) {
    let fallback = '';
    for (const p of candidates) {
      if (!p) continue;
      fallback = p;
      if (await this.fileExists(p)) return p;
    }
    return fallback;
  },

  /** Try each candidate path until a read succeeds. */
  async readPrefer(candidates) {
    let lastErr;
    for (const p of candidates) {
      if (!p) continue;
      try {
        return { path: p, data: await this.readFile(p) };
      } catch (e) {
        lastErr = e;
      }
    }
    throw lastErr ?? new Error('file not found');
  },

  async defaultGamePath() {
    if (isTauri()) return tauriInvoke('default_game_path');
    const res = await fetch('/fs/default');
    return res.text();
  },

  /** Native folder picker. Returns the chosen path, or null (cancelled / browser mode). */
  async pickFolder(initial) {
    return pickOnce('pick_folder', initial);
  },

  /** Decodes any .bgw/.spw (incl. ATRAC3) to WAV bytes via bundled vgmstream. */
  async decodeVgmstream(path) {
    if (isTauri()) {
      const data = await tauriInvoke('decode_vgmstream', { path });
      return data instanceof ArrayBuffer ? data : new Uint8Array(data).buffer;
    }
    const res = await fetch(`/fs/vgmstream?path=${encodeURIComponent(path)}`);
    if (!res.ok) throw new Error(await res.text());
    return res.arrayBuffer();
  },

  /**
   * Runs `xi mesh export DAT --output DIR [args]`.
   * `env` e.g. `{ FFXI_DIR: gamePath }` so xi can find FFXiMain.dll.
   */
  async xiMeshExport(datPath, outputDir, args, xiPath, env) {
    if (isTauri()) {
      return tauriInvoke('xi_mesh_export', {
        datPath, outputDir, args, xiPath: xiPath || null, env: env || null,
      });
    }
    const res = await fetch('/fs/mesh-export', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ datPath, outputDir, args, xiPath, env }),
    });
    const text = await res.text();
    if (!res.ok) throw new Error(text);
    return text;
  },

  /**
   * Runs `xi <args…>` with the configured xi-tools. Returns stdout/stderr text.
   * `env` optional string map (FFXI_DIR, FFXI_PIVOT_DIR, …).
   * Prefer `xiRunStream` for long jobs (zone export) so the UI stays responsive.
   */
  async xiRun(args, xiPath, env) {
    if (isTauri()) {
      return tauriInvoke('xi_run', {
        args: args || [], xiPath: xiPath || null, env: env || null,
      });
    }
    const res = await fetch('/fs/xi-run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ args, xiPath, env }),
    });
    const text = await res.text();
    if (!res.ok) throw new Error(text);
    return text;
  },

  /**
   * Background `xi` with live line events: `xi-log` is stdout, `xi-err` stderr.
   * Does not freeze the UI. `onLine(line, stream)` — stream is 'out' or 'err',
   * so a caller parsing JSON can read stdout alone while a log shows both.
   * @param {(line: string, stream: 'out'|'err') => void} [onLine]
   * @returns {Promise<number>} exit code (0 ok)
   */
  async xiRunStream(args, xiPath, env, onLine) {
    const run = () => this._xiRunStreamNow(args, xiPath, env, onLine);
    const turn = xiStreamChain.then(run, run);
    xiStreamChain = turn.catch(() => {});
    return turn;
  },

  async _xiRunStreamNow(args, xiPath, env, onLine) {
    if (isTauri()) {
      const listen = window.__TAURI__?.event?.listen;
      const offs = [];
      if (typeof listen === 'function' && onLine) {
        for (const [name, stream] of [['xi-log', 'out'], ['xi-err', 'err']]) {
          offs.push(await listen(name, (ev) => {
            const line = typeof ev?.payload === 'string' ? ev.payload : String(ev?.payload ?? '');
            if (line) onLine(line, stream);
          }));
        }
      }
      const unlisten = () => { for (const off of offs) { try { off(); } catch { /* */ } } };
      try {
        return await tauriInvoke('xi_run_stream', {
          args: args || [], xiPath: xiPath || null, env: env || null,
        });
      } catch (e) {
        // The Rust side rejects a non-zero exit; callers were promised the code,
        // and the lines they collected carry xi's own message.
        const m = /xi exited with code (\d+)/.exec(String(e?.message ?? e));
        if (m) return Number(m[1]);
        throw e;
      } finally {
        try { unlisten(); } catch { /* */ }
      }
    }
    // Browser: no true stream — fall back to blocking xi-run, then dump. The
    // dev server puts stderr after stdout, so every line passes as stdout and
    // a JSON reader stops at the value's end anyway.
    const text = await this.xiRun(args, xiPath, env);
    if (onLine && text) {
      for (const line of String(text).split(/\r?\n/)) onLine(line, 'out');
    }
    return 0;
  },

  /** Kill the in-flight streamed xi process (Tauri only). */
  async xiRunCancel() {
    if (!isTauri()) return;
    return tauriInvoke('xi_run_cancel');
  },

  /** True if a runnable xi is resolvable from the configured path (or PATH). */
  async xiAvailable(xiPath) {
    if (isTauri()) return tauriInvoke('xi_available', { xiPath: xiPath || null });
    return !!(xiPath && xiPath.trim());   // dev shim can't check; trust the field
  },

  /**
   * Validate xi-tools folder; optionally finish its setup (uv sync, when nothing runs yet).
   * @returns {{ ok, status, message, detail, uv?, python?, xiExe?, didSync }}
   */
  async xiSetup(folder, install = true) {
    if (isTauri()) {
      return tauriInvoke('xi_setup', { folder: folder || '', install: !!install });
    }
    // Browser dev: ask serve.py
    const res = await fetch('/fs/xi-setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ folder, install: !!install }),
    });
    const data = await res.json().catch(async () => ({ ok: false, message: await res.text() }));
    if (!res.ok && data.ok == null) {
      return { ok: false, status: 'error', message: data.message || 'xi setup failed', detail: '', didSync: false };
    }
    return data;
  },

  /** Disk-only xi-tools status (no GitHub). */
  async toolsStatus() {
    if (!isTauri()) {
      return {
        installed: true,
        localVersion: 'dev',
        latestVersion: null,
        updateAvailable: false,
        toolsDir: '',
        usingLocalOverride: false,
        error: null,
      };
    }
    return tauriInvoke('tools_status');
  },

  /** One GitHub check for a newer managed release. */
  async toolsCheckUpdates() {
    if (!isTauri()) {
      return {
        installed: true,
        localVersion: 'dev',
        latestVersion: null,
        updateAvailable: false,
        toolsDir: '',
        usingLocalOverride: false,
        error: null,
      };
    }
    return tauriInvoke('tools_check_updates');
  },

  /** Download / update xi-tools from GitHub releases into AppData. */
  async toolsInstallOrUpdate() {
    if (!isTauri()) throw new Error('Install only available in the desktop app');
    return tauriInvoke('tools_install_or_update');
  },

  async toolsSetLocalPath(path) {
    if (!isTauri()) throw new Error('Only available in the desktop app');
    return tauriInvoke('tools_set_local_path', { path: path || '' });
  },

  async toolsClearLocalPath() {
    if (!isTauri()) throw new Error('Only available in the desktop app');
    return tauriInvoke('tools_clear_local_path');
  },

  async pickToolsFolder(initial) {
    return pickOnce('pick_tools_folder', initial);
  },

  /** Listen for tools-progress events during install. Returns unlisten fn. */
  async onToolsProgress(handler) {
    const listen = window.__TAURI__?.event?.listen;
    if (typeof listen !== 'function') return () => {};
    return listen('tools-progress', (ev) => handler(ev?.payload || {}));
  },

  async onToolsLog(handler) {
    const listen = window.__TAURI__?.event?.listen;
    if (typeof listen !== 'function') return () => {};
    return listen('tools-log', (ev) => {
      const line = typeof ev?.payload === 'string' ? ev.payload : String(ev?.payload ?? '');
      if (line) handler(line);
    });
  },

  /**
   * Native file picker (Tauri only). Returns the chosen path or null.
   * `opts` = `{ title, exts }` — e.g. `{ title: 'Locate blender.exe', exts: ['exe'] }`;
   * omit it for the default DAT-open dialog.
   */
  async pickFile(initial, opts) {
    return pickOnce('pick_file', initial, opts);
  },

  /**
   * Native "save as" dialog (Tauri only). Returns the chosen path or null; it
   * writes nothing — hand the path to `writeTextFile` / `writeFile`.
   * `initial` is the folder to start in, `opts` = `{ title, exts, fileName }` —
   * e.g. `{ title: 'Export mix', exts: ['json'], fileName: 'fire.mix.json' }`.
   */
  async saveFileDialog(initial, opts) {
    return pickOnce('save_file', initial, opts);
  },

  /**
   * Browser dev mode's stand-in for `pickFile`: the browser's own file chooser,
   * which hands over contents and a bare name, never a path. Resolves
   * `{ name, text }`, or null on cancel.
   */
  browseTextFile(accept) {
    return browseFile(accept, async (file) => ({ name: file.name, text: await file.text() }));
  },

  /**
   * `browseTextFile` for a binary file (a PNG): resolves `{ name, bytes }`, the
   * bytes an ArrayBuffer, or null on cancel. The desktop app reads a path from
   * `pickFile` with `readFile` instead.
   */
  browseBinaryFile(accept) {
    return browseFile(accept, async (file) => ({ name: file.name, bytes: await file.arrayBuffer() }));
  },

  /**
   * Browser dev mode's stand-in for a save dialog: `data` (text or bytes) goes to
   * the browser's downloads as `fileName`. The desktop app asks where to save
   * through `saveFileDialog` instead.
   */
  downloadFile(fileName, data, type = 'application/json') {
    const url = URL.createObjectURL(new Blob([data ?? ''], { type }));
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.hidden = true;
    document.body.appendChild(a);
    a.click();
    a.remove();
    // The download reads the blob after the click returns; release it once it has.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },

  /** Writes bytes to a file (creates parent dirs). */
  async writeFile(path, bytes) {
    const arr = Array.from(new Uint8Array(bytes));
    if (isTauri()) return tauriInvoke('write_file', { path, contents: arr });
    const res = await fetch(`/fs/write?path=${encodeURIComponent(path)}`, {
      method: 'POST', body: new Uint8Array(bytes),
    });
    if (!res.ok) throw new Error(await res.text());
  },

  /**
   * The user's Pictures folder (`C:\\Users\\<you>\\Pictures`). Tauri only —
   * browser dev has no such notion and returns null.
   */
  async picturesDir() {
    if (!isTauri()) return null;
    try {
      const dir = await window.__TAURI__.path.pictureDir();
      return dir ? String(dir) : null;
    } catch {
      return null;
    }
  },

  /**
   * Persistent user data folder (`%LOCALAPPDATA%\\XiModelViewer`).
   * Browser dev: `.user-data` at the repo root.
   */
  async userDataDir() {
    if (isTauri()) return tauriInvoke('user_data_dir');
    const res = await fetch('/fs/user-data');
    if (!res.ok) throw new Error(await res.text());
    return (await res.text()).trim();
  },

  /** Read a UTF-8 text file; returns null if missing. */
  async readTextFile(path) {
    try {
      const buf = await this.readFile(path);
      const bytes = buf instanceof ArrayBuffer ? new Uint8Array(buf) : new Uint8Array(buf);
      return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
    } catch {
      return null;
    }
  },

  /** Write a UTF-8 text file (creates parents). */
  async writeTextFile(path, text) {
    const bytes = new TextEncoder().encode(text ?? '');
    return this.writeFile(path, bytes);
  },

  /** Delete one file; a missing file is not an error. */
  async deleteFile(path) {
    if (isTauri()) return tauriInvoke('delete_file', { path });
    const res = await fetch(`/fs/delete?path=${encodeURIComponent(path)}`, { method: 'POST' });
    if (!res.ok) throw new Error(await res.text());
  },


  /** Lists filenames (not dirs) directly in a directory. Returns [] if missing. */
  async listFiles(path) {
    try {
      const entries = await this.listDir(path);
      return entries.filter((e) => !e.isDir).map((e) => e.name);
    } catch {
      return [];
    }
  },

  /**
   * The running app version ("1.0.8"), for the update check. Browser dev mode
   * has no shell to ask, so the vite-injected build version stands in.
   */
  async appVersion() {
    if (isTauri()) {
      try {
        const v = await tauriInvoke('app_version');
        if (v) return String(v).trim();
      } catch { /* older shell without the command — fall through */ }
    }
    return BUILD_VERSION;
  },

  /**
   * Newest GitHub release for this app (native HTTP — no browser CORS).
   * Returns null when offline / unreachable.
   */
  async appLatestRelease() {
    if (isTauri()) {
      try {
        return await tauriInvoke('app_latest_release');
      } catch {
        return null;
      }
    }
    try {
      const res = await fetch('/fs/app-latest-release', { cache: 'no-store' });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  },

  /**
   * Where downloaded asset lists live (`<user data>/lists`). Always a path,
   * whether or not anything has been downloaded yet.
   */
  async listsDir() {
    if (isTauri()) return tauriInvoke('lists_dir');
    const res = await fetch('/fs/lists-dir');
    if (!res.ok) throw new Error(await res.text());
    return (await res.text()).trim();
  },

  /**
   * Which lists are in effect and where each comes from, from disk alone.
   * `{ generated, dir, files: [{ name, bytes, source }], downloaded, bytes }`.
   */
  async listsStatus() {
    if (isTauri()) return tauriInvoke('lists_status');
    const res = await fetch('/fs/lists-status', { cache: 'no-store' });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  /**
   * Fetch xi-tools' list manifest and replace anything whose contents moved.
   * `{ updated: string[], bytes, dir, error }` — see js/lists.js.
   */
  async listsUpdate() {
    if (isTauri()) return tauriInvoke('lists_update');
    const res = await fetch('/fs/lists-update', { cache: 'no-store' });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  /** Opens a URL in the system browser. */
  async openUrl(url) {
    if (isTauri()) return tauriInvoke('open_url', { url });
    window.open(url, '_blank', 'noopener,noreferrer');
  },

  /**
   * The command line the app was launched with (argv[0] dropped). Browser dev
   * mode has no argv — the same options arrive as a query string there, which
   * js/launch.js reads directly.
   */
  async launchArgs() {
    if (!isTauri()) return [];
    try {
      const argv = await tauriInvoke('launch_args');
      return Array.isArray(argv) ? argv : [];
    } catch {
      return [];   // older shell without the command — no launch options
    }
  },

  /**
   * A square of desktop pixels centred on the mouse cursor, for the eyedropper
   * (ui/js/eyedropper.js). Tauri only: a browser cannot read the screen, so dev
   * mode uses the native `EyeDropper` API instead.
   */
  async screenPick(radius = 8) {
    if (!isTauri()) throw new Error('screen colour picking needs the desktop app');
    return tauriInvoke('screen_pick', { radius });
  },

  /** Shows a file in the system file manager (Explorer/Finder), selected. */
  async revealPath(path) {
    if (isTauri()) return tauriInvoke('reveal_path', { path });
    const res = await fetch(`/fs/reveal?path=${encodeURIComponent(path)}`);
    if (!res.ok) throw new Error(await res.text());
  },
};
