"""楽曲分解: 曲を、コードとパートに分けるアプリ。この PC の中だけで動く(127.0.0.1 のみ、外からはつながらない)。
音の街(game.py)から呼ばれる。これだけでも動く: python app.py --open   画面: http://127.0.0.1:8765"""
import hashlib, json, os, re, shutil, socket, subprocess, sys, threading, time, traceback, urllib.parse, webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HERE = Path(__file__).resolve().parent
SONGS, WORK = HERE / "songs", HERE / "work"
PORT, MAX_SEC, MAX_BYTES = 8765, 15 * 60, 600 * 1024 * 1024
SCRIPTS = Path(sys.executable).parent
JOB = {"state": "idle", "step": "", "percent": 0, "title": "", "error": "", "id": ""}
LOCK, MIX_LOCK = threading.Lock(), threading.Lock()
PARTS = ("guitar", "drums", "bass", "piano", "vocals", "other")
JA = dict(guitar="ギター", drums="ドラム", bass="ベース", piano="キーボード", vocals="ボーカル", other="その他")
MIX = {"id": "", "stems": {}}                                                             # いま開いている曲の、パートごとの音


class UserError(Exception):
    """画面にそのまま見せる失敗"""


def ffmpeg(*args):
    import imageio_ffmpeg
    return subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), "-hide_banner", "-y", *map(str, args)], capture_output=True, text=True, encoding="utf8", errors="replace")


def peaks(d):
    """波形の表示に使う、1200点の音の大きさ"""
    f = d / "peaks.json"
    if not f.exists():
        import imageio_ffmpeg, numpy as np
        raw = subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), "-loglevel", "error", "-i", str(d / "song.mp3"), "-ac", "1", "-ar", "8000", "-f", "s16le", "-"], capture_output=True).stdout
        x = np.abs(np.frombuffer(raw, "<i2").astype("float32")); v = np.array([np.sqrt((c ** 2).mean()) for c in np.array_split(x, 1200)]); v = v / (v.max() or 1)
        f.write_text(json.dumps([round(float(a), 3) for a in v]), encoding="utf8")
    return f.read_bytes()


def mix(d, parts):
    """選んだパートだけを足した WAV"""
    import io, numpy as np, soundfile as sf
    from concurrent.futures import ThreadPoolExecutor
    with MIX_LOCK:
        if MIX["id"] != d.name:
            MIX.update(id="", stems={})
            with ThreadPoolExecutor(6) as ex: MIX.update(stems=dict(zip(PARTS, ex.map(lambda k: sf.read(str(d / f"{k}.flac"), dtype="int16")[0], PARTS))), id=d.name)
        st = MIX["stems"]
    x = np.zeros(st["guitar"].shape, "int32")
    for k in parts: x += st[k]
    f = io.BytesIO(); sf.write(f, np.clip(x, -32768, 32767).astype("int16"), 44100, format="WAV", subtype="PCM_16"); return f.getvalue()


def cover(src, d):
    """曲の画像を cover.jpg に残す。動画に付いていた画像 → 埋め込みのジャケット → 動画の1コマ の順に探す。無くても、失敗しても、曲の取り込みは続ける"""
    out, tmp = d / "cover.jpg", d / "cover.tmp.jpg"
    if out.exists(): return
    try:
        take = lambda f, *pick: ffmpeg(*pick[:-1], "-i", f, *pick[-1], "-an", "-frames:v", 1, "-vf", "scale='min(1280,iw)':-2", "-pix_fmt", "yuvj420p", "-q:v", 3, tmp).returncode == 0 and tmp.exists() and tmp.stat().st_size > 0
        done = any(take(f, ()) for f in sorted(src.parent.glob("dl.*")) if f.suffix.lower() in (".jpg", ".jpeg", ".png", ".webp"))
        if not done:
            info = ffmpeg("-i", src).stderr; video = re.findall(r"Stream #(0:\d+).*?: Video: (.*)", info)
            art = [n for n, t in video if "attached pic" in t]; film = [n for n, t in video if "attached pic" not in t]; m = re.search(r"Duration: (\d+):(\d+):(\d+)", info)
            if art: done = take(src, ("-map", art[0]))
            if not done and film: sec = sum(int(v) * k for v, k in zip(m.groups(), (3600, 60, 1))) if m else 0; done = take(src, "-ss", round(sec * .3), ("-map", film[0]))   # 頭は真っ黒なことが多いので、3割のところ
        if done: tmp.replace(out)
    except Exception as e: print("画像は取れませんでした:", repr(e), flush=True)
    finally: tmp.unlink(missing_ok=True)


def fetch(url):
    import imageio_ffmpeg, yt_dlp
    opts = {"format": "bestaudio/best", "noplaylist": True, "playlist_items": "1", "outtmpl": str(WORK / "dl.%(ext)s"), "quiet": True, "noprogress": True, "writethumbnail": True,
            "ffmpeg_location": imageio_ffmpeg.get_ffmpeg_exe(), "js_runtimes": {"node": {}},
            "match_filter": yt_dlp.utils.match_filter_func(f"!is_live & duration <=? {MAX_SEC}")}
    try:
        with yt_dlp.YoutubeDL(opts) as y:
            info = y.extract_info(url, download=True)
            if info and info.get("entries") is not None: info = next(iter(info["entries"]), None)
    except yt_dlp.utils.DownloadError as e:
        raise UserError("この URL からは取り込めませんでした。音源ファイルなら、そのまま落とせます。") from e
    done = (info or {}).get("requested_downloads")
    if not done: raise UserError("15分を超える動画と、配信中の動画は取り込めません。")
    return Path(done[0]["filepath"]), info.get("title") or "無題"


def analyse(src, title):
    import librosa, numpy as np, soundfile as sf
    from chords import detect
    JOB.update(step="音源を読み込んでいます", percent=3, title=title)
    wav = WORK / "song.wav"; r = ffmpeg("-i", src, "-vn", "-ac", "2", "-ar", "44100", "-t", MAX_SEC, wav)
    if r.returncode or not wav.exists() or sf.info(str(wav)).duration < 5: raise UserError("音を読み取れませんでした。音源か動画のファイルか、確かめてください。")
    tag = re.search(r"^\s+title\s+: (.+)$", r.stderr, re.M)
    if tag and not JOB["from_url"]: title = tag.group(1).strip()
    sid = hashlib.sha1(wav.read_bytes()).hexdigest()[:12]; JOB["title"] = title
    if (SONGS / sid / "song.json").exists(): cover(src, SONGS / sid); return sid            # 前に読み込んだ曲。画像だけ、無ければ足す

    # モデルを取り込み済みなら、外に一切つながない(既定では、毎回 Hugging Face に更新を確かめに行く)
    hub = Path(os.environ.get("HF_HOME", Path.home() / ".cache" / "huggingface")) / "hub" / "models--adefossez--HTDemucs-6s"
    env = {**os.environ, "PYTHONUTF8": "1", "HF_HUB_DISABLE_TELEMETRY": "1", **({"HF_HUB_OFFLINE": "1"} if any(hub.glob("snapshots/*/*.safetensors")) else {})}
    JOB.update(step="歌、ドラム、ベース、ギターに分けています", percent=6)
    p = subprocess.Popen([str(SCRIPTS / "demucs.exe"), "-n", "htdemucs_6s", "-d", "cpu", "-o", str(WORK / "stems"), "--filename", "{stem}.{ext}", str(wav)],
                         stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, env=env)
    buf = b""
    while chunk := p.stderr.read(64):
        buf = (buf + chunk)[-3000:]; m = re.findall(rb"(\d+)%\|", buf)
        if m: JOB["percent"] = 6 + int(int(m[-1]) * .78)
    if p.wait(): raise RuntimeError(buf.decode("utf8", "replace")[-600:])

    JOB.update(step="コードを聞き取っています", percent=86)
    stems = {f.stem: f for f in (WORK / "stems" / "htdemucs_6s").glob("*.wav")}
    load = lambda f: librosa.load(str(f), sr=22050, mono=True)[0]
    res = detect({k: load(f) for k, f in stems.items() if k not in ("vocals", "drums")}, load(wav))

    JOB.update(step="練習用の音を用意しています", percent=94)
    tmp = WORK / "result"; tmp.mkdir()
    if ffmpeg("-i", wav, "-b:a", "192k", tmp / "song.mp3").returncode: raise RuntimeError("mp3 への変換に失敗")
    level = {}
    for k in PARTS:
        x, sr = sf.read(str(stems[k]), dtype="float32"); n = len(x); level[k] = float(np.sqrt((x ** 2).mean())); sf.write(str(tmp / f"{k}.flac"), x, sr, subtype="PCM_16")
    top = max(level.values()) or 1; res["quiet"] = [k for k in PARTS if level[k] < top * .04]      # ほとんど鳴っていないパート
    res.update(id=sid, title=title, duration=round(n / sr, 2), auto={"chords": res["chords"], "phase": res["phase"]}, capo=0, meter=4, added=time.strftime("%Y-%m-%d %H:%M"))
    (tmp / "song.json").write_text(json.dumps(res, ensure_ascii=False), encoding="utf8"); cover(src, tmp)
    SONGS.mkdir(exist_ok=True); shutil.move(str(tmp), str(SONGS / sid)); return sid


def work(kind, value, title):
    try:
        if kind == "url": JOB.update(step="動画の音を取り込んでいます", percent=1); src, title = fetch(value)
        else: src = value
        sid = analyse(src, title); JOB.update(state="done", percent=100, step="できました", id=sid)
    except UserError as e: JOB.update(state="error", error=str(e))
    except Exception:
        traceback.print_exc(); JOB.update(state="error", error="途中で失敗しました。詳しい内容は、一緒に開いた黒い画面に出ています。")
    finally: shutil.rmtree(WORK, ignore_errors=True)


def claim(kind, title):
    """1曲ずつ処理する。処理中なら False"""
    with LOCK:
        if JOB["state"] in ("run", "upload"): return False
        shutil.rmtree(WORK, ignore_errors=True); WORK.mkdir(parents=True)
        JOB.update(state="upload", step="受け取っています", percent=0, title=title, error="", id="", from_url=kind == "url"); return True


class App(BaseHTTPRequestHandler):
    def log_message(self, *a): pass

    def send(self, body, code=200, kind="application/json; charset=utf-8"):
        if not isinstance(body, bytes): body = json.dumps(body, ensure_ascii=False).encode()
        self.send_response(code)
        for k, v in (("Content-Type", kind), ("Content-Length", len(body)), ("Cache-Control", "no-store"), ("X-Content-Type-Options", "nosniff"),
                     ("Content-Security-Policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; media-src 'self' blob:; frame-ancestors 'self'")): self.send_header(k, str(v))
        self.end_headers(); self.wfile.write(body)

    def ok_host(self):                                                                     # よそのサイトから、このアプリを操作させない
        return self.headers.get("Host") in (f"127.0.0.1:{PORT}", f"localhost:{PORT}")

    def song(self, sid):
        f = SONGS / sid / "song.json"; return f if re.fullmatch(r"[0-9a-f]{12}", sid) and f.exists() else None

    def do_GET(self):
        if not self.ok_host(): return self.send({"error": "host"}, 403)
        path = urllib.parse.urlparse(self.path).path; part = path.strip("/").split("/")
        if path == "/": return self.send((HERE / "app.html").read_bytes(), kind="text/html; charset=utf-8")
        if path == "/api/job": return self.send(JOB)
        if path == "/api/songs":
            s = [json.loads(f.read_text(encoding="utf8")) for f in SONGS.glob("*/song.json")]
            return self.send([{k: x[k] for k in ("id", "title", "duration", "added", "key", "tempo")} for x in sorted(s, key=lambda x: x["added"], reverse=True)])
        if part[:2] == ["api", "songs"] and len(part) == 3 and (f := self.song(part[2])): return self.send(f.read_bytes())
        if part[:2] == ["api", "songs"] and part[3:] == ["peaks"] and (f := self.song(part[2])): return self.send(peaks(f.parent))
        if part[0] == "media" and len(part) == 3 and (f := self.song(part[1])):
            if part[2] == "song.mp3": return self.send((f.parent / part[2]).read_bytes(), kind="audio/mpeg")
            if not (f.parent / "guitar.flac").exists(): return self.send({"error": "前の版で作った曲です。もう一度入れ直すと、パートを選べます。"}, 409)
            if part[2][:-4] in PARTS and part[2].endswith(".wav"): return self.send(mix(f.parent, [part[2][:-4]]), kind="audio/wav")
            if part[2] == "mix.wav":
                want = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query).get("parts", [""])[0].split(",")
                return self.send(mix(f.parent, [k for k in PARTS if k in want]), kind="audio/wav")
        self.send({"error": "ありません"}, 404)

    def do_POST(self):
        if not self.ok_host() or self.headers.get("X-App") != "1": return self.send({"error": "host"}, 403)
        u = urllib.parse.urlparse(self.path); part = u.path.strip("/").split("/"); size = int(self.headers.get("Content-Length") or 0)
        if u.path == "/api/upload":
            name = urllib.parse.parse_qs(u.query).get("name", ["曲"])[0]; title = re.sub(r"^\d{1,3}[\s._-]+", "", Path(name).stem) or "無題"
            if not 0 < size <= MAX_BYTES: self.close_connection = True; return self.send({"error": "ファイルが空か、大きすぎます(600MBまで)。"}, 400)
            if not claim("file", title): self.close_connection = True; return self.send({"error": "いま別の曲を処理しています。終わってから入れてください。"}, 409)
            f = WORK / ("in" + re.sub(r"[^.a-z0-9]", "", Path(name).suffix.lower())); left = size
            try:
                with open(f, "wb") as o:
                    while left and (b := self.rfile.read(min(left, 1 << 20))): o.write(b); left -= len(b)
                if left: raise OSError("途中で切れた")
            except OSError: JOB.update(state="error", error="ファイルの受け取りが途中で止まりました。"); return self.send(JOB, 400)
            JOB["state"] = "run"; threading.Thread(target=work, args=("file", f, title), daemon=True).start(); return self.send(JOB)
        body = json.loads(self.rfile.read(min(size, 1 << 20)) or b"{}")
        if u.path == "/api/url":
            url = str(body.get("url", "")).strip()
            if not re.match(r"https?://\S+$", url): return self.send({"error": "https:// から始まる URL を貼ってください。"}, 400)
            if not claim("url", "動画"): return self.send({"error": "いま別の曲を処理しています。終わってから入れてください。"}, 409)
            JOB["state"] = "run"; threading.Thread(target=work, args=("url", url, "動画"), daemon=True).start(); return self.send(JOB)
        if part[:2] == ["api", "songs"] and len(part) in (3, 4) and (f := self.song(part[2])):
            if part[3:] == ["delete"]: MIX.update(id="", stems={}) if MIX["id"] == part[2] else None; shutil.rmtree(f.parent); return self.send({"ok": True})
            s = json.loads(f.read_text(encoding="utf8")); name = r"([A-G]#?m?|-)"
            c = body.get("chords", s["chords"]); un = body.get("unsure", s["unsure"]); t = str(body.get("title", s["title"])).strip()[:120] or s["title"]
            num = {k: body.get(k, s[k]) for k in ("phase", "capo", "meter")}
            good = (isinstance(c, list) and len(c) == len(s["beats"]) and all(isinstance(x, str) and re.fullmatch(name, x) for x in c) and isinstance(un, list) and len(un) == len(c)
                    and all(isinstance(v, int) for v in num.values()) and num["meter"] in (3, 4) and 0 <= num["phase"] < num["meter"] and 0 <= num["capo"] <= 9)
            if not good: return self.send({"error": "保存できない内容です。"}, 400)
            s.update(num, chords=c, unsure=[bool(x) for x in un], title=t); tmp = f.with_suffix(".tmp"); tmp.write_text(json.dumps(s, ensure_ascii=False), encoding="utf8"); tmp.replace(f)
            return self.send({"ok": True})
        self.send({"error": "ありません"}, 404)


class Server(ThreadingHTTPServer):
    allow_reuse_address = False                                                            # Windows で二重に起動しないように


if __name__ == "__main__":
    url = f"http://127.0.0.1:{PORT}"
    with socket.socket() as s: running = s.connect_ex(("127.0.0.1", PORT)) == 0
    if not running:
        srv = Server(("127.0.0.1", PORT), App); print(f"楽曲分解: {url}\nこの画面を閉じると、アプリも終わります。", flush=True)
    if "--open" in sys.argv: webbrowser.open(url)
    if running: sys.exit("すでに動いています。ブラウザの画面を使ってください。")
    try: srv.serve_forever()
    except KeyboardInterrupt: pass
