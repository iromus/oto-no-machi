// 振り付け: 人の動きのデータ(model/*.vrma)を、曲の拍に合わせて切り出し、曲の流れに合わせて選ぶ
const { max, min, floor } = Math, ease = x => x * x * (3 - 2 * x);

// 動きが「決まる」瞬間(秒)。この瞬間が曲の拍に重なるように、速さを合わせて再生する。最後の値は1周の終わり
export const CLIPS = {
  wave: { file: 'Male_WaveDance', at: [0.47, 1.03, 1.67, 2.2, 2.77, 3.27, 3.73, 4.23, 4.88, 5.33, 5.88, 6.23, 6.68, 7.15, 7.5, 8.0, 8.5, 8.97, 9.47, 9.97, 10.47, 10.97, 11.32, 11.82, 12.32, 12.75, 13.25, 13.8, 14.45, 14.95, 15.45, 15.95, 16.43] },
  samba: { file: 'samba_dancing', at: [0.07, 0.55, 1.03, 1.43, 1.93, 2.42, 2.85, 3.27, 3.75, 4.25, 4.72, 5.15, 5.75, 6.35, 6.85, 7.37, 7.87, 8.37, 8.87, 9.35, 9.85, 10.3, 10.92, 11.45, 12.0, 12.65, 13.2, 13.68, 14.18, 14.68, 15.18, 15.72, 16.22, 16.58, 17.08, 17.5, 17.98, 18.4, 18.97, 19.52, 20.0, 20.37, 20.78, 21.22, 21.63, 22.1, 22.6, 23.02, 23.48, 23.93] },
  hip: { file: 'Dance_Hip_Hop', at: [0.43, 0.93, 1.43, 1.93, 2.43, 2.93, 3.48, 3.98, 4.48, 4.98, 5.48, 6.0, 6.5, 6.98, 7.47, 7.97, 8.4] },
  disco: { file: 'Dance_Disco', at: [0.0, 0.4, 0.9, 1.4, 2.0, 2.5, 2.95, 3.45, 3.95, 4.45, 4.82, 5.47, 5.97, 6.47, 6.97, 7.47, 7.97] },
  uprock: { file: 'Bboy_Uprock', at: [0.07, 0.73, 1.2, 1.77, 2.37] },
  happy: { file: 'Happy', at: Array.from({ length: 21 }, (_, i) => i / 2) },
  shy: { file: 'Bashful', at: [0.3, 0.8, 1.3, 1.8, 2.3, 2.8, 3.45, 3.95, 4.45, 4.95, 5.45, 6.05, 6.55, 7.05, 7.7, 8.2, 8.8, 9.3, 9.8, 10.3, 10.8, 11.3] },
  clap: { file: 'Clap', at: [0.57, 1.07, 1.57, 2.05, 2.55, 3.05, 3.53, 4.03, 4.53, 5.03, 5.53] },
};
// from: 何拍目から使うか / flip: 左右を入れかえる / mic: 右手にマイク / guitar: ホログラムのギター
const P = (name, clip, from = 0, more) => ({ name, clip, from, ...more }), flip = { flip: true }, mic = { mic: true }, guitar = { guitar: true };
export const MOVES = [
  P('ウェーブ1', 'wave'), P('ウェーブ2', 'wave', 8), P('ウェーブ3', 'wave', 16, flip), P('ウェーブ4', 'wave', 24),
  P('ディスコ1', 'disco'), P('ディスコ2', 'disco', 8), P('ディスコ1 逆', 'disco', 0, flip),
  P('ヒップホップ1', 'hip'), P('ヒップホップ2', 'hip', 8), P('ヒップホップ1 逆', 'hip', 0, flip),
  P('サンバ1', 'samba'), P('サンバ2', 'samba', 8), P('サンバ3', 'samba', 16, flip), P('サンバ4', 'samba', 24), P('サンバ5', 'samba', 32, flip), P('サンバ6', 'samba', 40),
  P('アップロック', 'uprock'), P('アップロック 逆', 'uprock', 0, flip), P('手拍子', 'clap'), P('うれしい', 'happy'), P('てれる', 'shy'),
  P('歌う: ゆれる', 'shy', 8, mic), P('歌う: のる', 'happy', 8, mic), P('歌う: ウェーブ', 'wave', 24, mic), P('歌う: サンバ', 'samba', 24, mic), P('歌う: ヒップホップ', 'hip', 0, mic),
  P('ギター: のる', 'hip', 8, guitar), P('ギター: あおる', 'disco', 0, guitar), P('ギター: ゆれる', 'happy', 0, guitar),
];

const POOL = { quiet: [20, 21, 19], mid: [0, 4, 7, 2, 18, 5, 12], solo: [26, 16, 27, 9], big: [10, 8, 13, 16, 11, 6, 14, 17, 15, 3], sing: [22, 25, 1, 23, 24, 21, 10] };
const hash = s => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
// 静か / ふつう / ギターが主役 / 盛り上がり / 歌が主役 で、使う振り付けを変える。同じコード進行が戻ると、同じ踊りも戻ってくる
export function dancePlan(c) {
  const len = c.meter * 2, n = Math.ceil((c.beats.length - c.phase) / len) + 1, at = i => c.beats[min(c.beats.length - 1, max(0, i))], units = [];
  for (let k = 0; k < n; k++) { const i0 = c.phase + k * len, a = at(i0), b = at(i0 + len), w = c.fx.map(f => f.reduce((s, [t, v]) => t >= a - 0.05 && t < b - 0.05 ? s + v : s, 0)); units.push({ w, sum: w.reduce((x, y) => x + y, 0), key: c.chords.slice(i0, i0 + len).join() }); }
  const med = v => [...v].sort((x, y) => x - y)[floor(v.length / 2)] || 1, all = med(units.map(u => u.sum)), voc = med(units.map(u => u.w[3]).filter(v => v > 0.5)), gtr = med(units.map(u => u.w[2]).filter(v => v > 0.5)), used = {}; let prev = -1;
  const plan = units.map(u => {
    const kind = u.sum < all * 0.55 ? 'quiet' : u.w[3] < voc * 0.35 && u.w[2] > gtr * 0.7 ? 'solo' : u.sum > all * 1.12 ? 'big' : u.w[3] > voc * 1.02 ? 'sing' : 'mid', pool = POOL[kind]; let i = hash(u.key + kind) % pool.length;
    while (pool[i] === prev || MOVES[pool[i]].clip === MOVES[prev]?.clip && !used[i + kind] && pool.some(m => MOVES[m].clip !== MOVES[prev].clip) && (used[i + kind] = 1)) i = (i + 1) % pool.length; prev = pool[i]; return { move: prev, kind };
  });
  return { len, plan };
}
// 次の2小節の踊りを、演奏の出来で差しかえる。tier: -1=元気がない 0=そのまま 1=絶好調
export function adapt({ plan }, k, tier) {
  const p = plan[k]; if (!p || k < 1) return; const was = p.base ??= p.move, prev = plan[k - 1].move; if (!tier || tier > 0 && (p.kind === 'big' || p.kind === 'sing')) { p.move = was; return; }
  const pool = tier < 0 ? [20, 21] : POOL.big; let i = k % pool.length; if (pool[i] === prev && tier > 0) i = (i + 1) % pool.length; p.move = pool[i];
}
// いまの拍から、振り付け、その中の拍、切り替えの進み具合を出す
export function danceAt({ len, plan }, beat) { const k = floor(beat / len), q = beat - k * len, g = i => i < 0 ? 20 : plan[min(plan.length - 1, i)].move; return { move: g(k), next: g(k + 1), q, len, mix: ease(max(0, q - len + 0.9) / 0.9) }; }
export const DEMO = { len: 8, plan: Array.from({ length: 40 }, () => [0, 22, 7, 10, 26, 4, 24, 16, 11, 25, 14, 27]).flat().map(move => ({ move })) };
