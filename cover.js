// 曲の画像と、「あそぶ」を押してから始まるまでの導入
import { COLORS, PARTS } from './lanes.js';

// ---------- 画像のない曲の絵: 曲名の1文字をネオンにして、街の夜景に立てる。曲ごとに色と並びが決まる
const drawn = {};
const seedOf = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619); return () => ((h = Math.imul(h ^ h >>> 15, 2246822507) ^ Math.imul(h ^ h >>> 13, 3266489909)) >>> 0) / 4294967296; };
const initial = title => { const t = title.replace(/^\s*[[【((「『].*?[\]】))」』]\s*/u, '') || title; return (t.match(/[\p{L}\p{N}]/u)?.[0] || '♪').toUpperCase(); };
function draw(song) {
  const c = document.createElement('canvas'), N = c.width = c.height = 720, g = c.getContext('2d'), r = seedOf(song.id + song.title), a = Math.floor(r() * 4), b = (a + 1 + Math.floor(r() * 3)) % 4, A = COLORS[a], B = COLORS[b];
  let f = g.createLinearGradient(0, 0, 0, N); f.addColorStop(0, '#0b0722'); f.addColorStop(0.55, '#241353'); f.addColorStop(1, A); g.fillStyle = f; g.fillRect(0, 0, N, N);
  g.globalAlpha = 0.45; f = g.createRadialGradient(N / 2, N * 0.44, 20, N / 2, N * 0.44, N * 0.6); f.addColorStop(0, B); f.addColorStop(1, 'transparent'); g.fillStyle = f; g.fillRect(0, 0, N, N);
  g.globalAlpha = 0.5; g.strokeStyle = B; for (let i = 0; i < 7; i++) { g.lineWidth = i % 3 ? 2 : 5; g.beginPath(); g.arc(N / 2, N * 0.42, 190 + i * 27, 0, 7); g.stroke(); } g.globalAlpha = 1;      // レコードの溝のような輪
  for (const [base, tone, lit, w0] of [[0.62, '#1b1147', 0.25, 46], [0.76, '#0c0726', 0.42, 62]]) for (let x = -10; x < N;) {
    const w = w0 + r() * 60, y = N * (base + r() * 0.15); g.fillStyle = tone; g.fillRect(x, y, w, N);
    for (let yy = y + 14; yy < N - 12; yy += 22) for (let xx = x + 10; xx < x + w - 14; xx += 18) if (r() < lit) { g.fillStyle = r() < 0.65 ? '#ffd98a' : r() < 0.5 ? A : B; g.fillRect(xx, yy, 8, 11); } x += w + 3;
  }
  const ch = initial(song.title), y = N * 0.45; g.font = '800 400px "Yu Mincho","Hiragino Mincho ProN","BIZ UDPMincho",serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.shadowColor = g.strokeStyle = B; g.lineWidth = 26; for (const blur of [70, 24]) { g.shadowBlur = blur; g.strokeText(ch, N / 2, y); } g.shadowBlur = 0; g.fillStyle = '#fffdf5'; g.fillText(ch, N / 2, y);
  return c.toDataURL('image/jpeg', 0.88);
}
export const artOf = song => drawn[song.id + song.title] ||= draw(song);
// 画像が無いとき、壊れていたときは、代わりの絵にする
export function setCover(img, song) { img.alt = ''; img.onerror = () => { img.onerror = null; img.src = artOf(song); }; img.src = song.cover ? `/song/${song.id}/cover?${song.cover}` : artOf(song); return img; }

// ---------- 導入。読み込みが終わったパートから灯りがつき、4つそろって、ひと呼吸おいたら始まる
const LEVEL = { easy: 'かんたん', normal: 'ふつう', hard: 'むずかしい' }, wait = ms => new Promise(r => setTimeout(r, ms));
export function createIntro(el) {
  const $ = s => el.querySelector(s), lamps = $('.lamps'); let skip = null, turn = 0;
  lamps.replaceChildren(...PARTS.map((name, i) => { const d = document.createElement('div'), b = document.createElement('i'), s = document.createElement('span'); d.style.setProperty('--c', COLORS[i]); s.textContent = name; d.append(b, s); return d; }));
  return {
    // load(say, done): 曲を読み込む。done() は、1パート読み終えるごとに呼ばれる
    async run(song, level, calm, load) {
      const me = ++turn; let hurry = false; const skipped = new Promise(r => skip = () => { hurry = true; r(); });
      el.classList.remove('out'); el.classList.toggle('calm', calm); el.style.setProperty('--beat', `${60 / (song.tempo || 120)}s`); for (const l of lamps.children) l.className = '';
      const t = $('h2'); t.textContent = song.title; t.dataset.len = song.title.length > 44 ? 'l' : song.title.length > 18 ? 'm' : 's'; $('.state').textContent = '';
      $('.facts').textContent = `${LEVEL[level]}・${Math.round(song.tempo)} BPM・${Math.floor(song.duration / 60)}:${String(Math.floor(song.duration % 60)).padStart(2, '0')}`;
      el.querySelectorAll('img').forEach(i => setCover(i, song)); el.hidden = false;
      let lit = 0, n = 0, chain = wait(700); const light = () => { chain = chain.then(async () => { if (lit > 3) return; lamps.children[lit++].className = 'on'; if (!hurry) await Promise.race([wait(260), skipped]); }); };
      const slow = setTimeout(() => el.classList.add('slow'), 1800);
      try { await load(s => $('.state').textContent = s, () => { n++; light(); }); } catch (e) { el.hidden = true; throw e; } finally { clearTimeout(slow); el.classList.remove('slow'); }
      for (; n < 4; n++) light(); await Promise.race([chain.then(() => wait(900)), skipped]); for (const l of lamps.children) l.className = 'on';
      el.classList.add('out'); setTimeout(() => { if (me === turn) { el.hidden = true; el.classList.remove('out'); } }, 620);                  // 消えながら、カウントダウンが始まる
    },
    skip() { skip?.(); },
  };
}
