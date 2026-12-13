"""分けたドラムの音から、キック・スネア・ハイハットを16分のマスごとに決める。
音の種類ごとの「見本」を一般的な形から始め、その曲のドラムに合わせて少しずつ直しながら(NMF)、重なった音を分ける。
スネアは、中くらいの高さ(700〜3500Hz)も同時に鳴ったときだけ認める。ハイハットは、9kHz より上の立ち上がりで見る。"""
import librosa, numpy as np
SR, HOP, NM = 44100, 256, 80
KINDS = "KSH"
TH = {"K": .28, "S": .48, "H": .12}                       # その曲の強い打音を1としたときの、拾う下限


def _templates(f):
    """1列目=打った瞬間、2列目=余韻。周波数 f ごとの、だいたいの形"""
    bump = lambda c, w: np.exp(-.5 * (np.log2(f / c) / w) ** 2); up = lambda c: 1 / (1 + (c / f) ** 6)
    K = [bump(65, .6) + .10 * bump(3000, 1.0), bump(58, .45) + 1e-3]
    S = [.8 * bump(210, .45) + .6 * bump(3500, 1.2), .35 * bump(200, .4) + .6 * bump(4500, 1.1)]
    H = [up(6500) + .02, up(7500) + .01]
    W = np.stack(K + S + H, 1) + 1e-4; return W / W.sum(0)


def activations(y, iters=60, adapt=.35):
    P = np.abs(librosa.stft(y, n_fft=2048, win_length=1024, hop_length=HOP)); M = librosa.filters.mel(sr=SR, n_fft=2048, n_mels=NM, fmin=30, fmax=16000)
    q = librosa.fft_frequencies(sr=SR, n_fft=2048); scale = np.percentile(P.max(0), 95) + 1e-9
    V = M @ P + 1e-6; f = librosa.mel_frequencies(NM + 2, fmin=30, fmax=16000)[1:-1]; V = V / np.percentile(V.sum(0), 99)
    W0 = _templates(f); W = W0.copy(); Hh = np.full((W.shape[1], V.shape[1]), V.sum(0) / W.shape[1])
    for i in range(iters):
        R = V / (W @ Hh + 1e-9); Hh *= (W.T @ R) / (W.sum(0)[:, None] + 1e-9)
        if i >= 10:
            R = V / (W @ Hh + 1e-9); W *= (R @ Hh.T) / (Hh.sum(1) + 1e-9); W /= W.sum(0); W = (1 - adapt) * W0 + adapt * W; W /= W.sum(0)
    b = lambda lo, hi: np.log1p(30 * P[(q >= lo) & (q < hi)] / scale).mean(0)
    return Hh, b(700, 3500), b(9000, 16000)


def detect(y, beats, th=TH, **kw):
    Hh, mid, high = activations(y, **kw); beats = np.asarray(beats, float); step = np.median(np.diff(beats)) / 4
    g = np.concatenate([np.linspace(a, b, 4, endpoint=False) for a, b in zip(beats, np.append(beats[1:], 2 * beats[-1] - beats[-2]))])
    L = 5; N = Hh.shape[1]; i = np.arange(N); on = {}
    def rise(a):                                          # 打音 = 直後の大きさ − 直前の大きさ。その曲の強い打音を1とする
        c = np.concatenate([[0], np.cumsum(a)]); post = (c[np.minimum(N, i + L + 1)] - c[i]) / (L + 1); pre = (c[np.maximum(1, i)] - c[np.maximum(0, i - L)]) / L
        d = np.maximum(0, post - pre); return d / (np.percentile(d[librosa.util.localmax(d)], 97) + 1e-9)
    on["K"] = rise(Hh[0] + Hh[1]); on["S"] = np.sqrt(rise(Hh[2] + Hh[3]) * rise(mid)); on["H"] = rise(high)
    t = np.arange(N) * HOP / SR; env = sum(on.values()); off = max(np.arange(-.5, .5, .05), key=lambda o: np.interp(g + o * step, t, env).sum())
    ctr = ((g + off * step) * SR / HOP).round().astype(int); w = max(2, int(.35 * step * SR / HOP)); hit, vel = {}, {}
    for n in KINDS:
        v = np.zeros(len(ctr))
        for j, c in enumerate(ctr):
            a, z = max(0, c - w), min(N, c + w + 1)
            if z - a > 2:
                m = a + int(on[n][a:z].argmax())
                if on[n][m] >= on[n][max(0, m - 2):m + 3].max(): v[j] = on[n][m]
        vel[n], hit[n] = v, v > th[n]
    return hit, vel, g + off * step
