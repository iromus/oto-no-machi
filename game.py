"""音の街: 曲を入れて、分けて、夜の街で叩いて遊ぶゲーム。この PC の中だけで動く(127.0.0.1 のみ)。
曲を分ける処理と「じっくり聴く」の画面は、「楽曲分解」(band-tab/app.py)をそのまま呼ぶ。曲は songs/ に入る。
使い方: start.bat を開く(または python game.py --open)   画面: http://127.0.0.1:8770(port.txt があれば、その番号)"""
import base64, hashlib, io, json, re, socket, sys, threading, webbrowser
from http.server import ThreadingHTTPServer
from pathlib import Path

import chart

sys.path.insert(0, str(Path(__file__).resolve().parent / "band-tab"))
import app as bunkai                                                                      # 楽曲分解

HERE = Path(__file__).resolve().parent
SONGS, CACHE = HERE / "songs", HERE / "cache"
PORT, LOCK = int((HERE / "port.txt").read_text().strip()) if (HERE / "port.txt").is_file() else 8770, threading.Lock()
KIND = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8"}
IMAGE = {".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp"}
AUDIO = {".mp3": "audio/mpeg", ".flac": "audio/flac"}
bunkai.PORT, bunkai.WORK, bunkai.SONGS = PORT, CACHE / "work", SONGS                                              # 単体の楽曲分解と、作業場所がぶつからないようにする
# 「じっくり聴く」を、街の色に合わせる
CITY = """<style>:root{color-scheme:dark;--bg:#0d0a26;--panel:#171235;--ink:#f3f0ff;--soft:#b9b2dc;--line:#3a3268;--now:#ff4fa3;--now-ink:#24031a;--loop:#3d1c45;--stage:#1c1642;--stage-ink:#f3f0ff;--stage-soft:#b9b2dc;--stage-line:#41377a;--stage-now:#ff77b9;--warn:#ff9aa4}#add,#back{display:none}@media(max-width:1060px){#mixer{grid-template-columns:repeat(3,minmax(0,1fr))!important}}</style>"""
NAMES = ("drums", "bass", "guitar", "vocals")


def song_dir(sid):
    d = SONGS / sid
    return d if re.fullmatch(r"[0-9a-f]{12}", sid) and (d / "song.json").exists() and (d / "guitar.flac").exists() else None


def song_list():
    out = []
    for d in SONGS.iterdir() if SONGS.exists() else []:
        if song_dir(d.name):
            s = json.loads((d / "song.json").read_text(encoding="utf8")); f = d / "cover.jpg"; out.append({**{k: s[k] for k in ("id", "title", "duration", "tempo", "key", "added")}, "cover": int(f.stat().st_mtime) if f.exists() else 0})   # cover: 画像の日時。無ければ 0
    return sorted(out, key=lambda x: x["added"], reverse=True)


def get_chart(d):
    f = CACHE / f"{d.name}.json"
    with LOCK:
        if f.exists() and json.loads(f.read_text(encoding="utf8")).get("ver") == chart.VER: return f.read_bytes()
        CACHE.mkdir(exist_ok=True); f.write_text(json.dumps(chart.make(d), ensure_ascii=False), encoding="utf8")
    return f.read_bytes()


def part_wav(d, lane):
    """レーンの音。ギターのレーンは、ギター+キーボード+その他をまとめる"""
    import numpy as np, soundfile as sf
    x = sum(sf.read(str(d / f"{k}.flac"), dtype="int16")[0].astype("int32") for k in chart.LANES[lane])
    f = io.BytesIO(); sf.write(f, np.clip(x, -32768, 32767).astype("int16"), 44100, format="WAV", subtype="PCM_16"); return f.getvalue()


def inline_hash(html):
    """画面に直接書いたスクリプトの指紋。CSP で、これ以外の直接書きを動かさない"""
    return " ".join("'sha256-" + base64.b64encode(hashlib.sha256(x.replace(b"\r\n", b"\n")).digest()).decode() + "'" for x in re.findall(rb"<script(?![^>]*\ssrc=)[^>]*>(.*?)</script>", html, re.S))


class Game(bunkai.App):
    protocol_version = "HTTP/1.1"

    def log_message(self, *a): pass

    def send(self, body, code=200, kind="application/json; charset=utf-8", script=""):
        if not isinstance(body, bytes): body = json.dumps(body, ensure_ascii=False).encode("utf8")
        self.send_response(code)
        for k, v in {"Content-Type": kind, "Content-Length": str(len(body)), "Cache-Control": "no-cache", "X-Content-Type-Options": "nosniff", "Cross-Origin-Resource-Policy": "same-origin", "Referrer-Policy": "no-referrer",
                     "Content-Security-Policy": f"default-src 'self'; connect-src 'self' blob:; script-src 'self' {script}; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"}.items(): self.send_header(k, v)
        self.end_headers()
        try: self.wfile.write(body)
        except OSError: pass

    def do_GET(self):
        if self.headers.get("Host") not in (f"127.0.0.1:{PORT}", f"localhost:{PORT}"): return self.send({"error": "host"}, 403)
        path = self.path.split("?")[0]; part = path.strip("/").split("/")
        if not re.fullmatch(r"/[\w./-]*", path, re.A) or ".." in path: return self.send({"error": "ありません"}, 404)      # フォルダの外や、別の PC を指す書き方は、調べる前に断る
        try:
            if path == "/": html = (HERE / "index.html").read_bytes(); return self.send(html, kind=KIND[".html"], script=inline_hash(html))
            if path == "/api/songs": return self.send(song_list())
            if path == "/api/model": return self.send(sorted(f.name for f in (HERE / "model").glob("*.vrm*") if f.suffix in (".vrm", ".vrma")))      # おどる子と動きは、置いてある分だけ使う
            if path == "/kiku": return bunkai.App.send(self, (bunkai.HERE / "app.html").read_bytes().replace(b"</head>", CITY.encode() + b"</head>", 1), kind=KIND[".html"])
            if path == "/api/job" or path.startswith(("/api/songs/", "/media/")): return super().do_GET()
            if part[:1] == ["song"] and len(part) == 3 and (d := song_dir(part[1])):
                if part[2] == "chart": return self.send(get_chart(d))
                if part[2] == "cover" and (f := d / "cover.jpg").is_file(): return self.send(f.read_bytes(), kind=IMAGE[".jpg"])
                if part[2][:-4] in NAMES and part[2].endswith(".wav"): return self.send(part_wav(d, NAMES.index(part[2][:-4])), kind="audio/wav")
            f = (HERE / path.lstrip("/")).resolve()
            if f.parent == HERE / "model" and f.suffix in (".vrm", ".vrma") and f.is_file(): return self.send(f.read_bytes(), kind="model/gltf-binary")
            if f.suffix in IMAGE and any(f.is_relative_to(HERE / k) for k in ("img", "city")) and f.is_file(): return self.send(f.read_bytes(), kind=IMAGE[f.suffix])
            if f.suffix in AUDIO and f.parent == HERE / "story" and f.is_file(): return self.send(f.read_bytes(), kind=AUDIO[f.suffix])
            if f.suffix == ".glb" and f.is_relative_to(HERE / "city") and f.is_file(): return self.send(f.read_bytes(), kind="model/gltf-binary")
            if f.suffix == ".js" and f.is_relative_to(HERE) and f.is_file(): return self.send(f.read_bytes(), kind=KIND[".js"])
        except Exception as e:
            print("エラー:", repr(e), flush=True); return self.send({"error": "曲を読み込めませんでした。"}, 500)
        self.send({"error": "ありません"}, 404)

    def do_POST(self):
        self.close_connection = True                                                       # 受け取らずに断ることがあるので、毎回つなぎ直す
        super().do_POST()


class Server(ThreadingHTTPServer):
    allow_reuse_address = False


if __name__ == "__main__":
    url = f"http://127.0.0.1:{PORT}"
    with socket.socket() as s: running = s.connect_ex(("127.0.0.1", PORT)) == 0
    if not running: srv = Server(("127.0.0.1", PORT), Game); print(f"{url}\nこの画面を閉じると、ゲームも終わります。", flush=True)
    if "--open" in sys.argv: webbrowser.open(url)
    if running: sys.exit(0)
    try: srv.serve_forever()
    except KeyboardInterrupt: pass
