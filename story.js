// 物語の進行: オープニング、街の灯り、カメラ、街の子のセリフ、曲が分かれて灯りが戻る場面
const { min, max, sin, cos, floor, abs } = Math, cl = (x, a = 0, b = 1) => min(b, max(a, x)), ease = x => (x = cl(x)) * x * (3 - 2 * x), mix = (a, b, k) => a + (b - a) * k;
const keys = (t, list) => { let i = 0; while (i < list.length - 1 && t >= list[i + 1][0]) i++; const a = list[i], b = list[min(i + 1, list.length - 1)], k = b === a ? 0 : ease((t - a[0]) / (b[0] - a[0])); return a[1].map((v, j) => mix(v, b[1][j], k)); };

export const OPENING_END = 28;                                                              // この時刻に、音がタイトルの盛り上がりになる(story/opening.mp3)
const LINES = [[1.6, 4.9, 'むかし、この街は音で光っていた。'], [5.2, 8.8, '窓も、道も、空も、だれかの曲で動いていた。'], [10.8, 13.8, 'ある夜、音が消えた。'], [14.2, 17.4, '灯りも、いっしょに消えた。']];
const TALKS = [[18.8, 21.2, '……だれか、来た?'], [21.6, 24.2, '曲、持ってる?'], [24.5, 27.7, '1曲あれば、灯りが戻るの。']];
const PARTS = [['ドラム', '窓の灯りに', [-36, -6]], ['ベース', '道の光に', [0, 30]], ['ギター', '夜空のレーザーに', [36, -8]], ['歌', '空のオーロラに', [0, -36]]];
const COLORS = ['#5b8cff', '#ffb02e', '#1fe6c4', '#ff4fa3'];

export function createStory(world) {
  const $ = id => document.getElementById(id), cur = { part: [1, 1, 1, 1], pow: 1, exp: 1.05 }, to = { part: [1, 1, 1, 1], pow: 1, exp: 1.05 }; let scene = 'menu', clock = 0, speech = null, queue = [], progress = 0, T = 0;

  // カメラ。縦長の画面では、街の子が画面の外に出ないように寄せる
  const group = world.stage.group, wide = () => cl((world.camera.aspect - 0.8) / 0.9), near = (d, y, side) => { const a = group.rotation.y, p = group.position; return [p.x + sin(a) * d + cos(a) * side, y, p.z + cos(a) * d - sin(a) * side]; };
  const meet = (t, w) => { const p = group.position, off = 0.25 + 0.75 * w; return keys(t, [[18, [...near(11, 4.6, -1.0 * w), p.x - 3.4 * off, 5.0, p.z, 42]], [27.5, [...near(8.2, 6.2, -0.6 * w), p.x - 2.5 * off, 5.9, p.z, 38]]]); };
  const SHOT = {
    opening: w => T < 10 ? keys(T, [[0, [0, 15, 8, 0, 5, -70, 52]], [9, [0, 9.5, -2, 0, 7, -70, 52]]]) : T < 18 ? keys(T, [[10, [-4.6, 1.5, 4, -1, 6.5, -60, 50]], [18, [-4.2, 1.3, -3, -1, 7.5, -60, 50]]]) : meet(T, w),
    title: w => [0, 5.4, 8 - 1.5 * ease(clock / 6), 22 * (1 - w), 8.4, -60, 60], add: w => [-2 * w, 8, 5.5, -1 + 16 * (1 - w), 8.5, -60, 58],
    split: () => keys(clock, [[0, [-2, 8, 5, -1, 8.5, -60, 58]], [10, [0, 12, 2, 0, 8, -70, 58]]]), choose: () => [0, 9.5 - ease(clock / 8), 3, 0, 8, -70, 56],
  };
  world.shot = cam => { const f = SHOT[scene]; if (!f) return false; const w = wide(), c = f(w), s = clock * 0.5; cam.position.set(c[0] + sin(s) * 0.1, c[1] + cos(s * 0.8) * 0.07, c[2]); cam.lookAt(c[3], c[4], c[5]); const fov = c[6] + 16 * (1 - w); if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); } return true; };

  // セリフ。1文字ずつ出る。sec 秒たつと消える(0 なら、次のセリフまで出しておく)
  function say(text, sec = 4) { speech = { text, sec, at: 0 }; $('talkt').textContent = ''; $('talkr').textContent = text; $('talk').hidden = false; $('talk').setAttribute('aria-label', text); }
  const hush = () => { speech = null; queue = []; $('talk').hidden = true; };
  function later(text, sec) { speech ? queue.push([text, sec]) : say(text, sec); }
  function speak(dt) { if (!speech) return; speech.at += dt; const n = cl(floor((speech.at - 0.1) * 18), 0, speech.text.length); if ($('talkt').textContent.length !== n) { $('talkt').textContent = speech.text.slice(0, n); $('talkr').textContent = speech.text.slice(n); } if (speech.sec && speech.at > speech.sec) { const q = queue.shift(); q ? say(...q) : hush(); } }

  function set(name) { scene = name; clock = 0; T = 0; hush(); $('cap').style.opacity = 0; $('veil').style.opacity = 0; document.body.dataset.scene = name; world.road.forEach(o => { o.visible = name === 'menu' || name === 'play'; }); if (name !== 'split') $('orbs').replaceChildren(); }
  const light = (part, pow, exp) => { to.part = part; to.pow = pow; to.exp = exp; };
  function jump() { cur.part = [...to.part]; cur.pow = to.pow; cur.exp = to.exp; }

  // オープニング: t は、音の再生位置(秒)
  function opening(t, calm) {
    const cut = T < 10 && t >= 10 || T < 18 && t >= 18; T = t; if (cut) clock = 0;
    const off = [9.0, 9.25, 9.45, 9.65].map(o => t < o ? 1 : 1 - ease((t - o) / (calm ? 0.5 : 0.25))); cur.part = t < 10 ? off : [0, 0, 0, 0]; cur.pow = t < 10 ? max(0.03, off[0]) : 0.03; cur.exp = t < 10 ? 1.05 * mix(0.3, 1, off.reduce((a, b) => a + b) / 4) * ease(t / 2.2) : t < 18 ? 0.32 : 0.66; to.part = [...cur.part]; to.pow = cur.pow; to.exp = cur.exp;
    const line = LINES.find(l => t >= l[0] && t < l[1]), c = $('cap'); if (line) { if (c.textContent !== line[2]) c.textContent = line[2]; c.style.opacity = min(ease((t - line[0]) / 0.8), ease((line[1] - t) / 0.7)); } else c.style.opacity = 0;
    const talk = TALKS.find(l => t >= l[0] && t < l[1]); if (talk && speech?.text !== talk[2]) say(talk[2], talk[1] - talk[0]);
    $('veil').style.opacity = max(...[10, 18].map(k => 1 - min(1, abs(t - k) / 0.3)), 1 - ease(t), ease((t - 27.6) / 0.4));
  }

  // 曲が4つに分かれる場面。bar: 1パートが入る間隔(秒)
  let orbs = [], seen = -1;
  function beginSplit() { set('split'); light([0, 0, 0, 0], 0.03, 0.42); jump(); seen = -1; $('orbs').replaceChildren(...(orbs = PARTS.map(([name, where], i) => { const o = document.createElement('i'); o.style.setProperty('--c', COLORS[i]); o.style.transform = 'translate(-50%,-50%)'; return o; }))); orbs.forEach((o, i) => o.animate([{ transform: 'translate(-50%,-50%) scale(.2)' }, { transform: `translate(calc(-50% + ${(i - 1.5) * 13}vmin), -50%) scale(1)` }], { duration: 700, easing: 'cubic-bezier(.2,.9,.3,1)', fill: 'forwards' })); $('partn').textContent = $('partw').textContent = ''; }
  function split(t, bar) {
    const k = floor(t / bar); if (t < 0 || k === seen || k > 3) return; seen = k; const [name, where, [x, y]] = PARTS[k];
    orbs[k].animate([{ transform: `translate(calc(-50% + ${(k - 1.5) * 13}vmin), -50%) scale(1)`, opacity: 1 }, { transform: `translate(calc(-50% + ${x}vw), calc(-50% + ${y}vh)) scale(2.6)`, opacity: 1, offset: 0.75 }, { transform: `translate(calc(-50% + ${x}vw), calc(-50% + ${y}vh)) scale(5)`, opacity: 0 }], { duration: 1150, easing: 'ease-in-out', fill: 'forwards' });
    $('partn').textContent = name; $('partn').style.color = COLORS[k]; $('partw').textContent = where; $('partl').animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 350, fill: 'forwards' }); to.part = to.part.map((v, i) => i <= k ? 1 : v); to.pow = [0.35, 0.55, 0.78, 1.01][k]; to.exp = [0.62, 0.76, 0.9, 1.08][k]; if (k === 0) say('音が、街に散らばっていくよ。', bar * 3 - 0.3); if (k === 3) later('灯りが、戻ってきた!', 4);
  }

  return { say, later, hush, set, light, jump, opening, beginSplit, split, get scene() { return scene; }, get T() { return T; }, set progress(v) { progress = v; light([0.05, 0.05, 0.05, 0.05].map((x, i) => cl(v * 1.6 - i * 0.2, x, 0.4)), 0.03 + 0.4 * v, 0.46 + 0.18 * v); },
    update(dt) { clock += dt; speak(dt); const up = min(1, dt * 5), go = (a, b, k = up) => a + (b - a) * k; cur.part = cur.part.map((v, i) => go(v, to.part[i], min(1, dt * (to.part[i] > v ? 9 : 5)))); cur.pow = go(cur.pow, to.pow); cur.exp = go(cur.exp, to.exp); world.setLight(cur.part, cur.pow, cur.exp); },
    // 音がないときの、光の動き
    idle(t) { return (scene === 'opening' ? [0.5 + 0.3 * sin(t * 4), 0.5, 0.35 + 0.2 * sin(t * 1.7), 0.75] : [0.3 + 0.25 * max(0, cos(t * 5)), 0.45, 0.3 + 0.15 * sin(t * 1.1), 0.45 + 0.25 * sin(t * 0.5)]).map((v, i) => v * cur.part[i]); } };
}
