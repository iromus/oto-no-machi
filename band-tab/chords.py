"""分けた音(歌とドラム以外)から、1拍ごとのコードを決める。メジャーとマイナーだけ。"""
import librosa, numpy as np
NAMES = "C C# D D# E F F# G G# A A# B".split()
SR, HOP = 22050, 512
LABELS = [n for n in NAMES] + [n + "m" for n in NAMES] + ["-"]


def find_beats(y):
    """拍の時刻。テンポが一定なら等間隔の格子、揺れる演奏(ライブなど)なら検出した拍をそのまま使う"""
    on = librosa.onset.onset_strength(y=y, sr=SR, hop_length=HOP); t = librosa.times_like(on, sr=SR, hop_length=HOP); dur = len(y) / SR
    tempo, b = librosa.beat.beat_track(onset_envelope=on, sr=SR, hop_length=HOP, units="time", trim=False); tempo = float(np.atleast_1d(tempo)[0]) or 120.0
    half = tempo > 160
    if half: tempo /= 2
    z = on - on.mean(); pulse = lambda bpm, m=slice(None): (z[m] * np.exp(-2j * np.pi * t[m] * bpm / 60)).sum()
    bpm = float(max(np.arange(tempo * .97, tempo * 1.03, .01), key=lambda v: abs(pulse(v))))
    parts = [pulse(bpm, (t >= a) & (t < a + dur / 6)) for a in np.arange(6) * dur / 6]           # 曲を6つに分けて、拍の位置がそろうか
    steady = abs(sum(parts)) / (sum(abs(p) for p in parts) + 1e-9)
    if steady > .8 or len(b) < 8:
        beat = 60 / bpm; first = float(-np.angle(pulse(bpm)) / (2 * np.pi) % 1) * beat
        return np.arange(first, dur, beat), bpm, True
    b = b[::2] if half else b
    return np.asarray(b), 60 / float(np.median(np.diff(b))), False


def detect(stems, y_all):
    """stems: {'guitar': 波形, 'bass': ..., ...}(22050Hz、モノラル)"""
    beats, bpm, steady = find_beats(y_all)
    harm = sum(stems[k] for k in ("guitar", "bass", "piano", "other") if k in stems); tune = librosa.estimate_tuning(y=harm, sr=SR)
    up = librosa.feature.chroma_cqt(y=harm, sr=SR, hop_length=HOP, tuning=tune, fmin=librosa.note_to_hz("E2"), n_octaves=5, norm=None)
    lo = librosa.feature.chroma_cqt(y=stems.get("bass", harm), sr=SR, hop_length=HOP, tuning=tune, fmin=librosa.note_to_hz("C1"), n_octaves=3, norm=None)
    edges = np.append(beats, beats[-1] + 60 / bpm); fr = librosa.time_to_frames(edges, sr=SR, hop_length=HOP)
    def sync(c): return np.stack([np.median(c[:, a:max(a + 1, min(z, c.shape[1]))], axis=1) if a < c.shape[1] else np.zeros(12) for a, z in zip(fr, fr[1:])])
    U, B = sync(up), sync(lo); level = U.sum(1); quiet = level < np.percentile(level, 90) * .06
    U = U / (np.linalg.norm(U, axis=1, keepdims=True) + 1e-9); B = B / (np.linalg.norm(B, axis=1, keepdims=True) + 1e-9)
    T = np.zeros((24, 12))
    for r in range(12):
        for m, third in ((0, 4), (12, 3)): T[r + m, r], T[r + m, (r + third) % 12], T[r + m, (r + 7) % 12] = 1, .8, .9
    T /= np.linalg.norm(T, axis=1, keepdims=True); Z = lambda x: x - x.mean(-1, keepdims=True)
    E = Z(U) @ Z(T).T / (np.linalg.norm(Z(U), axis=1, keepdims=True) * np.linalg.norm(Z(T), axis=1) + 1e-9) + .30 * np.hstack([B, B])
    tot = np.exp(4 * E).mean(0); key = max(range(12), key=lambda k: sum(tot[(k + i) % 12] for i in (0, 5, 7)) + sum(tot[12 + (k + i) % 12] for i in (2, 4, 9)))
    home = [(key + i) % 12 for i in (0, 5, 7)] + [12 + (key + i) % 12 for i in (2, 4, 9)]; E[:, home] += .06        # その調でよく使うコードを少しだけ優先
    E = np.hstack([E, np.where(quiet, 2.0, -1.0)[:, None]]); n, S = E.shape
    def viterbi(phase):
        cost = {0: .25, 2: .45}; D = E[0].copy(); back = np.zeros((n, S), int)                                       # 変わりやすさ: 小節の頭 > 3拍目 > ほかの拍
        for i in range(1, n):
            c = cost.get((i - phase) % 4, .95); j = D.argmax(); sw = D[j] - c; back[i] = np.where(D >= sw, np.arange(S), j); D = np.maximum(D, sw) + E[i]
        p = [int(D.argmax())]
        for i in range(n - 1, 0, -1): p.append(back[i][p[-1]])
        return D.max(), p[::-1]
    runs = [viterbi(k) for k in range(4)]; phase = int(np.argmax([r[0] for r in runs])); path = runs[phase][1]
    sure = np.ones(n)                                                                                               # 同じコードが続く区間ごとに、2番手との差を見る
    i = 0
    while i < n:
        j = i
        while j < n and path[j] == path[i]: j += 1
        m = E[i:j].mean(0); o = np.delete(m, path[i]).max(); sure[i:j] = m[path[i]] - o; i = j
    return {"tempo": round(bpm, 2), "steady": steady, "beats": [round(float(b), 3) for b in beats], "phase": phase, "key": NAMES[key],
            "chords": [LABELS[p] for p in path], "unsure": [bool(s < .05 and path[k] != 24) for k, s in enumerate(sure)]}
