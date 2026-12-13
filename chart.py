"""分けた音から、音ゲーの譜面(ノーツ)を作る。
パート(音): 0=ドラム 1=ベース 2=ギター 3=ボーカル
キー(叩く場所): 0=スネア 1=ハイハット 2=ギター低め 3=ギター高め 4=ボーカル 5=ベース 6=キック(スペース)。画面の並びは lanes.js"""
import json, sys
from pathlib import Path

VER = 4
KEYS = ["スネア", "ハイハット", "ギター低", "ギター高", "ボーカル", "ベース", "キック"]
PART = [0, 0, 2, 2, 3, 1, 0]; THUMB = 6; HAND = [0, 0, 0, 1, 1, 1, 2]
LANES = [("drums",), ("bass",), ("guitar", "piano", "other"), ("vocals",)]
LEVELS = {  # grid: 1拍を何個に割った位置まで使うか / nps: 1秒に置く数の目安 / gap: 同じキーの最短の間隔(秒) / multi: 指の同時押しの数(親指は別) / apart: 次の音までの最短 / thumb: キックの1秒の数
    "easy": dict(grid=2, nps=1.9, gap=0.42, multi=1, apart=0.22, thumb=0.8),
    "normal": dict(grid=4, nps=3.9, gap=0.21, multi=2, apart=0.1, thumb=1.5),
    "hard": dict(grid=4, nps=6.8, gap=0.115, multi=3, apart=0.085, thumb=2.4),
}


def load(d, names, sr=22050):
    import librosa, soundfile as sf
    y = None
    for k in names:
        x, r = sf.read(str(d / f"{k}.flac"), dtype="float32"); x = x.mean(axis=1) if x.ndim > 1 else x
        y = x if y is None else y + x
    return librosa.resample(y, orig_sr=r, target_sr=sr, res_type="soxr_qq"), sr


def onsets(y, sr):
    """音の出だし: [(時刻, 強さ0〜1)] と、音量の曲線"""
    import librosa, numpy as np
    hop = 256; env = librosa.onset.onset_strength(y=y, sr=sr, hop_length=hop); rms = librosa.feature.rms(y=y, frame_length=2048, hop_length=hop)[0]
    fr = librosa.onset.onset_detect(onset_envelope=env, sr=sr, hop_length=hop, delta=0.06, wait=4)
    if not len(fr) or rms.max() < 0.004: return [], rms, hop / sr
    top_e, top_r = np.percentile(env[fr], 95) or 1, np.percentile(rms, 95) or 1; out = []
    for f in fr:
        loud = rms[f:f + 8].max() / top_r
        if loud > 0.16: out.append((f * hop / sr, float(min(1, 0.6 * env[f] / top_e + 0.4 * min(1, loud)))))
    return out, rms, hop / sr


def melody(song_dir, part):
    """音の高さから拾った音符: [(始まり, 終わり, 強さ)]。歌やギターの、なめらかにつながった音も1つずつ分かれる"""
    import contextlib, io
    with contextlib.redirect_stdout(io.StringIO()):
        from basic_pitch import ICASSP_2022_MODEL_PATH
        from basic_pitch.inference import predict
        ev = predict(str(song_dir / f"{part}.flac"), ICASSP_2022_MODEL_PATH, onset_threshold=0.5, frame_threshold=0.3, minimum_note_length=80, minimum_frequency=80, maximum_frequency=1100)[2]
    return sorted((float(e[0]), float(e[1]), float(e[3]), int(e[2])) for e in ev if e[3] > 0.3)


def merge(on, notes):
    """音の出だしと音符をまとめる。ほぼ同時の和音は1つに数える: [(時刻, 強さ, 終わり)]"""
    top = max((n[2] for n in notes), default=1); ev = sorted([(a, 0.35 + 0.5 * v / top, b) for a, b, v, _ in notes] + [(t, v, t) for t, v in on]); out = []
    for t, v, e in ev:
        if out and t - out[-1][0] < 0.075: p = out[-1]; out[-1] = (p[0], min(1, max(p[1], v) + 0.08), max(p[2], e))
        else: out.append((t, v, e))
    return out


def make(song_dir):
    import numpy as np
    s = json.loads((song_dir / "song.json").read_text(encoding="utf8")); beats = np.array(s["beats"], float); dur = s["duration"]
    step = float(np.median(np.diff(beats)))
    while beats[-1] + step < dur: beats = np.append(beats, beats[-1] + step)
    grid = np.interp(np.arange((len(beats) - 1) * 4 + 1) / 4, np.arange(len(beats)), beats)     # 16分音符の位置
    cells, fx, pitch = [], [], []
    for lane, names in enumerate(LANES):
        y, sr = load(song_dir, names); on, rms, _ = onsets(y, sr); best = {}; notes = melody(song_dir, names[0]) if lane > 1 and rms.max() > 0.004 else []
        on = merge(on, notes)
        if on:
            near = np.array([int(np.abs(grid - t).argmin()) for t, _, _ in on]); diff = np.array([t for t, _, _ in on]) - grid[near]; shift = float(np.median(diff[np.abs(diff) < step / 8])) if (np.abs(diff) < step / 8).any() else 0.0
            for (t, v, e), g in zip(on, near):
                if v > best.get(g, (0, 0))[1]: best[g] = (t, v, e)
            # 拍がゆれない曲は、きれいな位置にそろえる。ゆれる曲は、実際に鳴った時刻のまま
            best = {g: ((grid[g] + shift) if s.get("steady") and abs(t - grid[g] - shift) < 0.07 else t, v, e) for g, (t, v, e) in best.items()}
        if lane == 2: pitch = notes
        if lane == 0: beat_shift = shift if on else 0.0
        cells.append(best); fx.append([[round(float(t), 3), round(v, 2)] for _, (t, v, _) in sorted(best.items())])
    long = stretch(cells[3], sustains(song_dir, max(0.45, step * 0.85)), grid)
    hi, lo = split_guitar(cells[2], pitch, s, grid); d = drums(song_dir, beats, grid, cells[0], beat_shift); keys = [d["S"], d["H"], lo, hi, cells[3], cells[1], d["K"]]
    return dict(ver=VER, id=s["id"], title=s["title"], duration=dur, tempo=s["tempo"], key=s["key"], beats=[round(float(b), 3) for b in beats], phase=s["phase"], meter=s["meter"],
                chords=s["chords"], fx=fx, levels={k: pick(keys, long, grid, s, step, **v) for k, v in LEVELS.items()})


def sustains(song_dir, least, tol=1.6, hop=512):
    """歌を伸ばしている所: [(始まり, 終わり)]。声の高さを追い、高さがほぼ同じまま、とぎれず、言い直しもなく続いた所だけ"""
    import librosa, numpy as np
    y, sr = load(song_dir, ("vocals",)); m, _, _ = librosa.pyin(y, sr=sr, fmin=80, fmax=1000, frame_length=2048, hop_length=hop, resolution=0.2)
    rms = librosa.feature.rms(y=y, frame_length=1024, hop_length=hop)[0]; n = min(len(m), len(rms)); m = librosa.hz_to_midi(m[:n]); rms = rms[:n]
    if rms.max() < 0.004: return []
    ok = ~np.isnan(m) & (rms > np.percentile(rms, 95) * 0.12); cut = {round(t * sr / hop) for t, v in onsets(y, sr)[0] if v > 0.5}; out = []; i = 0
    while i < n:
        if not ok[i]: i += 1; continue
        vals, end, miss, j = [m[i]], i, 0, i + 1
        while j < n and not (j - i > 6 and j in cut) and rms[j] >= 0.3 * np.median(rms[max(i, j - 20):j + 1]):
            a = max(i, j - 4)
            if ok[j] and abs(np.median(m[a:j + 5][ok[a:j + 5]]) - np.median(vals[-40:])) < tol: vals.append(m[j]); end = j; miss = 0
            else:
                miss += 1
                if miss > 4: break
            j += 1
        if (end - i) * hop / sr >= least: out.append((i * hop / sr, end * hop / sr)); i = end + 1
        else: i += 2
    return out


def stretch(cell, long, grid):
    """伸ばしている所を、1つの長い音符にする。その途中の音符は消す。戻り値は、長い音符の位置"""
    import numpy as np
    out = {}
    for a, b in long:
        near = [g for g, (t, _, _) in cell.items() if a - 0.2 <= t <= a + 0.12]; g = min(near, key=lambda g: abs(cell[g][0] - a)) if near else int(np.abs(grid - a).argmin())
        t = cell[g][0] if g in cell else float(a); v = max(0.8, cell[g][1] if g in cell else 0)
        for k in [k for k, x in cell.items() if t < x[0] < b - 0.08]: del cell[k]; out.pop(k, None)
        cell[g] = (t, v, b); out[g] = b
    return out


def drums(song_dir, beats, grid, part, shift):
    """ドラムを、スネア・ハイハット・キックに分ける(聞き分けは「楽曲分解」の drums.py)"""
    import soundfile as sf
    sys.path.insert(0, str(Path(__file__).resolve().parent / "band-tab")); import drums as D
    y, _ = sf.read(str(song_dir / "drums.flac"), dtype="float32"); y = y.mean(axis=1) if y.ndim > 1 else y
    if abs(y).max() < 0.01: return {k: {} for k in "SHK"}
    hit, vel, _ = D.detect(y, beats); out = {}
    for k in "SHK": out[k] = {g: (part[g][0] if g in part else float(grid[g] + shift), float(min(1, 0.35 + 0.6 * vel[k][g])), 0.0) for g in range(min(len(grid), len(hit[k]))) if hit[k][g] and (k == "H" or g in part or vel[k][g] > 0.5)}
    return out


def split_guitar(cell, notes, s, grid):
    """ギターを、高めの音と低めの音に分ける。前後2小節の真ん中の高さより上か下か。高さが分からない所は、拍の表を低め、裏を高めにする"""
    import bisect, statistics
    at = [n[0] for n in notes]; top = {}
    for g, (t, _, _) in cell.items():
        near = [n[3] for n in notes[bisect.bisect_left(at, t - 0.06):bisect.bisect_right(at, t + 0.09)]]
        if near: top[g] = max(near)
    hi, lo, gs, prev, side = {}, {}, sorted(cell), None, 0; span = 8 * s["meter"]; tg = sorted(top)
    for g in gs:
        if g in top:
            mid = statistics.median(top[k] for k in tg[bisect.bisect_left(tg, g - span):bisect.bisect_right(tg, g + span)])
            if top[g] != prev: side = 1 if top[g] > mid or (top[g] == mid and prev is not None and top[g] > prev) else 0     # 同じ音が続くときは、同じキーのまま
            prev = top[g]
        else: side = 1 if g % 4 else 0
        (hi if side else lo)[g] = cell[g]
    return hi, lo


def pick(cells, long, pos16, s, step, *, grid, nps, gap, multi, apart, thumb):
    n = len(cells); bar = 4 * s["meter"]; start = 4 * s["phase"] - bar; chosen = []; last = [-9.0] * n; taken = []
    top = [sorted(v for _, v, _ in c.values())[int(len(c) * 0.9)] if c else 1 for c in cells]              # 音の大きさは、キーごとにそろえて比べる
    for b0 in range(start, len(pos16), bar):
        span = range(max(b0, 0), min(b0 + bar, len(pos16))); sing = sum(g in cells[4] for g in span) >= 2; cand, kick = [], []
        for lane, c in enumerate(cells):
            for g in span:
                if g not in c or (g % (4 // grid) and not (lane == 4 and g in long)): continue
                t, v, _ = c[g]; pos = 1.0 if (g - b0) % 8 == 0 else 0.85 if g % 4 == 0 else 0.65 if g % 2 == 0 else 0.45
                lead = 0.22 if PART[lane] == (3 if sing else 2) else 0.05 if PART[lane] == 2 else 0.12 if lane == 5 else 0      # 歌っているところは歌、間奏はギターを主役にする
                if lane == 4 and g in long: lead += 0.35                                                                     # 伸ばす所は、優先して入れる
                if t > 1.5: (kick if lane == THUMB else cand).append((min(1, v / top[lane]) * 0.5 + pos * 0.45 + lead, g, lane, t))
        quota = round(nps * step * s["meter"]); got = []; pile = {}; used = [0] * n; hand = [0, 0, 0]
        while cand and len(got) < quota:
            i = max(range(len(cand)), key=lambda i: cand[i][0] + (0.2 if not used[cand[i][2]] else 0) - (0.17 if multi == 1 else 0.11 if multi == 2 else 0.07) * used[cand[i][2]] - (0.22 if multi < 3 else 0.15) * pile.get(cand[i][1], 0) - 0.05 * (hand[HAND[cand[i][2]]] - hand[1 - HAND[cand[i][2]]])); _, g, lane, t = cand.pop(i)
            if t - last[lane] < gap or any(x[1] == lane and abs(x[0] - t) < gap for x in got): continue
            near = [x for x in got + taken[-8:] if abs(x[0] - t) < apart]
            if len(near) >= multi or any(x[2] != g for x in near) or sum(HAND[x[1]] == HAND[lane] for x in near) > 1: continue                            # 同時押しは、同じ位置のときだけ
            got.append((t, lane, g)); pile[g] = pile.get(g, 0) + 1; used[lane] += 1; hand[HAND[lane]] += 1
        low = []
        for _, g, lane, t in sorted(kick, reverse=True):
            if len(low) < round(thumb * step * s["meter"]) and t - last[THUMB] >= gap * 1.2 and all(abs(x[0] - t) >= gap * 1.2 for x in low) and not any(x[2] != g and abs(x[0] - t) < apart * 0.9 for x in got): low.append((t, lane, g))
        for x in sorted(got): taken.append(x)
        low = [x for x in low if multi > 2 or pile.get(x[2], 0) < 2]                                    # 「むずかしい」以外は、キックを足しても2つまで
        for x in sorted(got + low): chosen.append([x[0], x[1], x[2], 0.0]); last[x[1]] = x[0]
    chosen.sort(key=lambda x: (x[2], x[1])); first = {}
    for x in chosen: x[0] = first.setdefault(x[2], x[0])                                   # 同じ位置の音は、ぴったり同時にする
    chosen.sort(); keep = []; prev = -9.0; last = [-9.0] * n
    for x in chosen:                                                                       # 拍がゆれる曲で、近づきすぎた音を外す
        if x[0] - last[x[1]] < gap * 0.9 or 0 < x[0] - prev < apart * 0.9: continue
        keep.append(x); prev = last[x[1]] = x[0]
    chosen = keep
    for i, x in enumerate(chosen):                                                         # 歌は、伸ばしている所を長押しに。ギターは、本当に2拍以上のびている1つの音だけ
        t, lane, g, _ = x
        nxt = next((y[0] for y in chosen[i + 1:] if y[1] == lane), 1e9)
        if lane == 4 and g in long:
            if min(long[g], nxt - 0.16) - t >= 0.35: x[3] = min(long[g], nxt - 0.16) - t
        if lane not in (2, 3): continue
        both = {**cells[2], **cells[3]}; inner = min((both[k][0] for k in range(g + 1, g + 40) if k in both and both[k][1] > 0.6), default=1e9)
        hold = min(cells[lane][g][2], nxt - 0.2, inner - 0.1, t + step * 8) - t
        if hold >= step * 1.9: x[3] = hold
    return [[round(float(t), 3), lane, round(float(h), 3)] for t, lane, _, h in chosen]


if __name__ == "__main__":
    for d in sorted((Path(__file__).resolve().parent / "songs").iterdir()):
        c = make(d); print(c["title"], c["duration"], "秒")
        for k, v in c["levels"].items(): print("  ", k, len(v), "個", "キー別", dict(zip(KEYS, [sum(n[1] == i for n in v) for i in range(7)])), "左/右", [sum(HAND[n[1]] == h for n in v) for h in (0, 1)], "長押し", sum(n[2] > 0 for n in v), "毎秒", round(len(v) / c["duration"], 2), "最短間隔", round(min((b[0] - a[0] for a, b in zip(v, v[1:]) if b[0] - a[0] > 0.001), default=0), 3))
