// 遊ぶ部分: 曲選び、音、判定、点数
import { createWorld } from './world.js';
import { KEYS, PARTS as PART, COLORS, FOUR, capOf, usable } from './lanes.js';
import { dancePlan, danceAt, adapt, CLIPS, DEMO } from './dance.js';
import { createPops, closing, banner, kanji } from './feel.js';
import { START, costOf, hitGain } from './gauge.js';
import { CAST } from './cast.js';
import { createStory, OPENING_END } from './story.js';
import { createPhone } from './phone.js';
import { createIntro, setCover, artOf } from './cover.js';

const $ = id => document.getElementById(id), FILE = ['drums', 'bass', 'guitar', 'vocals'];
const PERFECT = 0.055, GOOD = 0.115, LATE = 0.14, LEAD = 2.6;
const opt = Object.assign({ level: 'easy', offset: 0, calm: matchMedia('(prefers-reduced-motion: reduce)').matches, song: '', who: CAST[0].id, bgm: true, seen: false, learned: false }, JSON.parse(localStorage.getItem('oto-city') || '{}'));
const save = () => localStorage.setItem('oto-city', JSON.stringify(opt));
const bindOf = codes => codes.map(code => ({ code, cap: capOf(code) })), SEVEN = KEYS.map(k => k.code);
let bind = Array.isArray(opt.bind) && opt.bind.length === KEYS.length && opt.bind.every(b => usable(b?.code) && typeof b.cap === 'string') ? opt.bind : bindOf(SEVEN);
const lanesOf = code => bind.flatMap((b, i) => b.code === code ? [i] : []);
const world = createWorld($('view')), MUTE = location.hash.includes('mute');
let songs = [], cache = { id: '', chart: null, buf: null }, ctx, master, G = null, mode = 'menu', press = KEYS.map(() => 0), lev = [0, 0, 0, 0];

const story = createStory(world), pops = createPops($('pops'), world), voice = createPhone($('phone')), intro = createIntro($('intro'));
const show = id => { for (const s of ['menu', 'loading', 'pause', 'result', 'gate', 'title', 'add', 'choose', 'kiku']) $(s).hidden = s !== id; $('hud').hidden = !G; settle(); };
// 横長の画面で遊ぶときは、右にスマホを置き、道と踊る子を左に寄せる。せまい画面では、上の真ん中に小さく出す
function settle(now = false) {
  const w = innerWidth, h = innerHeight, side = w > 1100 && w / h >= 1.55, pw = Math.round(Math.min(Math.max(296, w * 0.215), h * 0.47)), cx = side && G && !G.auto ? Math.min(w / 2, w - pw - 22 - h * 0.655) : w / 2;
  document.body.classList.toggle('side', side); $('hud').style.setProperty('--cx', `${cx}px`); $('hud').style.setProperty('--pw', `${pw}px`); world.setAside(w / 2 - cx, now);
}
addEventListener('resize', () => settle(true));
const time = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// 曲選び
async function refresh() {
  try { songs = await (await fetch('/api/songs')).json(); } catch { songs = []; }
  const none = !songs.length; for (const b of ['start', 'auto', 'listen']) $(b).disabled = none; if (!songs.some(s => s.id === opt.song)) opt.song = songs[0]?.id || '';
  if (none) $('songs').textContent = '曲がまだありません。「曲を入れる」から始めてください。';
  else $('songs').replaceChildren(...songs.map(s => { const b = document.createElement('button'); b.className = 'song'; b.dataset.id = s.id; const t = document.createElement('b'), i = document.createElement('span'); t.textContent = s.title; i.textContent = `${time(s.duration)}・${Math.round(s.tempo)} BPM`; b.append(setCover(document.createElement('img'), s), t, i); b.onclick = () => { opt.song = s.id; save(); paint(); }; return b; }));
  paint();
}
function paint() {
  document.querySelectorAll('.song').forEach(b => b.setAttribute('aria-pressed', b.dataset.id === opt.song)); document.querySelectorAll('#level button').forEach(b => b.setAttribute('aria-pressed', b.value === opt.level));
  $('offset').value = opt.offset; $('offsetv').textContent = `${opt.offset > 0 ? '+' : ''}${opt.offset} ms`; $('calm').checked = opt.calm; $('bgm').checked = opt.bgm; world.setCalm(opt.calm);
}
document.querySelectorAll('#level button').forEach(b => b.onclick = () => { opt.level = b.value; save(); paint(); });
$('offset').oninput = e => { opt.offset = +e.target.value; save(); paint(); }; $('calm').onchange = e => { opt.calm = e.target.checked; save(); paint(); };
$('start').onclick = () => play(false); $('auto').onclick = () => play(true); $('listen').onclick = () => listen();

// キャラ選び。踊りのデータは、自分で model/ に置く。そろうまでは、舞台では4つの灯りが回る
const placed = await fetch('/api/model').then(r => r.json()).catch(() => []), lack = Object.values(CLIPS).map(c => `${c.file}.vrma`).filter(f => !placed.includes(f)), cast = lack.length ? [] : CAST.filter(c => placed.includes(c.file)), dancer = () => cast.find(c => c.id === opt.who) || cast[0];
$('cast').replaceChildren(...cast.map(c => { const b = document.createElement('button'), i = document.createElement('img'), t = document.createElement('b'), s = document.createElement('span'); b.value = c.id; i.onerror = () => { i.onerror = null; i.src = artOf({ id: c.id, title: c.name }); }; i.src = `./img/cast-${c.id}.jpg`; i.alt = ''; t.textContent = c.name; s.textContent = c.note; b.append(i, t, s); b.onclick = () => choose(c.id); return b; }));
async function choose(id) {
  const mark = () => document.querySelectorAll('#cast button').forEach(b => b.setAttribute('aria-pressed', b.value === opt.who)); const before = world.avatar.id; opt.who = id; mark(); $('cast').setAttribute('aria-busy', 'true'); const ok = await world.avatar.use(id); if (opt.who !== id) return; $('cast').removeAttribute('aria-busy');
  if (ok) { world.city.setPoster(`./img/cast-${id}.jpg`); if (before) world.avatar.cheer(); $('castm').textContent = ''; save(); } else { if (before) { opt.who = before; world.avatar.use(before); } mark(); $('castm').textContent = 'このキャラを読み込めませんでした。'; }
}
if (cast.length) choose(dancer().id);
else {
  const n = CAST.filter(c => placed.includes(c.file)).length, all = Object.keys(CLIPS).length; world.city.setPoster(artOf({ id: '', title: '音の街' }));
  $('castm').textContent = !n ? 'いまは、4つの灯りが舞台で回っています。おどる子の呼び方は、README にあります。' : lack.length === all ? `踊りのデータを入れると、${n}人が踊ります。入れ方は README にあります。` : `踊りのデータは、あと${lack.length}つです。そろうと、${n}人が踊ります。model フォルダに入れてください: ${lack.join('、')}`;
}

// 読み込みと開始
function sound() { ctx ||= new AudioContext({ latencyHint: 'interactive' }); if (!master) { master = ctx.createGain(); master.gain.value = MUTE ? 0 : 0.9; master.connect(ctx.destination); } return ctx.resume(); }
// 曲の譜面と、4パートの音を用意する
async function loadSong(id, say, done = () => {}) {
  if (cache.id === id) return; cache = { id: '' }; say('曲から譜面を作っています…(はじめての曲は30秒ほど)'); const r = await fetch(`/song/${id}/chart`); if (!r.ok) throw 0; const chart = await r.json(); let n = 0; say('音を読み込んでいます… 0 / 4');
  const buf = await Promise.all(FILE.map(async f => { const r = await fetch(`/song/${id}/${f}.wav`); if (!r.ok) throw 0; const b = await ctx.decodeAudioData(await r.arrayBuffer()); say(`音を読み込んでいます… ${++n} / 4`); done(); return b; })); cache = { id, chart, buf };
}
const startTracks = (buf, when, from = 0, vol = 1) => buf.map(b => { const src = ctx.createBufferSource(), gain = ctx.createGain(), an = ctx.createAnalyser(); an.fftSize = 1024; src.buffer = b; gain.gain.value = vol; src.connect(gain).connect(an).connect(master); src.start(when, from); return { src, gain, an, data: new Float32Array(1024), top: 0.05 }; });
function measure(tracks, dt) { tracks.forEach((a, i) => { a.an.getFloatTimeDomainData(a.data); let s = 0; for (const v of a.data) s += v * v; const r = Math.sqrt(s / 1024); a.top = Math.max(a.top * 0.9995, r, 0.03); const v = Math.min(1, r / a.top * 1.05); lev[i] += (v - lev[i]) * Math.min(1, dt * (v > lev[i] ? 28 : i === 3 ? 5 : 9)); }); }
// again: 同じ曲をもう一度。導入は出さない
async function play(auto, again = false) {
  if (mode === 'loading') return; mode = 'loading'; stop(); endDemo(); music(null); sound(); const id = opt.song, song = songs.find(s => s.id === id); if (!song) return toMenu(); $('loadt').textContent = song.title; $('loads').textContent = ''; show(again ? 'loading' : '');
  try { if (again) await loadSong(id, s => $('loads').textContent = s); else { $('skip').hidden = false; $('skip').focus({ preventScroll: true }); await intro.run(song, opt.level, opt.calm, (say, done) => loadSong(id, say, done)); $('skip').hidden = true; } } catch { toMenu(); $('msg').textContent = '曲を読み込めませんでした。もう一度押してみてください。'; return; }
  story.set('play'); story.light([1, 1, 1, 1], 1.01, 1.05);
  $('msg').textContent = ''; const c = cache.chart, t0 = ctx.currentTime + LEAD + 0.15;
  const tracks = startTracks(cache.buf, t0);
  const notes = c.levels[opt.level].map(([t, lane, h]) => ({ t, lane, h, state: 0, holding: false })), m = c.meter;
  G = { c, t0, tracks, notes, auto, from: 0, clock: -LEAD, score: 0, combo: 0, best: 0, weight: notes.reduce((a, n) => a + 1 + (n.h ? 0.5 : 0), 0), got: 0, stat: PART.map(() => ({ p: 0, g: 0, m: 0 })), fx: [0, 0, 0, 0], beat: 0, bars: c.beats.filter((_, i) => (i - c.phase) % m === 0), chords: chordSigns(c), dance: dancePlan(c), mutedAt: [0, 0, 0, 0], life: START, cost: costOf(notes.length), mood: 0.75, sunk: false, row: 0, gold: 0, dead: 0, unit: -1, guide: !auto && !opt.learned ? {} : null };
  $('autob').hidden = !auto; mode = 'play'; show(''); $('judge').replaceChildren(); voice.reset(song, dancer(), opt.calm); $('phone').hidden = auto; $('life').hidden = auto; hud(); document.activeElement?.blur();
}
// 道に書くコード: 変わったところと、同じコードが続くときは2小節ごと
function chordSigns(c) {
  const out = []; let prev = '-', at = 0;
  c.chords.forEach((name, i) => { if (name !== '-' && (name !== prev || (i - at) >= c.meter * 2 && (i - c.phase) % c.meter === 0)) { out.push({ t: c.beats[i], name, change: name !== prev }); at = i; } prev = name; });
  out.forEach((o, i) => o.room = Math.max(0.12, (out[i + 1]?.t ?? c.duration) - o.t)); return out;
}
function stop() { if (G) for (const t of G.tracks) { try { t.src.stop(); } catch {} t.an.disconnect(); } G = null; press.fill(0); }

// 判定
function now() { return G.clock + Math.min(0.05, (performance.now() - G.at) / 1000); }
function gain(i, on) { const g = G.tracks[i].gain.gain, t = ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(on ? 1 : 0.04, t, on ? 0.008 : 0.03); G.mutedAt[i] = on ? 0 : G.clock; KEYS.forEach((k, j) => k.part === i && $('key' + j).classList.toggle('off', !on)); }
// 判定の漢字と、下のキーの弾み。grade: 2=極 1=良 0=並 -1=外 -2=離
function judge(grade, lane, side) { pops.show(grade, lane, side, opt.calm); if (grade >= 0 && !opt.calm) $('key' + lane).animate([{ scale: 0.86, filter: 'brightness(2.2)' }, { scale: 1.1, filter: 'brightness(1.5)', offset: 0.4 }, { scale: 1, filter: 'none' }], 190); }
// 街の灯り。mood は、踊る子から見た演奏の出来
function life(v) { if (G.auto) return; const was = G.life; G.life = Math.min(1, Math.max(0, was + v)); if (G.guide && G.clock < 40) G.life = Math.max(0.15, G.life); if (v < 0 && !opt.calm) $('life').animate([{ translate: '-5px' }, { translate: '5px' }, { translate: '-3px' }, { translate: '0' }], 180); if (was >= 0.28 && G.life < 0.28) voice.tell('danger'); else if (was >= 0.5 && G.life < 0.5) voice.tell('low'); if (!G.life) collapse(); }
function feel(ok) { G.mood += (ok - G.mood) * 0.075; if (G.mood < 0.5) G.sunk = true; else if (G.sunk && G.mood > 0.72) { G.sunk = false; voice.tell('back'); world.avatar.cheer(); } }
// 灯りが尽きた: 音が止まっていき、街が真っ暗になって終わる
function collapse() { if (G.dead) return; G.dead = 0.001; press.fill(0); G.notes.forEach(n => n.holding = false); story.hush(); const t = ctx.currentTime; for (const a of G.tracks) { a.src.playbackRate.setValueAtTime(1, t); a.src.playbackRate.linearRampToValueAtTime(0.25, t + 1.6); a.gain.gain.cancelScheduledValues(t); a.gain.gain.setTargetAtTime(0, t + 0.5, 0.4); } banner($('judge'), '灯、消ゆ', false, 2600); voice.cry('あっ……'); }
function add(w) { G.got += w; G.score = Math.round(G.got / G.weight * 1e6); }
function down(i) {
  if (!G || mode !== 'play' || G.dead) return; press[i] = 1; const t = now(), part = KEYS[i].part; const reach = G.auto ? 9 : LATE; let best = null, bd = reach;
  for (let k = G.from; k < G.notes.length; k++) { const n = G.notes[k]; if (n.t - t > (G.auto ? 0.05 : LATE)) break; if (n.lane !== i || n.state) continue; const d = Math.abs(n.t - t); if (d < bd) { bd = d; best = n; } }
  if (!best) return; const grade = G.auto || bd <= PERFECT ? 2 : bd <= GOOD ? 1 : 0, perfect = grade === 2; best.state = 1; best.holding = best.h > 0; add([0.4, 0.65, 1][grade]); G.stat[part][perfect ? 'p' : 'g']++; G.best = Math.max(G.best, ++G.combo); gain(part, true); world.hit(i, grade); G.row = 0; G.gold = perfect ? G.gold + 1 : 0; if (grade) life(hitGain(G.notes.length, grade)); feel([0.8, 0.95, 1][grade]);
  if (G.combo === 25 || G.combo % 50 === 0) { world.avatar.cheer(); banner($('judge'), kanji(G.combo) + '連'); voice.tell('combo', { n: G.combo }); } else if (G.gold && G.gold % 20 === 0) voice.tell('great'); if (G.guide?.start) teach('hit', 'そう、その調子!', 2.5);
  judge(grade, i, perfect ? '' : best.t > t ? '早い' : '遅い'); hud();
}
// 1つのキーに、いくつかの場所を割り当てているとき: いちばん近い音と、同時に来ている音をまとめて叩く
function strike(lanes) {
  if (lanes.length === 1) return down(lanes[0]); const t = now(), near = lanes.map(i => { let d = LATE; for (let k = G.from; k < G.notes.length; k++) { const n = G.notes[k]; if (n.t - t > LATE) break; if (n.lane === i && !n.state) d = Math.min(d, Math.abs(n.t - t)); } return d; }), best = Math.min(...near);
  lanes.forEach((i, j) => { if (near[j] < LATE && near[j] - best < 0.03) down(i); else press[i] = 1; });
}
function up(i) {
  press[i] = 0; if (!G || mode !== 'play') return; const t = now();
  for (const n of G.notes) if (n.holding && n.lane === i) { n.holding = false; const left = n.t + n.h - t; if (left < 0.2) add(0.5); else { add(0.5 * Math.max(0, 1 - left / n.h)); n.state = 2; gain(KEYS[i].part, false); judge(-2, i); life(-G.cost * 0.5); feel(0.4); } hud(); }
}
function miss(n) { teach('miss', '外すと、その音と灯りが消えちゃう。また叩けば戻るよ。', 5); n.state = 2; G.stat[KEYS[n.lane].part].m++; G.combo = 0; G.gold = 0; G.row++; const part = KEYS[n.lane].part; G.bad = (G.bad || [0, 0, 0, 0]).map((v, i) => v * 0.8 + (i === part)); gain(part, false); judge(-1, n.lane); world.fail(n.lane); feel(0); if (G.mood < 0.6) world.avatar.trip(); if (G.row === 4 || G.row % 8 === 0) { const worst = G.bad.indexOf(Math.max(...G.bad)); G.bad[worst] > 2.4 ? voice.tell('part', { part: worst }) : voice.tell('slip'); } life(-G.cost); hud(); }
// いちばんよく当たっているパート(なければ -1)
function star() { let b = -1, top = 0.85; G.stat.forEach((s, i) => { const n = s.p + s.g + s.m, v = n > 7 && !G.mutedAt[i] ? (s.p + s.g * 0.8) / n : 0; if (v > top) { top = v; b = i; } }); return b; }
// はじめて遊ぶときの案内。同じことは1回しか言わない
function teach(key, text, sec, now = false) { const g = G?.guide; if (!g || g[key]) return; g[key] = true; voice.say(text, sec, now); }
function hud() { const l = G.life; $('lifeb').style.transform = $('lifeg').style.transform = `scaleY(${l})`; $('life').classList.toggle('low', l < 0.28); $('life').setAttribute('aria-valuenow', Math.round(l * 100)); $('edge').style.opacity = l < 0.28 && !G.auto ? (1 - l / 0.28) * 0.8 + 0.1 : 0; if (G.combo > 1 && +$('combo').textContent < G.combo && !opt.calm) $('combo').animate([{ scale: 1.22 }, { scale: 1 }], 130); $('score').textContent = G.score.toLocaleString(); $('combo').textContent = G.combo > 1 ? G.combo : ''; $('combol').hidden = G.combo < 2; }

addEventListener('keydown', e => { if (e.repeat) { if (G && mode === 'play' && lanesOf(e.code).length) e.preventDefault(); return; } if (e.ctrlKey || e.metaKey || e.altKey) return; if (asking >= 0) return take(e); const lanes = lanesOf(e.code); if (lanes.length && G && mode === 'play') { e.preventDefault(); if (!G.auto) strike(lanes); } else if (e.code === 'Escape') { if (!$('skip').hidden) $('skip').click(); else if (mode === 'play') pause(); else if (mode === 'pause') resume(); } });
addEventListener('keyup', e => { if (G && !G.auto) lanesOf(e.code).forEach(up); });
const cap = (k, tag) => { const b = document.createElement(tag), c = document.createElement('b'), n = document.createElement('span'); c.textContent = k.cap; n.textContent = k.name; b.className = k.wide ? 'wide' : k.up ? 'up' : ''; b.style.setProperty('--c', k.color); b.append(c, n); return b; };

// キーの変更: 変えたい場所を押して、使いたいキーを押す
let asking = -1;
$('how').replaceChildren(...KEYS.map((k, i) => { const b = cap(k, 'button'); b.id = 'bind' + i; b.onclick = () => { asking = asking === i ? -1 : i; labels(); }; b.onblur = () => { if (asking === i) { asking = -1; labels(); } }; return b; }));
function labels(note = '') {
  KEYS.forEach((k, i) => { const b = $('bind' + i); b.querySelector('b').textContent = asking === i ? '?' : bind[i].cap; b.setAttribute('aria-pressed', asking === i); b.setAttribute('aria-label', `${k.name}のキー。いまは ${bind[i].cap}`); const h = $('key' + i); if (h) h.querySelector('b').textContent = bind[i].cap; });
  const same = codes => bind.every((b, i) => b.code === codes[i]); $('keys7').setAttribute('aria-pressed', same(SEVEN)); $('keys4').setAttribute('aria-pressed', same(FOUR)); $('finger').hidden = !same(SEVEN);
  $('bindm').textContent = asking >= 0 ? `「${KEYS[asking].name}」に使うキーを押してください(Esc でやめる)` : note;
}
function setBind(next, note) { bind = next; opt.bind = bind; asking = -1; save(); labels(note); }
function take(e) {
  e.preventDefault(); const i = asking; if (e.code === 'Escape') { asking = -1; return labels(); } if (!usable(e.code)) { $('bindm').textContent = 'そのキーは使えません。ほかのキーを押してください。'; return; }
  const next = bind.map((b, j) => j === i ? { code: e.code, cap: capOf(e.code, e.key) } : b), shared = next.flatMap((b, j) => j !== i && b.code === e.code ? [KEYS[j].name] : []); setBind(next, shared.length ? `${next[i].cap} は「${shared.join('・')}」と共通になりました。` : `「${KEYS[i].name}」を ${next[i].cap} に変えました。`);
}
addEventListener('keyup', e => { if (document.activeElement?.id?.startsWith('bind') && e.code === 'Space') e.preventDefault(); });
$('keys7').onclick = () => setBind(bindOf(SEVEN)); $('keys4').onclick = () => setBind(bindOf(FOUR));
KEYS.forEach((k, i) => { const b = cap(k, 'button'); b.id = 'key' + i; b.tabIndex = -1; $('keys').append(b); b.onpointerdown = e => { if (G?.auto) return; e.preventDefault(); b.setPointerCapture(e.pointerId); down(i); }; b.onpointerup = b.onpointercancel = () => G?.auto || up(i); });
labels();
async function pause() { if (mode !== 'play' || G.dead) return; mode = 'pause'; story.hush(); await ctx.suspend(); show('pause'); }
async function resume() { show(''); await ctx.resume(); G.snap = true; mode = 'play'; }
$('pauseb').onclick = pause; $('resume').onclick = resume; $('again').onclick = async () => { const a = G.auto; await ctx.resume(); play(a, true); }; $('quit').onclick = $('back').onclick = async () => { await ctx.resume(); toMenu(); }; $('retry').onclick = () => play(false, true);
document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); if (ctx && mode !== 'pause') ctx.suspend(); } else if (ctx && mode !== 'pause') ctx.resume(); });

// ---------- 物語と画面の行き来
let bgm = null, demo = null, film = null, job = { state: 'idle' }, jobTimer = 0, fresh = '';
// メニューの音楽。null で止める
async function music(name) {
  const now = bgm; if (name && (!opt.bgm || !ctx)) name = null; if (now?.name === name) return; bgm = name ? { name } : null; if (now?.src) { now.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.35); now.src.stop(ctx.currentTime + 2); } if (!name) return; const me = bgm;
  try { me.buf = music[name] ||= await ctx.decodeAudioData(await (await fetch(`/story/${name}`)).arrayBuffer()); } catch { return; } if (bgm !== me) return;
  me.src = ctx.createBufferSource(); me.src.buffer = me.buf; me.src.loop = true; me.gain = ctx.createGain(); me.gain.gain.value = 0; me.gain.gain.setTargetAtTime(0.5, ctx.currentTime, 1.2); me.src.connect(me.gain).connect(master); me.src.start();
}
function endDemo() { if (demo) for (const t of demo.tracks) { t.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.15); try { t.src.stop(ctx.currentTime + 0.8); } catch {} } demo = null; $('skip').hidden = true; }
function toMenu() { stop(); endDemo(); mode = 'menu'; story.set('menu'); story.light([1, 1, 1, 1], 1.01, 1.05); show('menu'); music('title.flac'); chip(); }
function toTitle(dark) { mode = 'title'; $('skip').hidden = true; story.set('title'); dark ? story.light([0.3, 0.3, 0.3, 0.4], 0.03, 0.75) : story.light([0.75, 0.75, 0.75, 0.75], 0.8, 0.85); if (dark) story.jump(); show('title'); $('begin').focus({ preventScroll: true }); toTitle.dark = dark; }
async function opening() {
  if (mode === 'loading') return; mode = 'loading'; music(null); show(''); story.set('opening'); story.opening(0, opt.calm); await sound(); let buf = null; try { buf = opening.buf ||= await ctx.decodeAudioData(await (await fetch('/story/opening.mp3')).arrayBuffer()); } catch {}
  const src = ctx.createBufferSource(), gain = ctx.createGain(); src.buffer = buf; src.connect(gain).connect(master); const at = ctx.currentTime + 0.1; src.start(at); film = { src, gain, at }; mode = 'opening'; $('skip').hidden = false; $('skip').focus({ preventScroll: true });
}
function endOpening(skipped) { const f = film; film = null; opt.seen = true; save(); if (skipped) { f.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.12); f.src.stop(ctx.currentTime + 0.8); } toTitle(true); setTimeout(() => { if (mode === 'title') music('title.flac'); }, skipped ? 300 : 5000); }
$('open').onclick = opening; $('again0').onclick = $('again1').onclick = opening;
$('begin').onclick = async () => { await sound(); toTitle.dark || !songs.length ? toAdd() : toMenu(); };
$('skip').onclick = () => { if (mode === 'opening') endOpening(true); else if (mode === 'split') toChoose(); else if (mode === 'loading') intro.skip(); };
$('bgm').onchange = e => { opt.bgm = e.target.checked; save(); sound(); music(null); music('title.flac'); };
$('guide').onclick = () => { opt.learned = false; save(); $('guidem').textContent = '次に遊ぶとき、街の子が案内します。'; };

// 曲を入れる
function toAdd() { mode = 'add'; story.set('add'); story.progress = 0; show('add'); music('title.flac'); $('adde').textContent = ''; paintJob(); if (!busy()) story.say('ここに、曲を落としてね。', 5); watch(); }
const busy = () => job.state === 'run' || job.state === 'upload';
function paintJob() { const b = busy(); $('entry').hidden = b; $('jobp').hidden = !b; $('addx').textContent = !songs.length ? 'タイトルへ' : b ? '待つあいだ、ほかの曲で遊ぶ' : '入れてある曲から選ぶ'; if (b) { $('jobt').textContent = job.title ? `「${job.title}」` : '曲を受け取っています'; $('jobs').textContent = job.step || ''; $('jobb').firstChild.style.width = job.percent + '%'; if (mode === 'add') story.progress = job.percent / 100; } }
function chip() { const c = $('chip'); c.hidden = !busy() && !fresh; c.textContent = fresh ? `「${songs.find(s => s.id === fresh)?.title || '新しい曲'}」の準備ができました。灯りをともす` : `「${job.title || '曲'}」を分けています… ${job.percent}%`; }
async function watch() {
  clearTimeout(jobTimer); const was = busy(); let j; try { j = await (await fetch('/api/job')).json(); } catch { if (mode === 'add') $('adde').textContent = '音の街が止まっています。start.bat をもう一度開いてください。'; return; }
  job = j; paintJob(); if (busy()) jobTimer = setTimeout(watch, 700);
  else if (was && j.state === 'done') { fresh = j.id; await refresh(); if (mode === 'add') light(fresh); } else if (was && j.state === 'error') { if (mode === 'add') { $('adde').textContent = j.error; story.progress = 0; } else $('msg').textContent = j.error; } chip();
}
async function send(path, body) {
  if (busy()) return; $('adde').textContent = ''; job = { state: 'upload', title: '', step: '受け取っています', percent: 0 }; paintJob(); story.say('音を分けてみるね。少し待ってて。', 5); await sound();
  try { const r = await fetch(path, { method: 'POST', headers: { 'X-App': '1' }, body }), j = await r.json(); if (!r.ok) throw new Error(j.error); job = j; paintJob(); watch(); } catch (e) { job = { state: 'idle' }; paintJob(); story.progress = 0; $('adde').textContent = e.message || '曲を送れませんでした。'; }
}
const sendFile = f => f && send('/api/upload?name=' + encodeURIComponent(f.name), f);
$('addb').onclick = toAdd; $('addx').onclick = () => songs.length ? toMenu() : toTitle(true); $('file').onchange = e => { sendFile(e.target.files[0]); e.target.value = ''; };
$('urlf').onsubmit = e => { e.preventDefault(); const url = $('url').value.trim(); if (url) send('/api/url', JSON.stringify({ url })).then(() => $('url').value = ''); };
addEventListener('dragover', e => { e.preventDefault(); if (mode === 'menu') toAdd(); $('drop').classList.add('over'); }); addEventListener('dragleave', e => { if (!e.relatedTarget) $('drop').classList.remove('over'); });
addEventListener('drop', e => { e.preventDefault(); $('drop').classList.remove('over'); if (mode === 'add' && !busy()) sendFile(e.dataTransfer.files[0]); });
$('chip').onclick = () => fresh ? light(fresh) : toAdd();

// 分けた4つの音が、1つずつ街に戻る。その曲の、4パートがそろって鳴っている所を使う
async function light(id) {
  if (mode === 'loading') return; mode = 'loading'; fresh = ''; opt.song = id; save(); paint(); sound(); $('loadt').textContent = songs.find(s => s.id === id)?.title || ''; show('loading');
  try { await loadSong(id, s => $('loads').textContent = s); } catch { toMenu(); $('msg').textContent = '曲を読み込めませんでした。もう一度押してみてください。'; return; }
  const c = cache.chart, bar = c.meter * 60 / c.tempo, step = bar < 1.5 ? bar * 2 : bar, heads = c.beats.filter((b, i) => (i - c.phase) % c.meter === 0 && i >= c.phase && b > 2 && b + step * 6 < c.duration); let at = heads[0] || 0, top = -1;
  for (const b of heads) { const v = c.fx.reduce((s, f, i) => s + Math.min(6, f.filter(x => x[0] >= b + step * i && x[0] < b + step * (i + 1)).length) + Math.min(6, f.filter(x => x[0] >= b + step * 4 && x[0] < b + step * 5).length), 0); if (v > top) { top = v; at = b; } }
  music(null); mode = 'split'; show(''); story.beginSplit(); const t0 = ctx.currentTime + 1.1; demo = { t0, step, tracks: startTracks(cache.buf, t0, at, 0) }; demo.tracks.forEach((t, i) => t.gain.gain.setTargetAtTime(1, t0 + step * i, 0.03)); $('skip').hidden = false; $('skip').focus({ preventScroll: true });
}
function toChoose() { mode = 'choose'; $('skip').hidden = true; story.set('choose'); story.light([1, 1, 1, 1], 1.01, 1.0); if (demo) demo.tracks.forEach(t => { t.gain.gain.cancelScheduledValues(0); t.gain.gain.setTargetAtTime(0.55, ctx.currentTime, 0.3); }); $('chooset').textContent = '灯りが戻った。どっちにする?'; show('choose'); $('cplay').focus({ preventScroll: true }); }
$('cplay').onclick = () => play(false); $('clisten').onclick = () => listen(); $('cmenu').onclick = toMenu;

// じっくり聴く: 「楽曲分解」の画面を、街の中で開く
function listen() { endDemo(); music(null); mode = 'kiku'; story.hush(); $('kf').src = `/kiku?${Date.now()}#${opt.song}`; show('kiku'); }
async function leaveKiku(next) { const id = $('kf').contentWindow?.location.hash.slice(1); $('kf').src = 'about:blank'; await refresh(); if (songs.some(s => s.id === id)) { opt.song = id; save(); paint(); } next(); }
$('kback').onclick = () => leaveKiku(toMenu); $('kplay').onclick = () => leaveKiku(() => songs.length ? play(false) : toMenu());

function finish(lost = false) {
  const r = G.score / 1e6, auto = G.auto, st = G.stat; const far = Math.min(99, Math.floor(Math.max(0, G.clock) / G.c.duration * 100)); $('rank').classList.toggle('lost', lost); $('rank').textContent = lost ? '失敗' : auto ? '♪' : r >= 0.95 ? 'S' : r >= 0.85 ? 'A' : r >= 0.7 ? 'B' : r >= 0.5 ? 'C' : 'D'; $('rtitle').textContent = G.c.title; $('rsay').hidden = auto; $('rsay').textContent = closing(lost, r); $('rscore').textContent = auto ? 'おまかせ再生' : G.score.toLocaleString(); $('rbest').textContent = auto ? '' : lost ? `灯りが消えました。曲の ${far}% まで進みました` : `完走。最大コンボ ${G.best}`;
  $('rparts').replaceChildren(...PART.map((p, i) => { const s = st[i], n = s.p + s.g + s.m, v = n ? (s.p + s.g * 0.65) / n : 0, d = document.createElement('div'), a = document.createElement('span'), bar = document.createElement('i'), c = document.createElement('span'); a.textContent = p; bar.style.cssText = `--v:${v};--c:${COLORS[i]}`; c.textContent = n ? Math.round(v * 100) + '%' : 'なし'; d.append(a, bar, c); return d; }));
  if (!auto) { opt.learned = true; save(); } stop(); mode = 'result'; story.set('play'); if (lost) story.light([0.1, 0.1, 0.1, 0.1], 0.05, 0.55); else story.light([1, 1, 1, 1], 1.01, 1.05); resultMood = lost ? 0.2 : auto ? 0.8 : 0.5 + r * 0.5; show('result'); $('retry').focus();
}

// 曲の頭の小節から数えた拍(小数つき)
function beatAt(c, t) { const b = c.beats, i = G.beat, d = (b[i + 1] ?? b[i] + 60 / c.tempo) - b[i]; return i - c.phase + (t - b[i]) / d; }

// 毎フレーム
let last = performance.now(), idle = 0, resultMood = 0.8;
function frame(at) {
  requestAnimationFrame(frame); const dt = Math.min(0.1, Math.max(0.001, (at - last) / 1000)); last = at;
  if (mode === 'kiku') return;
  if (mode !== 'pause') story.update(dt);
  if (G && mode === 'play' && G.dead) {                                                   // 灯りが尽きたあと、止まっていく数秒
    G.dead += dt; G.clock += dt * Math.max(0, 1 - G.dead / 1.6); const left = [0, 1, 2, 3].map(i => G.dead < 0.35 + i * 0.3 ? 0.35 : 0); story.light(left, 0.02, 0.5); lev = lev.map(v => v * Math.exp(-dt * 2)); voice.update(dt, 0.1, 'lost');
    world.update(dt, { t: G.clock, lev, notes: G.notes, from: G.from, bars: G.bars, chords: G.chords, beat: 0, beatf: G.beatf = beatAt(G.c, G.clock), dance: danceAt(G.dance, G.beatf), energy: 0.1, mood: 0, press, run: true }); if (G.dead > 2.9) finish(true);
  } else if (G && mode === 'play') {
    const raw = ctx.currentTime - G.t0 - (ctx.outputLatency || ctx.baseLatency || 0) - opt.offset / 1000; G.clock += dt; const d = raw - G.clock; G.clock += G.snap || Math.abs(d) > 0.06 ? d : d * 0.08; G.snap = false; G.at = performance.now(); const t = G.clock, c = G.c;
    if (G.auto) for (let k = G.from; k < G.notes.length; k++) { const n = G.notes[k]; if (n.t - t > 0.01) break; if (!n.state) { down(n.lane); if (!n.h) setTimeout(() => { if (G?.auto) press[n.lane] = 0; }, 90); } }
    for (let k = G.from; k < G.notes.length; k++) { const n = G.notes[k]; if (n.t > t + 0.2) break; if (!n.state && t - n.t > LATE) miss(n); if (!G.auto && !n.state && n.t <= t && G.notes.some(x => x.holding && x !== n && bind[x.lane].code === bind[n.lane].code)) down(n.lane);      // 共通のキーを伸ばしている間に来た音は、押したままで取れる
      if (n.holding && t >= n.t + n.h) { n.holding = false; add(0.5); if (G.auto) press[n.lane] = 0; hud(); } }
    while (G.from < G.notes.length && G.notes[G.from].t + G.notes[G.from].h < t - 0.6 && G.notes[G.from].state) G.from++;
    if (G.dead) return; measure(G.tracks, dt); const glow = Math.min(1, G.auto ? 1 : G.life / 0.75); story.light(G.mutedAt.map(v => v ? 0.05 : 0.45 + 0.55 * glow), 0.12 + 0.89 * glow, 0.72 + 0.33 * glow);
    if (t > 0.3 && t < 4) voice.tell('start', { once: 'start' }); if (t > c.duration * 0.88 && G.life > 0.1) voice.tell('last', { once: 'last' }); if (!G.auto) voice.update(dt, G.mood, t < 5 ? 'start' : G.life < 0.28 ? 'danger' : t > c.duration * 0.88 && G.mood > 0.6 ? 'last' : '', star());
    if (G.guide) { if (t > -2.4) teach('start', '光が線に重なったら、そのキーを押して。', 4.5); if (G.notes.slice(G.from, G.from + 30).some(n => n.h && !n.state && n.t > t && n.t - t < 2)) teach('hold', '長く伸びた光は、押しっぱなしにしてね。', 4, true); if (t > 40 && !opt.learned) { opt.learned = true; save(); } }
    for (let i = 0; i < 4; i++) {
      if (G.mutedAt[i] && t - G.mutedAt[i] > 2.2) gain(i, true);                                                   // 外したパートは、しばらくすると戻る
      const f = c.fx[i]; while (G.fx[i] < f.length && f[G.fx[i]][0] <= t) { const v = G.mutedAt[i] ? 0 : f[G.fx[i]][1]; G.fx[i]++; if (v && i === 0) world.kick(v); if (v > 0.35 && i === 1) world.bassWave(v); }
    }
    if (!G.auto && G.beatf !== undefined) { const u = Math.floor((G.beatf + 1.3) / G.dance.len); if (u !== G.unit) { G.unit = u; adapt(G.dance, u, G.mood < 0.42 ? -1 : G.mood > 0.9 ? 1 : 0); } }                // 次の踊りを、出来に合わせて選ぶ
    while (G.beat + 1 < c.beats.length && c.beats[G.beat + 1] <= t) G.beat++; const b0 = c.beats[G.beat], ph = Math.max(0, 1 - (t - b0) * 3);
    $('bar').style.transform = `scaleX(${Math.min(1, Math.max(0, t / c.duration))})`; $('count').textContent = t < -0.2 ? Math.ceil(-t) : '';
    world.update(dt, { t, lev, notes: G.notes, from: G.from, bars: G.bars, chords: G.chords, beat: t > b0 ? ph : 0, beatf: G.beatf = beatAt(c, t), dance: danceAt(G.dance, G.beatf), energy: G.auto ? 1 : 0.25 + 0.75 * glow, mood: G.auto ? 0.85 : G.mood, combo: G.combo, press, run: true }); if (t > c.duration + 0.4) finish();
  } else if (['opening', 'title', 'add', 'split', 'choose'].includes(mode) || mode === 'loading' && story.scene !== 'menu' && story.scene !== 'play') {
    idle += dt; if (mode === 'opening') { const t = ctx.currentTime - film.at; if (t >= OPENING_END) endOpening(false); else story.opening(Math.max(0, t), opt.calm); }
    if (demo) { measure(demo.tracks, dt); const t = ctx.currentTime - demo.t0; if (mode === 'split') { story.split(t, demo.step); if (t > demo.step * 4 + 2.2) toChoose(); } if (lev[0] > 0.75 && (demo.k || 0) < ctx.currentTime) { demo.k = ctx.currentTime + 0.25; world.kick(0.6); } if (lev[1] > 0.6 && (demo.b || 0) < ctx.currentTime) { demo.b = ctx.currentTime + 0.5; world.bassWave(0.7); } }
    else { const l = story.idle(idle); lev = lev.map((v, i) => v + (l[i] - v) * Math.min(1, dt * 4)); }
    world.update(dt, { t: 0, lev, notes: null, from: 0, bars: null, beat: 0.5, beatf: idle * 1.6, dance: mode === 'opening' || mode === 'title' ? { move: 20, next: 20, mix: 0, q: idle * 1.2 % 8, len: 8 } : danceAt(DEMO, idle * 1.6), energy: 0.7, press, run: false });
  } else if (mode !== 'pause') {
    idle += dt; const b = idle * 1.6 % 1; if (b < dt * 1.6) { world.kick(0.55); if (Math.floor(idle * 1.6) % 2) world.bassWave(0.7); } const l = [0.5 * (1 - b), 0.5, 0.3 + 0.15 * Math.sin(idle * 1.1), 0.45 + 0.25 * Math.sin(idle * 0.5)]; lev = lev.map((v, i) => v + (l[i] - v) * Math.min(1, dt * 4));
    world.update(dt, { t: 0, lev, notes: null, from: 0, bars: null, beat: 1 - b, beatf: idle * 1.6, dance: danceAt(DEMO, idle * 1.6), mood: mode === 'result' ? resultMood : 0.75, press, run: false });
  } else world.update(0.0001, { t: G.clock, lev, notes: G.notes, from: G.from, bars: G.bars, chords: G.chords, beat: 0, beatf: G.beatf || 0, dance: danceAt(G.dance, G.beatf || 0), energy: 1, mood: G.mood, press, run: false });
}
window.__oto = { get state() { return G && { mode, t: G.clock, score: G.score, combo: G.combo, notes: G.notes.length, from: G.from, stat: G.stat, off: G.mutedAt, gains: G.tracks.map(t => +t.gain.gain.value.toFixed(2)), list: G.notes, life: G.life, mood: G.mood, dead: G.dead, dance: G.dance }; }, life(v) { life(v); hud(); }, get mode() { return mode; }, world, seek(s) { const a = G.auto, c = cache; for (const t of G.tracks) t.src.stop(); G.t0 = ctx.currentTime - s; G.tracks.forEach((t, i) => { const n = ctx.createBufferSource(); n.buffer = c.buf[i]; n.connect(t.gain); n.start(0, s); t.src = n; }); G.clock = s; G.notes.forEach(n => { if (n.t < s) n.state = 1; }); } };  // 動作確認用
requestAnimationFrame(frame); await refresh(); watch(); story.set('menu'); if (location.hash.includes('menu')) toMenu(); else if (!opt.seen) { mode = 'title'; story.set('title'); story.light([0, 0, 0, 0], 0.03, 0.4); story.jump(); show('gate'); $('open').focus(); } else toTitle(false);
