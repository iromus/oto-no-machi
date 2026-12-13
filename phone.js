// 右側のスマホ: 街の人と踊る子の投稿が、下から上へ流れる。流れる言葉と勢いは、演奏の出来で変わる
import { setCover } from './cover.js';

// ---------- 街の人たち(架空)。[名前, 背景の色, 絵]。絵は 40×40 の自作
const FOLK = [
  ['屋上のねこ', '#ffb02e', '<path d="M9 33V12l7 5h8l7-5v21z" fill="#2b1d4f"/><circle cx="16" cy="23" r="2.2" fill="#ffe27a"/><circle cx="24" cy="23" r="2.2" fill="#ffe27a"/><path d="M18.5 27h3L20 29z" fill="#ff8cc6"/>'],
  ['夜ふかしペンギン', '#7fd4ff', '<ellipse cx="20" cy="23" rx="11" ry="14" fill="#22305e"/><ellipse cx="20" cy="26" rx="7.5" ry="10" fill="#fff"/><circle cx="16.5" cy="18" r="2.6" fill="#fff"/><circle cx="23.5" cy="18" r="2.6" fill="#fff"/><circle cx="16.5" cy="18" r="1.5" fill="#1a1038"/><circle cx="23.5" cy="18" r="1.5" fill="#1a1038"/><path d="M17 21h6l-3 4z" fill="#ff9a2b"/>'],
  ['らーめん横丁', '#ff6b5e', '<path d="M22 18 31 5M26 18 35 8" stroke="#5a2a1a" stroke-width="2"/><path d="M9 20q3-5 6 0t6 0 6 0 4 0" fill="none" stroke="#ffd23f" stroke-width="3"/><path d="M7 20h26c0 8-5 13-13 13S7 28 7 20z" fill="#fff4dc"/>'],
  ['終電のがした', '#8f80ff', '<rect x="9" y="8" width="22" height="22" rx="5" fill="#f3f0ff"/><rect x="12" y="12" width="16" height="8" rx="2" fill="#3a3268"/><circle cx="14" cy="25" r="2" fill="#ffb02e"/><circle cx="26" cy="25" r="2" fill="#ffb02e"/><path d="m12 35 3-5m13 5-3-5" stroke="#f3f0ff" stroke-width="2.5"/>'],
  ['三階の窓', '#2a3f9e', '<rect x="9" y="7" width="22" height="26" rx="2" fill="#ffe08a"/><path d="M20 7v26M9 20h22" stroke="#3a2a10" stroke-width="2.5"/><path d="M12 33c0-7 10-7 10 0z" fill="#3a2a10"/><circle cx="17" cy="25" r="3" fill="#3a2a10"/>'],
  ['雨やどり', '#1fb89c', '<path d="M6 21a14 14 0 0 1 28 0q-3.5-3-7 0-3.5-3-7 0-3.5-3-7 0-3.5-3-7 0z" fill="#ff77b9"/><path d="M20 19v12q0 4 4 3" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/>'],
  ['三日月', '#1b1147', '<path d="M25 6a14.5 14.5 0 1 0 8 20A12 12 0 0 1 25 6z" fill="#ffe27a"/><circle cx="29" cy="14" r="1.6" fill="#fff"/><circle cx="33" cy="19" r="1" fill="#fff"/>'],
  ['レコード屋', '#ffd23f', '<circle cx="20" cy="20" r="14" fill="#1a1038"/><circle cx="20" cy="20" r="10" fill="none" stroke="#4b3f80"/><circle cx="20" cy="20" r="5" fill="#ff4fa3"/><circle cx="20" cy="20" r="1.5" fill="#fff"/>'],
  ['青信号', '#6f66a8', '<rect x="4" y="13" width="32" height="14" rx="7" fill="#11102a"/><circle cx="12" cy="20" r="4.5" fill="#2bffb0"/><circle cx="20" cy="20" r="4" fill="#5c4a1c"/><circle cx="28" cy="20" r="4" fill="#5c1c2a"/>'],
  ['まいごのロボ', '#ff9ad0', '<rect x="9" y="13" width="22" height="18" rx="5" fill="#dfe8ff"/><path d="M20 13V7" stroke="#dfe8ff" stroke-width="2.5"/><circle cx="20" cy="6" r="2.5" fill="#ffd23f"/><circle cx="15" cy="21" r="2.8" fill="#2f62ff"/><circle cx="25" cy="21" r="2.8" fill="#2f62ff"/><path d="M15 27h10" stroke="#1a1038" stroke-width="2"/>'],
  ['夜の喫茶', '#c98a5b', '<path d="M9 16h19v9q0 7-7 7h-5q-7 0-7-7z" fill="#fff"/><path d="M28 18h2q4 0 4 4t-6 5M15 13q-2-3 0-6m6 6q-2-3 0-6" fill="none" stroke="#fff" stroke-width="2.3"/>'],
  ['たぬき寝入り', '#9be36b', '<circle cx="11" cy="12" r="4.5" fill="#6b4a35"/><circle cx="29" cy="12" r="4.5" fill="#6b4a35"/><circle cx="20" cy="21" r="12.5" fill="#a67a55"/><ellipse cx="14.5" cy="21" rx="4.5" ry="4" fill="#4a3222"/><ellipse cx="25.5" cy="21" rx="4.5" ry="4" fill="#4a3222"/><path d="M12 21h5m6 0h5" stroke="#fff" stroke-width="1.8"/><circle cx="20" cy="27" r="2" fill="#1a1038"/>'],
];
const ICON = FOLK.map(([, bg, art]) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="${bg}"/>${art}</svg>`));

// おどる子がいないときは、舞台の灯りが代わりに声をかける
const LAMP = { name: '舞台の灯り', face: 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="#1a1038"/><circle cx="14" cy="14" r="6" fill="#5b8cff"/><circle cx="26" cy="14" r="6" fill="#ffb02e"/><circle cx="14" cy="26" r="6" fill="#1fe6c4"/><circle cx="26" cy="26" r="6" fill="#ff4fa3"/></svg>') };

// ---------- 言葉。街の人は短く、踊る子は出来を見て声をかける
const PARTS = ['ドラム', 'ベース', 'ギター', '歌'];
const CROWD = {
  start: ['はじまった!', '待ってました', 'この曲か!', '窓あけて聴いてる', '音がする…!', 'わくわく'],
  hot: ['うますぎる', '鳥肌たった', '街ぜんぶ光ってる', '外に出てきちゃった', 'ずっと聴いてたい', 'かっこいい!', '指どうなってるの', '空まで光ってる', '今夜は寝ない', 'しびれる〜'],
  good: ['いい感じ!', 'ノれる〜', 'この音すき', '手拍子してる', '窓の灯りついた!', 'きもちいい', '帰り道で聴いてる', '足が動いちゃう', 'いいぞいいぞ', '隣の人も聴いてる'],
  mid: ['がんばれ!', 'まだまだこれから', '聴いてるよ', 'ここから、ここから', 'ドンマイ!', 'ゆっくりいこう', '応援してる', '次いこう、次!'],
  low: ['ちょっと暗い…?', 'がんばれー!', '音、戻ってきて', '負けるな!', '深呼吸〜', '最後まで聴くよ'],
  danger: ['灯りが消えそう!', 'あぶない!', 'がんばれ!!', '消えないで…!', 'まだいける!', '手に汗にぎる', 'たのむ!'],
  combo: ['すごい!!', 'とまらない!', 'きたー!', 'ノッてるね!', '拍手!!'],
  back: ['戻ってきた!', 'おかえり!', '明るくなった!'],
  last: ['もう終わっちゃう?', 'あとちょっと!', '最後までいけ!', 'ラストだ!'],
  lost: ['えっ…', '真っ暗だ', 'ここまでよかったよ', 'また聴かせて'],
};
const PLUS = ['のってる!', 'が気持ちいい', 'しびれる', '最高'];                                        // よく当たっているパートに続ける言葉
const SAY = {
  start: ['いくよ!', '準備はいい?', '聴かせて!'], great: ['すごい、ぴったり!', '最高!', 'その音、好き!', '体が勝手に動いちゃう!', '街が光ってる!'], combo: ['いいリズム!', 'のってきたね!', 'そのまま、そのまま!', '楽しい!', '街が聴いてるよ!', 'いい音!'],
  back: ['戻ってきた!', 'ほら、できるじゃん!', 'いいよ、その調子!'], slip: ['だいじょうぶ、次!', '気にしない!', '落ち着いていこう', '深呼吸!', '一緒にいこう!'], low: ['ちょっと暗くなってきた…', 'ゆっくりでいいよ', '光をよく見て'], danger: ['灯りが消えちゃう!', 'お願い、もう少し!', 'まだ、いける!'], last: ['あと少し!', '最後まで、いこう!'],
};
const RANK = { danger: 4, last: 3, part: 3, back: 3, great: 2, low: 2, combo: 1, slip: 1, start: 5 }, TONE = { great: 'good', combo: 'good', back: 'good', danger: 'bad', low: 'bad' };
// 投稿の間隔(秒)。FAST は盛り上がったとき。これより速くすると読めない
const PACE = { start: 1.7, hot: 1.6, good: 2.2, mid: 2.7, low: 3, danger: 1.6, last: 1.8, lost: 1.1 }, FAST = 1.1, KEEP = 10;

export function createPhone(el) {
  const feed = el.querySelector('.feed'), pin = el.querySelector('.pin'), count = el.querySelector('.count'), left = {}, once = new Set(); let who = {}, wait = 0, rank = 0, next = 0, burst = [], hold = 0, queue = [], calm = false, people = 0, shown = 0, last = -1;
  // 同じ言葉が続かないように、ひと回りするまで混ぜて出す
  const pick = (set, key) => { const id = (set === SAY ? 'S' : 'C') + key; if (!left[id]?.length) left[id] = [...set[key]].sort(() => Math.random() - 0.5); return left[id].pop(); };
  function post(text, icon, name, kind = '', tone = '') {
    const d = document.createElement('div'), i = document.createElement('img'), b = document.createElement('div'), n = document.createElement('span'), p = document.createElement('p'); d.className = 'post ' + kind; d.dataset.tone = tone; i.onerror = () => { i.onerror = null; i.src = LAMP.face; }; i.src = icon; i.alt = ''; n.textContent = name; p.textContent = text; b.append(n, p); d.append(i, b);
    feed.append(d); while (feed.children.length > KEEP) feed.firstChild.remove(); if (calm) return; const h = d.offsetHeight + 8; feed.getAnimations().forEach(a => a.cancel()); feed.animate([{ transform: `translateY(${h}px)` }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2,.8,.3,1)' });
  }
  const folk = text => { let i; do i = Math.floor(Math.random() * FOLK.length); while (i === last); last = i; post(text, ICON[i], FOLK[i][0]); };
  const dancer = (text, tone = '') => post(text, who.face, who.name, 'star', tone);
  const pinUp = (text, sec) => { pin.hidden = false; pin.querySelector('p').textContent = text; hold = sec; pin.animate(calm ? [{ opacity: 0 }, { opacity: 1 }] : [{ transform: 'scale(.9)', opacity: 0 }, { transform: 'scale(1.03)', opacity: 1, offset: 0.6 }, { transform: 'none' }], 320); };
  return {
    reset(song, cast, still) {
      who = cast ? { name: cast.name, face: `./img/cast-${cast.id}.jpg` } : LAMP; el.classList.toggle('lamp', !cast); calm = still; wait = rank = hold = shown = 0; next = 0.6; burst = []; queue = []; once.clear(); feed.replaceChildren(); pin.hidden = true; const p = pin.querySelector('img'); p.onerror = () => { p.onerror = null; p.src = LAMP.face; }; p.src = who.face;
      setCover(el.querySelector('header img'), song); el.querySelector('header b').textContent = song.title; people = 80 + Math.floor(Math.random() * 60);
    },
    // 案内など、必ず読んでほしい言葉。流さずに、上に固定する。続けて来たら、順番に出す
    say(text, sec = 2.6, now = true) { if (!now && hold > 0) queue.push([text, sec + 1]); else pinUp(text, sec + 1); },
    // 失敗の瞬間など、すぐに出す踊る子のひとこと
    cry(text) { pin.hidden = true; hold = 0; queue = []; burst = []; dancer(text, 'bad'); wait = 9; next = 0.8; },
    // 踊る子の言葉。大事なものは、間を待たずに出す。n: コンボの数
    tell(kind, { part, once: key, n } = {}) {
      if (key && once.has(key)) return; if (CROWD[kind] && n !== 0 && ['combo', 'back'].includes(kind)) { if (n) burst.push(`${n}連!?`); burst.push(pick(CROWD, kind)); burst.length = Math.min(burst.length, 4); }
      const r = RANK[kind]; if (hold > 0 || wait > 0 && !(r >= 4 && rank < r)) return; if (key) once.add(key); if (kind === 'part') { if (once.has('p' + part)) kind = 'slip'; else { for (let i = 0; i < 4; i++) once.delete('p' + i); once.add('p' + part); } }
      dancer(kind === 'part' ? `${PARTS[part]}を、よく聴いて!` : pick(SAY, kind), TONE[kind] || ''); rank = r; wait = 4.5; next = Math.max(next, 0.9);
    },
    // mood: 演奏の出来。stage: 'start' 'danger' 'last' 'lost' のときは、出来より優先する。best: いちばん当たっているパート(なければ -1)
    update(dt, mood, stage = '', best = -1) {
      wait -= dt; next -= dt; if (hold > 0 && (hold -= dt) <= 0) { if (queue.length) pinUp(...queue.shift()); else pin.hidden = true; }
      if (wait < -5 && !stage) this.tell(mood > 0.86 ? 'great' : mood > 0.66 ? 'combo' : mood > 0.48 ? 'slip' : 'low', { n: 0 });
      people += (60 + mood * 900 - people) * Math.min(1, dt * 0.12); if (Math.abs(people - shown) > 3) count.textContent = shown = Math.round(people);
      if (next > 0) return; const key = stage || (mood > 0.86 ? 'hot' : mood > 0.66 ? 'good' : mood > 0.48 ? 'mid' : 'low');
      if (burst.length) { folk(burst.shift()); next = FAST; return; }
      folk(best >= 0 && mood > 0.7 && !stage && Math.random() < 0.25 ? PARTS[best] + PLUS[Math.floor(Math.random() * PLUS.length)] : pick(CROWD, key)); next = PACE[key] * (0.85 + Math.random() * 0.3) * (hold > 0 ? 1.6 : 1) * (calm ? 1.5 : 1);      // 案内を読んでいる間は、ゆっくり流す
    },
  };
}
