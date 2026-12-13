// 叩いた手ごたえ: 浮かび上がる漢字、結果のひとこと
import * as THREE from 'three';
import { KEYS, HALF, laneX } from './lanes.js';

// ---------- 漢字の判定。grade: 2=極 1=良 0=並 -1=外 -2=離(長押しを途中で離した)
const LOOK = { 2: ['極', ['#fffbe0', '#ffd23f', '#ff8a1f'], '#ff9d00', 1.22], 1: ['良', ['#ffffff', '#c8f4ff', '#59c8ff'], '#1b9dff', 1], 0: ['並', ['#f4efff', '#c4b8ec', '#8f80c9'], '#5b4aa8', 0.84], '-1': ['外', ['#ffb3bb', '#ff5468', '#a3122c'], '#7a0018', 0.9], '-2': ['離', ['#ffb3bb', '#ff5468', '#a3122c'], '#7a0018', 0.84] };
function glyph(text, [top, mid, low], glow, size = 150) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), font = `800 ${size}px "Yu Mincho","Hiragino Mincho ProN","BIZ UDPMincho",serif`; g.font = font; const w = Math.ceil(g.measureText(text).width) + size * 0.7, h = size * 1.7; c.width = w; c.height = h;
  g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; const x = w / 2, y = h / 2, f = g.createLinearGradient(0, y - size / 2, 0, y + size / 2); f.addColorStop(0, top); f.addColorStop(0.5, mid); f.addColorStop(1, low);
  g.shadowColor = glow; g.shadowBlur = size * 0.26; g.strokeStyle = glow; g.lineWidth = size * 0.12; g.strokeText(text, x, y); g.shadowBlur = 0; g.strokeStyle = '#0a0620'; g.lineWidth = size * 0.13; g.strokeText(text, x, y); g.strokeStyle = f; g.lineWidth = size * 0.045; g.strokeText(text, x, y); g.fillStyle = f; g.fillText(text, x, y); return c;
}
export function createPops(box, world) {
  const pool = {}, turn = {}, v = new THREE.Vector3(); for (const k in LOOK) { const [t, colors, glow, scale] = LOOK[k], art = glyph(t, colors, glow); turn[k] = 0; pool[k] = Array.from({ length: 8 }, () => { const d = document.createElement('div'), c = document.createElement('canvas'), s = document.createElement('span'); c.width = art.width; c.height = art.height; c.getContext('2d').drawImage(art, 0, 0); c.style.width = `${scale * 100}%`; d.append(c, s); box.append(d); return d; }); }
  // side: 早い・遅い
  return { show(grade, lane, side = '', calm = false) {
    const d = pool[grade][turn[grade] = (turn[grade] + 1) % 8], wide = KEYS[lane].wide; v.set(wide ? -HALF - 0.75 : laneX(lane), wide ? 0.5 : KEYS[lane].up ? 1.35 : 1.0, 0).project(world.camera); d.style.left = `${Math.max(7, Math.min(93, (v.x + 1) * 50))}%`; d.style.top = `${(1 - v.y) * 50}%`; d.lastChild.textContent = side; d.getAnimations().forEach(a => a.cancel());
    const at = (y, s, r = 0) => `translate(-50%, calc(-50% + ${y}vh)) scale(${s}) rotate(${r}deg)`, lean = (Math.random() - 0.5) * 14;
    if (calm) return d.animate([{ transform: at(-3, 1), opacity: 1 }, { transform: at(-3, 1), opacity: 1, offset: 0.6 }, { transform: at(-3, 1), opacity: 0 }], 450);
    if (grade < 0) d.animate([{ transform: at(-2, 1.25, 0), opacity: 1 }, { transform: at(-2, 1, -6), opacity: 1, offset: 0.14 }, { transform: at(-1, 1, 5), opacity: 1, offset: 0.28 }, { transform: at(10, 0.8, lean * 2), opacity: 0 }], { duration: 620, easing: 'ease-in' });
    else d.animate([{ transform: at(0, 0.3, lean), opacity: 0.6, easing: 'cubic-bezier(.1,.9,.2,1)' }, { transform: at(-5, grade === 2 ? 1.5 : 1.25, lean * 0.5), opacity: 1, offset: 0.16, easing: 'ease-out' }, { transform: at(-5.5, 1, 0), opacity: 1, offset: 0.32 }, { transform: at(-8, 1, 0), opacity: 1, offset: 0.62, easing: 'ease-in' }, { transform: at(-15, 1.12, 0), opacity: 0 }], { duration: grade === 2 ? 640 : 540 });
  } };
}
const NUM = '〇一二三四五六七八九'; export const kanji = n => { let s = ''; for (const [u, t] of [[1000, '千'], [100, '百'], [10, '十'], [1, '']]) { const d = Math.floor(n / u) % 10; if (d) s += (d > 1 || u === 1 ? NUM[d] : '') + t; } return s; };
// 節目のコンボと、終わりの文字。画面の真ん中に大きく出す
export function banner(box, text, good = true, ms = 1000) { const look = LOOK[good ? 2 : -1], c = glyph(text, look[1], look[2], 190); box.replaceChildren(c); c.animate([{ transform: 'scale(2.2)', opacity: 0, easing: 'cubic-bezier(.1,.9,.2,1)' }, { transform: 'scale(1)', opacity: 1, offset: 0.18 }, { transform: 'scale(1.04)', opacity: 1, offset: 0.72 }, { transform: 'scale(1.3)', opacity: 0 }], { duration: ms, fill: 'forwards' }); }

// ---------- 結果の画面で、踊る子が言う言葉
export const closing = (lost, r) => { const a = lost ? ['もう一回、いこう? 待ってるから。', 'だいじょうぶ。灯りは、またつくよ。', 'いまの、途中までよかったよ。'] : r >= 0.95 ? ['完璧! ずっと踊っていたかった!', 'こんなに光った街、はじめて見た!'] : r >= 0.7 ? ['楽しかった! ありがとう!', '街が、目をさましたね!'] : ['最後まで届いたよ。ありがとう!', '灯り、守りきったね!']; return a[Math.floor(Math.random() * a.length)]; };
