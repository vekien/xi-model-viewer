"""Dev server for the XI Model Viewer frontend.

Serves ui/ statically plus the /fs endpoints the browser fallback in
backend.js uses (list/read restricted to the FFXI game directory), so the
viewer can be developed in a normal browser without the Tauri shell.

Usage: python scripts/serve.py [port]

Env overrides — read from the environment, else the repo-root `.env`
(see `.env.example`; `XI_ENV_FILE` points elsewhere), else the default shown:
    XI_GAME_DIR   FFXI install dir  (C:\\Program Files (x86)\\PlayOnline\\SquareEnix\\FINAL FANTASY XI)
    XI_VGMSTREAM  vgmstream-cli     (PATH lookup)
    XI_CLI        xi-tools folder or xi.exe  (needs Python 3.14 + .venv)
    XI_DEV_HOST   bind address      (127.0.0.1)
    XI_DEV_PORT   port when no argv port is given (8766, matching vite.config.js)
"""
import json
import os
import shutil
import sys
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from urllib.parse import urlparse, parse_qs, unquote

ROOT_DIR = Path(__file__).resolve().parent.parent


def load_dotenv(path):
    """Loads KEY=VALUE lines from `path` without overwriting real env vars.

    Deliberately dependency-free (no python-dotenv): comments, blank lines, an
    optional `export ` prefix and surrounding quotes are all this needs to
    handle for .env.example-shaped files.
    """
    try:
        text = path.read_text(encoding="utf-8")
    except OSError:
        return
    for line in text.splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, val = line.removeprefix("export ").partition("=")
        key, val = key.strip(), val.strip()
        if not key.replace("_", "").isalnum() or key in os.environ:
            continue
        if len(val) >= 2 and val[0] == val[-1] and val[0] in "\"'":
            val = val[1:-1]
        os.environ[key] = val


load_dotenv(Path(os.environ.get("XI_ENV_FILE") or ROOT_DIR / ".env"))

UI_DIR = ROOT_DIR / "ui"
# XI_GAME_DIR overrides the install path (non-Windows dev boxes, alt clients).
GAME_DIR = Path(os.environ.get("XI_GAME_DIR") or r"C:\Program Files (x86)\PlayOnline\SquareEnix\FINAL FANTASY XI")
# The Tauri build carries an embedded copy; the dev server has no bundle, so it
# is XI_VGMSTREAM or whatever is on PATH. None means "audio decode unavailable".
VGMSTREAM = os.environ.get("XI_VGMSTREAM") or shutil.which("vgmstream-cli")
def _resolve_xi(configured: str | None) -> str | None:
    """xi.exe path, or xi-tools folder (.venv/Scripts|bin), or PATH."""
    names = ("xi.exe", "xi.cmd", "xi.bat", "xi")

    def in_dir(d: Path) -> str | None:
        for n in names:
            f = d / n
            if f.is_file():
                return str(f)
        return None

    if configured and configured.strip():
        p = Path(configured.strip())
        if p.is_file():
            return str(p)
        if p.is_dir():
            for d in (
                p,
                p / ".venv" / "Scripts",
                p / ".venv" / "bin",
                p / "venv" / "Scripts",
                p / "venv" / "bin",
            ):
                hit = in_dir(d)
                if hit:
                    return hit
    which = shutil.which("xi")
    if which:
        return which
    # Same last resort as the Rust find_xi: the ~/.local/bin install shim.
    home = Path(os.environ.get("USERPROFILE") or os.environ.get("HOME") or "")
    for n in names:
        shim = home / ".local" / "bin" / n
        if shim.is_file():
            return str(shim)
    return None


XI_CLI = _resolve_xi(os.environ.get("XI_CLI"))


def _find_uv() -> str | None:
    for name in ("uv.exe", "uv"):
        p = shutil.which(name)
        if p:
            return p
    home = Path(os.environ.get("USERPROFILE") or os.environ.get("HOME") or "")
    for rel in (
        Path(".local") / "bin" / "uv.exe",
        Path(".local") / "bin" / "uv",
        Path(".cargo") / "bin" / "uv.exe",
        Path(".cargo") / "bin" / "uv",
    ):
        f = home / rel
        if f.is_file():
            return str(f)
    return None


def _looks_like_xi_tools(root: Path) -> bool:
    py = root / "pyproject.toml"
    if not py.is_file():
        return False
    try:
        text = py.read_text(encoding="utf-8", errors="replace")
    except OSError:
        return False
    return (
        'name = "xi"' in text
        or "name='xi'" in text
        or "xi.xi_cli" in text
        or "xi = " in text
    )


def _xi_setup(folder: str, install: bool) -> dict:
    """Mirror Tauri xi_setup: validate folder, optional uv python install + sync."""
    import subprocess

    root = Path((folder or "").strip())
    if not folder or not root.is_dir():
        return {
            "ok": False,
            "status": "missing_folder",
            "message": "Choose the xi-tools repo folder.",
            "detail": "",
            "didSync": False,
        }
    if not _looks_like_xi_tools(root):
        return {
            "ok": False,
            "status": "not_xi_tools",
            "message": "That folder doesn’t look like xi-tools (missing pyproject.toml / project xi).",
            "detail": str(root),
            "didSync": False,
        }
    uv = _find_uv()

    def run(args, cwd=None):
        return subprocess.run(
            args, cwd=cwd or root, capture_output=True, text=True, encoding="utf-8", errors="replace",
        )

    # Existing venv / PATH resolve
    existing = _resolve_xi(str(root))
    if existing:
        r = run([existing, "--help"])
        if r.returncode == 0:
            return {
                "ok": True,
                "status": "ready",
                "message": "xi-tools is ready.",
                "detail": "",
                "uv": uv,
                "xiExe": existing,
                "didSync": False,
            }

    if not uv:
        return {
            "ok": False,
            "status": "missing_uv",
            "message": "uv is not installed. Install uv, then try again (see xi-tools README).",
            "detail": "https://docs.astral.sh/uv/getting-started/installation/",
            "didSync": False,
        }

    if not install:
        return {
            "ok": False,
            "status": "error",
            "message": "xi CLI not found in this folder. Run Check / Install to set up the venv.",
            "detail": "",
            "uv": uv,
            "didSync": False,
        }

    log_parts: list[str] = []
    r = run([uv, "python", "install", "3.14"])
    t = ((r.stdout or "") + (r.stderr or "")).strip()
    if t:
        log_parts.append(t)
    r = run([uv, "sync"])
    t = ((r.stdout or "") + (r.stderr or "")).strip()
    if t:
        log_parts.append(t)
    if r.returncode != 0:
        return {
            "ok": False,
            "status": "error",
            "message": "uv sync failed — see detail (Python 3.14 required).",
            "detail": "\n".join(log_parts),
            "uv": uv,
            "didSync": True,
        }

    py_ver = None
    r = run([uv, "run", "python", "--version"])
    if r.returncode == 0:
        py_ver = ((r.stdout or "") + (r.stderr or "")).strip() or None

    r = run([uv, "run", "xi", "--help"])
    help_ok = r.returncode == 0
    if not help_ok:
        log_parts.append(((r.stdout or "") + (r.stderr or "")).strip())

    xi_exe = _resolve_xi(str(root))
    if help_ok or xi_exe:
        note = f" ({py_ver})" if py_ver else ""
        return {
            "ok": True,
            "status": "ready",
            "message": f"xi-tools is ready{note}.",
            "detail": "\n".join(log_parts),
            "uv": uv,
            "python": py_ver,
            "xiExe": xi_exe,
            "didSync": True,
        }
    return {
        "ok": False,
        "status": "error",
        "message": "Setup finished but `xi --help` did not succeed. Check Python 3.14 and the log.",
        "detail": "\n".join(log_parts),
        "uv": uv,
        "python": py_ver,
        "didSync": True,
    }


class Handler(SimpleHTTPRequestHandler):

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(UI_DIR), **kwargs)

    def do_GET(self):
        url = urlparse(self.path)
        if url.path == "/fs/default":
            return self._text(str(GAME_DIR))
        if url.path == "/fs/user-data":
            d = ROOT_DIR / ".user-data"
            d.mkdir(parents=True, exist_ok=True)
            return self._text(str(d))
        if url.path == "/fs/list":
            return self._list(parse_qs(url.query).get("path", [""])[0])
        if url.path == "/fs/read":
            return self._read(parse_qs(url.query).get("path", [""])[0])
        if url.path == "/fs/exists":
            return self._exists(parse_qs(url.query).get("path", [""])[0])
        if url.path == "/fs/vgmstream":
            return self._vgmstream(parse_qs(url.query).get("path", [""])[0])
        if url.path == "/fs/reveal":
            return self._reveal(parse_qs(url.query).get("path", [""])[0])
        if url.path == "/fs/app-latest-release":
            return self._app_latest_release()
        if url.path == "/fs/lists-dir":
            return self._text(str(self._lists_dir()))
        if url.path == "/fs/lists-status":
            return self._json(self._lists_status())
        if url.path == "/fs/lists-update":
            return self._json(self._lists_sync())
        return super().do_GET()

    def _app_latest_release(self):
        """Newest xi-model-viewer release (server-side; avoids browser CORS)."""
        import re
        import urllib.error
        import urllib.request

        owner, repo = "vekien", "xi-model-viewer"
        ua = "xi-model-viewer-dev (+https://github.com/vekien/xi-model-viewer)"
        try:
            req = urllib.request.Request(
                f"https://github.com/{owner}/{repo}/releases/latest",
                headers={"User-Agent": ua},
                method="GET",
            )
            # Follow redirects so final URL is .../releases/tag/vX.Y.Z
            with urllib.request.urlopen(req, timeout=12) as resp:
                final = resp.geturl() or ""
            m = re.search(r"/releases/tag/([^/?#]+)", final)
            if not m:
                return self._error(RuntimeError(f"no tag in redirect URL: {final}"))
            tag = unquote(m.group(1))
            version = tag[1:] if tag.lower().startswith("v") else tag
            download_name = f"xi-model-viewer-{tag}.exe"
            download_url = (
                f"https://github.com/{owner}/{repo}/releases/download/{tag}/{download_name}"
            )
            try:
                areq = urllib.request.Request(
                    f"https://github.com/{owner}/{repo}/releases/expanded_assets/{tag}",
                    headers={"User-Agent": ua},
                )
                with urllib.request.urlopen(areq, timeout=12) as aresp:
                    html = aresp.read().decode("utf-8", errors="replace")
                hm = re.search(r'href="(/[^"]+\.exe)"', html, re.I) or re.search(
                    r'href="(https://github\.com/[^"]+\.exe)"', html, re.I
                )
                if hm:
                    href = hm.group(1)
                    if not href.startswith("http"):
                        href = f"https://github.com{href}"
                    download_url = href
                    download_name = href.rsplit("/", 1)[-1] or download_name
            except Exception:
                pass
            payload = {
                "version": version,
                "tag": tag,
                "name": tag,
                "url": f"https://github.com/{owner}/{repo}/releases/tag/{tag}",
                "downloadUrl": download_url,
                "downloadName": download_name,
                "downloadBytes": 0,
                "notes": "",
                "publishedAt": "",
            }
            body = json.dumps(payload).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        except Exception as e:
            return self._error(e)

    # -- DAT list updates (mirrors src-tauri/src/lists.rs) --------------------
    #
    # xi-tools publishes mv/lists/manifest.json; the app replaces any list whose
    # sha256 no longer matches the copy it holds. Dev mode does the same, so an
    # update can be exercised in the browser rather than only in a packaged
    # build. XI_LISTS_RAW points it at a local copy to try one before pushing.

    LISTS_RAW = os.environ.get("XI_LISTS_RAW") or (
        "https://raw.githubusercontent.com/vekien/xi-tools/main/mv/lists")

    def _lists_dir(self):
        return ROOT_DIR / ".user-data" / "lists"

    def _lists_baked(self):
        """The manifest beside the baked lists — this build's own hashes."""
        try:
            return json.loads((UI_DIR / "public" / "lists" / "manifest.json")
                              .read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            return {"files": {}}

    def _lists_fetch(self, name, timeout=60):
        import urllib.request
        req = urllib.request.Request(
            f"{self.LISTS_RAW}/{name}",
            headers={"User-Agent": "xi-model-viewer-dev", "Cache-Control": "no-cache"},
        )
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.read()

    def _lists_local_sha(self, name, baked):
        """sha256 of the copy the app would read: the download, else the baked one.

        The downloaded file is hashed rather than trusted from a record, so a
        truncated or hand-edited one heals itself on the next boot.
        """
        import hashlib
        p = self._lists_dir() / name
        if p.is_file():
            try:
                return hashlib.sha256(p.read_bytes()).hexdigest()
            except OSError:
                pass
        return (baked.get("files") or {}).get(name, {}).get("sha256")

    def _lists_status(self):
        """What the app would read right now, per list — no network.

        Settings renders from this, so it must not spend a request just to be
        opened; the Update button is what goes to the network.
        """
        baked = self._lists_baked()
        d = self._lists_dir()
        names = set((baked.get("files") or {}))
        if d.is_dir():
            names |= {p.name for p in d.glob("*.json") if p.name != "manifest.json"}

        files, total, downloaded = [], 0, 0
        for name in sorted(names):
            p = d / name
            if p.is_file():
                size, source = p.stat().st_size, "downloaded"
                downloaded += 1
            else:
                size = int((baked.get("files") or {}).get(name, {}).get("bytes") or 0)
                source = "baked"
            total += size
            files.append({"name": name, "bytes": size, "source": source})
        return {
            "generated": baked.get("generated"),
            "dir": str(d),
            "files": files,
            "downloaded": downloaded,
            "bytes": total,
        }

    def _lists_sync(self):
        import hashlib

        out = {"updated": [], "bytes": 0, "dir": str(self._lists_dir()), "error": None}
        try:
            # 10s like lists.rs's CHECK_TIMEOUT: boot must not wait on a hung
            # proxy, and the baked lists are already loaded either way.
            remote = json.loads(self._lists_fetch("manifest.json", timeout=10))
        except Exception as e:  # noqa: BLE001 - offline is not an error worth raising
            out["error"] = f"list manifest: {e}"
            return out

        baked = self._lists_baked()
        want = remote.get("files") or {}
        stale = [n for n, f in want.items()
                 if self._lists_local_sha(n, baked) != f.get("sha256")]
        if not stale:
            return out

        target = self._lists_dir()
        target.mkdir(parents=True, exist_ok=True)
        failed = []
        for name in stale:
            if Path(name).name != name:
                failed.append(f"{name}: not a plain file name")
                continue
            try:
                body = self._lists_fetch(name)
                if len(body) != int(want[name].get("bytes") or -1):
                    raise ValueError(
                        f"got {len(body)} bytes, manifest says {want[name].get('bytes')}")
                got = hashlib.sha256(body).hexdigest()
                if got != want[name].get("sha256"):
                    raise ValueError(f"sha256 {got} does not match the manifest")
                part = target / f"{name}.part"
                part.write_bytes(body)
                part.replace(target / name)
                out["updated"].append(name)
                out["bytes"] += len(body)
            except Exception as e:  # noqa: BLE001
                failed.append(f"{name}: {e}")
        out["error"] = "; ".join(failed) or None
        return out

    def _reveal(self, raw):
        """Dev-mode stand-in for the Tauri reveal_path command."""
        import subprocess
        try:
            target = self._resolve(raw)
            if not target.exists():
                raise FileNotFoundError(f"not found: {target}")
            if sys.platform == "win32":
                # Two argv entries: "/select," + path. A single "/select,C:\Program
                # Files\…" arg is split on spaces and explorer opens Documents.
                # explorer exits non-zero even when it works.
                p = str(target.resolve())
                if p.startswith("\\\\?\\"):
                    p = p[4:]
                subprocess.Popen(["explorer", "/select,", p])
            elif sys.platform == "darwin":
                subprocess.Popen(["open", "-R", str(target)])
            else:
                subprocess.Popen(["xdg-open", str(target.parent)])
            self._text("ok")
        except Exception as e:
            self._error(e)

    def _vgmstream(self, raw):
        import subprocess, tempfile, os
        vgm = VGMSTREAM
        if not vgm:
            return self._error(RuntimeError(
                "vgmstream-cli not found — put it on PATH or set XI_VGMSTREAM "
                "(the embedded copy only ships in the Tauri build)"))
        try:
            src = self._resolve(raw)
            # Named per request: the server is threaded and a zone load fires
            # several decodes at once, which a shared filename would interleave.
            fd, out = tempfile.mkstemp(prefix="xi_vgm_dev_", suffix=".wav")
            os.close(fd)
            subprocess.run([vgm, "-i", "-o", out, str(src)], check=True, capture_output=True)
            body = open(out, "rb").read()
            os.remove(out)
            self.send_response(200)
            self.send_header("Content-Type", "audio/wav")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        except Exception as e:
            self._error(e)

    def do_POST(self):
        url = urlparse(self.path)
        if url.path == "/fs/xi-run":
            try:
                import subprocess, json as _json
                length = int(self.headers.get("Content-Length", 0))
                body = _json.loads(self.rfile.read(length) or b"{}")
                args = body.get("args") or []
                if not args:
                    raise RuntimeError("xi-run: no arguments")
                xi = _resolve_xi(body.get("xiPath")) or XI_CLI
                if not xi:
                    raise RuntimeError(
                        "xi CLI not found — set the xi-tools folder in Settings"
                    )
                cwd = None
                cfg = (body.get("xiPath") or "").strip()
                if cfg:
                    p = Path(cfg)
                    if p.is_dir():
                        cwd = str(p)
                    elif p.parent.is_dir():
                        cwd = str(p.parent)
                env = os.environ.copy()
                extra = body.get("env") or {}
                if isinstance(extra, dict):
                    for k, v in extra.items():
                        if not k:
                            continue
                        vs = (v or "").strip() if isinstance(v, str) else str(v or "")
                        if vs:
                            env[str(k)] = vs
                        elif str(k) in env:
                            del env[str(k)]
                # Same rule as the Tauri shell's norm_arg: an absolute path the
                # frontend built Windows-style reaches the CLI with "/" on POSIX.
                if os.name != "nt":
                    args = [a.replace("\\", "/") if isinstance(a, str) and a.startswith("/") else a
                            for a in args]
                r = subprocess.run(
                    [xi, *args], cwd=cwd, capture_output=True, text=True,
                    encoding="utf-8", errors="replace", env=env,
                )
                # stderr after stdout, on its own line: a warning glued to the
                # end of a --json result must not share the closing bracket's line.
                out = "\n".join(t for t in ((r.stdout or "").strip(), (r.stderr or "").strip()) if t)
                if r.returncode != 0:
                    self.send_response(500)
                    b = (out or f"xi exited {r.returncode}").encode()
                else:
                    self.send_response(200)
                    b = out.encode()
                self.send_header("Content-Length", str(len(b)))
                self.end_headers()
                self.wfile.write(b)
            except Exception as e:
                self._error(e)
            return
        if url.path == "/fs/xi-setup":
            try:
                import json as _json
                length = int(self.headers.get("Content-Length", 0))
                body = _json.loads(self.rfile.read(length) or b"{}")
                report = _xi_setup(body.get("folder") or "", bool(body.get("install", True)))
                raw = _json.dumps(report).encode()
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(raw)))
                self.end_headers()
                self.wfile.write(raw)
            except Exception as e:
                self._error(e)
            return
        if url.path == "/fs/mesh-export":
            try:
                import subprocess, json as _json
                length = int(self.headers.get("Content-Length", 0))
                body = _json.loads(self.rfile.read(length))
                xi = _resolve_xi(body.get("xiPath")) or XI_CLI
                if not xi:
                    raise RuntimeError(
                        "xi CLI not found — set the xi-tools folder in Settings "
                        "(Python 3.14 + uv sync)"
                    )
                cmd = [xi, "mesh", "export", body["datPath"], "--output", body["outputDir"], *body.get("args", [])]
                env = os.environ.copy()
                extra = body.get("env") or {}
                if isinstance(extra, dict):
                    for k, v in extra.items():
                        if not k:
                            continue
                        vs = (v or "").strip() if isinstance(v, str) else str(v or "")
                        if vs:
                            env[str(k)] = vs
                        elif str(k) in env:
                            del env[str(k)]
                cwd = None
                cfg = (body.get("xiPath") or "").strip()
                if cfg:
                    p = Path(cfg)
                    if p.is_dir():
                        cwd = str(p)
                    elif p.parent.is_dir():
                        cwd = str(p.parent)
                r = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True, env=env)
                out = (r.stdout or "") + (r.stderr or "")
                if r.returncode != 0:
                    self.send_response(500)
                else:
                    self.send_response(200)
                b = out.strip().encode()
                self.send_header("Content-Length", str(len(b)))
                self.end_headers()
                self.wfile.write(b)
            except Exception as e:
                self._error(e)
            return
        if url.path == "/fs/write":
            try:
                raw = parse_qs(url.query).get("path", [""])[0]
                p = self._resolve_any(raw)
                length = int(self.headers.get("Content-Length", 0))
                p.parent.mkdir(parents=True, exist_ok=True)
                p.write_bytes(self.rfile.read(length))
                return self._text("ok")
            except Exception as e:
                return self._error(e)
        if url.path == "/fs/delete":
            try:
                p = self._resolve_any(parse_qs(url.query).get("path", [""])[0])
                if p.is_file():
                    p.unlink()
                return self._text("ok")
            except Exception as e:
                return self._error(e)
        # Dev helper: POST /capture with a data-URL body saves a screenshot
        # next to this script for automated visual verification.
        if urlparse(self.path).path == "/capture":
            length = int(self.headers.get("Content-Length", 0))
            body = self.rfile.read(length).decode()
            b64 = body.split("base64,", 1)[1]
            import base64
            out = Path(__file__).resolve().parent / "capture.jpg"
            out.write_bytes(base64.b64decode(b64))
            return self._text(str(out))
        self.send_response(404)
        self.end_headers()

    def _resolve(self, raw):
        """Normalise a client path. NOT a sandbox — see _resolve_any.

        There used to be a GAME_DIR containment check here whose two branches
        returned the same value, so it read as a guarantee it never gave. The
        server genuinely cannot sandbox to the game dir: HD packs, pivot packs,
        navmesh folders and export destinations are all user roots outside it.
        What actually bounds this is the 127.0.0.1 bind, so widening XI_DEV_HOST
        turns /fs/read into an unrestricted file read. Don't.
        """
        # The frontend joins paths Windows-style; accept those on POSIX dev boxes.
        if os.sep != "\\":
            raw = raw.replace("\\", "/")
        return Path(raw).resolve()

    def _exists(self, raw):
        try:
            p = self._resolve(raw)
            self._text("1" if p.is_file() else "0")
        except Exception:
            self._text("0")

    def _resolve_any(self, raw):
        # Export destinations are user-chosen folders outside the game dir.
        # The frontend joins them Windows-style (the mixer's recipes); on POSIX
        # accept that, as the Tauri shell's norm() does.
        if os.name != "nt":
            raw = raw.replace("\\", "/")
        return Path(raw).resolve()

    def _list(self, raw):
        try:
            p = self._resolve(raw)
            if not p.is_dir():
                return self._not_found(p)
            entries = [{"name": e.name, "isDir": e.is_dir()} for e in p.iterdir()]
            body = json.dumps(entries).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        except Exception as e:
            self._error(e)

    def _read(self, raw):
        try:
            p = self._resolve(raw)
            if not p.is_file():
                return self._not_found(p)
            body = p.read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", "application/octet-stream")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        except Exception as e:
            self._error(e)

    def _not_found(self, path):
        body = f"not found: {path}".encode()
        self.send_response(404)
        self.send_header("Content-Type", "text/plain")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _json(self, obj):
        body = json.dumps(obj).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _text(self, text):
        body = text.encode()
        self.send_response(200)
        self.send_header("Content-Type", "text/plain")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _error(self, e):
        body = str(e).encode()
        self.send_response(500)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, fmt, *args):
        pass


if __name__ == "__main__":
    # 8766, because that is what ui/vite.config.js proxies /fs to. Anything else
    # here and a browser dev session 500s on every /fs request.
    port = int(sys.argv[1]) if len(sys.argv) > 1 else int(os.environ.get("XI_DEV_PORT") or 8766)
    host = os.environ.get("XI_DEV_HOST") or "127.0.0.1"
    print(f"serving {UI_DIR} + game dir {GAME_DIR} on http://{host}:{port}")
    # Threaded: a zone load fires many overlapping reads, and listing the game
    # dir takes seconds. On the single-threaded server one slow request stalled
    # every other one and the loader appeared to hang.
    ThreadingHTTPServer((host, port), Handler).serve_forever()
