// サイバーパンクの夜の街。パートごとに違う場所が動く: ドラム=ビルが跳ねる / ベース=道の光の波 / ギター=レーザー / ボーカル=空のオーロラ
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { createAvatar } from './avatar.js';
import { createStage } from './stage.js';
import { createCity } from './city.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { COLORS, KEYS, HALF, LANE_W, laneX } from './lanes.js';
export const SPEED = 25;
const FOG = new THREE.Color('#0d0a26'), C = COLORS.map(c => new THREE.Color(c)), KC = KEYS.map(k => new THREE.Color(k.color));        // C: パートの色、KC: キーの色
// 道のカーブと坂。走った距離 S の位置で、道の向きが常に正面になるように、先の道だけが曲がって見える
const WAVES = { x: [[38, 100, 0], [8, 57, 1.3]], y: [[9, 103, 0.7], [2.5, 47, 2]] };
const bendJS = (axis, S, d, amp) => amp * WAVES[axis].reduce((o, [a, l, p]) => o + a * (Math.sin((S + d) / l + p) - Math.sin(S / l + p) - Math.cos(S / l + p) * d / l), 0);
const slope = S => WAVES.x.reduce((o, [a, l, p]) => o + a / l * Math.cos(S / l + p), 0), turnOf = S => WAVES.x.reduce((o, [a, l, p]) => o - a / l / l * Math.sin(S / l + p), 0);
const glslBend = axis => WAVES[axis].map(([a, l, p]) => `${a.toFixed(1)}*(sin((scroll+d)/${l.toFixed(1)}+${p.toFixed(1)})-sin(scroll/${l.toFixed(1)}+${p.toFixed(1)})-cos(scroll/${l.toFixed(1)}+${p.toFixed(1)})*d/${l.toFixed(1)})`).join('+');
const BEND = `vec2 bend(float z){ float d=max(0.,-z); return amp*vec2(${glslBend('x')},${glslBend('y')}); }`;
const rand = (a, b) => a + Math.random() * (b - a);

export function createWorld(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene(); scene.background = FOG.clone();
  const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 700);
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
  composer.addPass(new RenderPass(scene, camera));

  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.48, 0.5, 0.7); composer.addPass(bloom); composer.addPass(new OutputPass());

  const U = { time: { value: 0 }, scroll: { value: 0 }, kick: { value: 0 }, lev: { value: new THREE.Vector4() }, press: { value: new Float32Array(7) }, kc: { value: KC },
    waves: { value: new Float32Array(8).fill(999) }, fog: { value: FOG }, c0: { value: C[0] }, c1: { value: C[1] }, c2: { value: C[2] }, c3: { value: C[3] }, power: { value: 1 }, calm: { value: 1 }, amp: { value: 1 } };
  // 道の上に置くものを、道と一緒に曲げる
  const bendable = m => { m.onBeforeCompile = sh => { sh.uniforms.scroll = U.scroll; sh.uniforms.amp = U.amp; sh.vertexShader = `uniform float scroll,amp; ${BEND}\n` + sh.vertexShader.replace('#include <project_vertex>', 'vec4 wp=modelMatrix*vec4(transformed,1.); wp.xy+=bend(wp.z); vec4 mvPosition=viewMatrix*wp; gl_Position=projectionMatrix*mvPosition;'); }; return m; };
  const COMMON = `uniform float time,scroll,kick,calm,power; uniform vec4 lev; uniform float press[7]; uniform vec3 kc[7]; uniform float waves[8]; uniform vec3 fog,c0,c1,c2,c3;
    float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
    vec3 laneC(float i){return i<.5?c0:i<1.5?c1:i<2.5?c2:c3;} float laneL(float i){return i<.5?lev.x:i<1.5?lev.y:i<2.5?lev.z:lev.w;}`;
  const shader = (vertexShader, fragmentShader, more = {}) => new THREE.ShaderMaterial({ uniforms: U, vertexShader, fragmentShader: COMMON + fragmentShader, ...more });

  const city = createCity({ scene, U, shader, BEND, half: HALF, laneW: LANE_W });
  const rails = [-1, 1].map(s => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.16, 190, 1, 1, 90), bendable(new THREE.MeshBasicMaterial({ color: C[1].clone() }))); m.userData.c = C[s < 0 ? 2 : 3]; m.position.set(s * (HALF + 0.09), 0.08, -87); scene.add(m); return m; });

  // 空を飛ぶ車の光
  const CARS = 46, cars = new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, 0.1, 1), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), CARS), carO = new THREE.Object3D(); cars.frustumCulled = false; scene.add(cars);
  const fleet = Array.from({ length: CARS }, (_, i) => { const away = i % 2; cars.setColorAt(i, new THREE.Color(away ? '#ff3d7f' : '#9fe8ff').multiplyScalar(away ? 1.1 : 0.9)); return { away, x: (away ? 1 : -1) * rand(2.5, 7.5), y: rand(15, 27), z: rand(0, 230), v: rand(26, 60), l: rand(3, 8) }; });

  // ギターのレーザー
  const lasers = Array.from({ length: 12 }, (_, i) => { const s = i % 2 ? 1 : -1, m = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 190, 6, 1, true).translate(0, 95, 0), new THREE.MeshBasicMaterial({ color: C[2], transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.position.set(s * (10 + (i >> 1) * 1.5), 1 + (i >> 1) * 2, -58 - (i >> 1) * 14); m.userData = { s, k: i >> 1 }; scene.add(m); return m; });

  // ノーツ、小節の線、判定の線
  const shape = KEYS.map(k => k.wide ? [new THREE.BoxGeometry(HALF * 1.96, 0.1, 0.6, 12, 1, 1).translate(0, 0.07, 0), new THREE.BoxGeometry(HALF * 1.8, 0.03, 0.1, 12, 1, 1).translate(0, 0.135, 0)] : k.up ? [new THREE.BoxGeometry(LANE_W * 0.80, 0.22, 0.56).translate(0, 0.38, 0), new THREE.BoxGeometry(LANE_W * 0.62, 0.05, 0.2).translate(0, 0.51, 0)] : [new THREE.BoxGeometry(LANE_W * 0.88, 0.24, 0.62).translate(0, 0.16, 0), new THREE.BoxGeometry(LANE_W * 0.70, 0.05, 0.2).translate(0, 0.31, 0)]), tailGeo = new THREE.BoxGeometry(LANE_W * 0.46, 0.1, 1, 1, 1, 20).translate(0, 0.07, -0.5);
  const noteMat = KC.map(c => bendable(new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(0.95) }))), missMat = bendable(new THREE.MeshBasicMaterial({ color: '#23323d' })), missTail = bendable(new THREE.MeshBasicMaterial({ color: '#3a4a58', transparent: true, opacity: 0.3, depthWrite: false })), white = bendable(new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.6, 1.6) }));
  const tailMat = KC.map(c => bendable(new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(0.8), transparent: true, opacity: 0.6, depthWrite: false }))), tailOn = KC.map(c => bendable(new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(1.25) })));
  const pool = Array.from({ length: 260 }, () => { const g = new THREE.Group(), body = new THREE.Mesh(shape[0][0], noteMat[0]), cap = new THREE.Mesh(shape[0][1], white), tail = new THREE.Mesh(tailGeo, tailMat[0]); g.add(body, cap, tail); g.visible = false; scene.add(g); return { g, body, cap, tail }; });
  const bars = Array.from({ length: 12 }, () => { const m = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, 0.05).rotateX(-Math.PI / 2), bendable(new THREE.MeshBasicMaterial({ color: '#6f93a6', transparent: true, opacity: 0.35 }))); m.position.y = 0.012; m.visible = false; scene.add(m); return m; });
  // 道に書かれたコード。変わる瞬間に、文字の手前の線が判定の線に重なる
  const chordTex = {}, textOf = name => chordTex[name] ||= (() => { const c = document.createElement('canvas'); c.width = 512; c.height = 512; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; let px = 430; do g.font = `800 ${px -= 10}px "Segoe UI","Yu Gothic UI",sans-serif`; while (g.measureText(name).width > 480); g.setTransform(1, 0, 0, 480 / (px * 0.72), 0, 0); g.fillText(name, 256, px * 0.72); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; })();
  const signs = Array.from({ length: 14 }, () => { const g = new THREE.Group(), text = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 1, 10).rotateX(-Math.PI / 2).translate(0, 0.014, -0.5), bendable(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: textOf('C') }))), edge = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, 0.12).rotateX(-Math.PI / 2).translate(0, 0.013, 0), bendable(new THREE.MeshBasicMaterial({ color: C[1].clone().multiplyScalar(1.3), transparent: true, depthWrite: false }))); g.add(text, edge); g.visible = false; scene.add(g); return { g, text, edge }; });
  scene.add(new THREE.HemisphereLight('#efeaff', '#7d6bb8', 2.3)); const key = new THREE.DirectionalLight('#fff2ea', 2.2); key.position.set(-5, 9, 9); scene.add(key); const rim = new THREE.DirectionalLight('#8f5bff', 1.6); rim.position.set(7, 5, -8); scene.add(rim);
  const avatar = createAvatar(camera); const stage = createStage(C); stage.group.position.set(6.9, 1.1, -5.6); stage.group.rotation.y = -0.46; avatar.root.scale.setScalar(4); stage.group.add(avatar.root); scene.add(stage.group);
  const pads = KC.map((c, i) => { const k = KEYS[i], m = new THREE.Mesh(k.wide ? new THREE.PlaneGeometry(HALF * 1.94, 0.2).translate(0, -0.62, 0) : new THREE.RingGeometry(0.5, 0.62, 4, 1, Math.PI / 4).scale(LANE_W * 0.86, 0.62, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: c.clone(), transparent: true })); m.position.set(laneX(i), k.up ? 0.26 : 0.03, 0); scene.add(m); return m; });
  const line = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, 0.09).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.7, 1.8) })); line.position.y = 0.02; scene.add(line);

  // 当たったときの光の輪、柱、火花
  const rings = Array.from({ length: 16 }, () => { const m = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); m.visible = false; m.userData.age = 9; scene.add(m); return m; });
  const beams = KC.map((c, i) => { const m = new THREE.Mesh(KEYS[i].wide ? new THREE.PlaneGeometry(HALF * 2, 1.6).translate(0, 0.8, 0) : new THREE.PlaneGeometry(LANE_W * 0.9, 7).translate(0, 3.5, 0), new THREE.ShaderMaterial({ uniforms: { c: { value: c }, a: { value: 0 } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec2 u;uniform vec3 c;uniform float a;void main(){float e=smoothstep(0.,.3,u.x)*smoothstep(1.,.7,u.x);gl_FragColor=vec4(c*a*e*pow(clamp(1.-u.y,0.,1.),2.2)*.6,1.);}', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); m.position.x = laneX(i); scene.add(m); return m; });
  const PN = 700, pp = new Float32Array(PN * 3).fill(-99), pc = new Float32Array(PN * 3), pv = new Float32Array(PN * 3), pl = new Float32Array(PN); let pi = 0;
  const pg = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pp, 3)).setAttribute('color', new THREE.BufferAttribute(pc, 3));
  const sparks = new THREE.Points(pg, new THREE.PointsMaterial({ size: 0.13, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); sparks.frustumCulled = false; scene.add(sparks);
  // ノーツが砕けた破片と、当たった瞬間の白い光
  const CN = 240, chip = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), CN), chips = Array.from({ length: CN }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Vector3(), w: new THREE.Vector3(), s: new THREE.Vector3() })), chipO = new THREE.Object3D(); let chipI = 0; chip.frustumCulled = false; chip.setColorAt(0, KC[0]); scene.add(chip);
  const flashes = KEYS.map((k, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(k.wide ? HALF * 2 : LANE_W, k.wide ? 0.5 : 1.5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); m.position.set(laneX(i), k.up ? 0.28 : 0.05, 0); scene.add(m); return m; });
  function shatter(lane, grade) { const k = KEYS[lane], n = [5, 9, 14][grade], w = k.wide ? HALF : LANE_W * 0.42; for (let j = 0; j < n; j++) { const i = chipI = (chipI + 1) % CN, c = chips[i], big = j < 4; c.life = rand(0.4, 0.75); c.p.set(laneX(lane) + rand(-w, w), k.up ? 0.4 : 0.2, rand(-0.25, 0.25)); c.v.set(rand(-1, 1) * (3.2 + grade * 1.4), rand(4, 8.5) + grade * 1.3, rand(-5, 3)); c.r.set(rand(0, 6), rand(0, 6), rand(0, 6)); c.w.set(rand(-16, 16), rand(-16, 16), rand(-16, 16)); c.s.set(big ? rand(0.24, 0.42) : rand(0.1, 0.18), big ? 0.17 : 0.09, big ? 0.28 : 0.12); chip.setColorAt(i, tmpC.copy(KC[lane]).lerp(WHITE, j % 4 === 0 ? 0.7 : 0.1).multiplyScalar(1.25)); } chip.instanceColor.needsUpdate = true; }
  const tmpC = new THREE.Color(), WHITE = new THREE.Color(1, 1, 1);
  let aside = 0, asideTo = 0, ringI = 0, wave = 0, shake = 0, calm = false, base = 1, slow = 0, frames = 0;

  function burst(lane, n) { for (let k = 0; k < n; k++) { const i = pi = (pi + 1) % PN; const w = KEYS[lane].wide ? HALF : LANE_W * 0.4; pp.set([laneX(lane) + rand(-w, w), 0.3, rand(-0.2, 0.2)], i * 3); pv.set([rand(-3.2, 3.2), rand(3, 10) * (KEYS[lane].wide ? 0.5 : 1), rand(-3, 4)], i * 3); pl[i] = rand(0.35, 0.8); pc.set([KC[lane].r * 2, KC[lane].g * 2, KC[lane].b * 2], i * 3); } }
  function ring(lane, age, color, k) { const r = rings[ringI = (ringI + 1) % rings.length]; r.userData.age = age; r.material.color.copy(color).multiplyScalar(k); r.position.set(laneX(lane), KEYS[lane].up ? 0.3 : 0.05, 0); r.visible = true; }
  // grade: 2=極 1=良 0=並
  function hit(lane, grade) { const wide = KEYS[lane].wide; if (!wide) { ring(lane, 0, KC[lane], 0.8 + grade * 0.25); if (grade === 2) ring(lane, -0.22, WHITE, 0.6); } beams[lane].material.uniforms.a.value = [0.4, 0.65, 0.95][grade]; burst(lane, [8, 16, 26][grade]); shatter(lane, grade); const f = flashes[lane].material; f.color.copy(KC[lane]).lerp(WHITE, 0.12); f.opacity = calm ? 0.2 : [0.22, 0.34, 0.45][grade]; if (!calm) shake = Math.max(shake, [0, 0.35, 0.8][grade]); }
  // 外したとき: 光の輪のかわりに、赤くにぶく光る
  function fail(lane) { const f = flashes[lane].material; f.color.set('#ff1f3d'); f.opacity = 0.45; }
  function bassWave(v) { U.waves.value[wave = (wave + 1) % 8] = 0.01; rails.forEach(r => r.userData.v = Math.max(r.userData.v || 0, v)); }
  function kick(v) { U.kick.value = Math.max(U.kick.value, v); shake = Math.max(shake, v); }

  const fov = () => camera.aspect < 1 ? 82 : 62;
  function size() {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight, ratio = Math.min(devicePixelRatio, 1.75) * base; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); composer.setPixelRatio(ratio); composer.setSize(w, h);
    camera.aspect = w / h; camera.fov = fov(); const was = stage.group.position.x; stage.group.position.x = w / h < 1.1 ? 5.9 : w / h < 1.55 ? 6.9 : 6.2; stage.group.position.z = w / h < 1.1 ? -9 : -5.6; if (was !== stage.group.position.x) avatar.settle(); lean();
  }
  // 右にスマホを置くとき、景色ごと左に寄せる(aside: px)
  function lean() { const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight; if (aside) camera.setViewOffset(w, h, aside, 0, w, h); else camera.clearViewOffset(); camera.updateProjectionMatrix(); }
  addEventListener('resize', size); size();

  // s: {t:曲の時刻, lev:[4], notes, from, bars, beat:0〜1, run}
  function update(dt, s) {
    if (aside !== asideTo) { aside += (asideTo - aside) * Math.min(1, dt * 5); if (Math.abs(asideTo - aside) < 0.5) aside = asideTo; lean(); }
    U.time.value += dt; if (s.run) U.scroll.value = 400 + s.t * SPEED; else if (dt > 0.0005) U.scroll.value += dt * 8; const S = U.scroll.value, amp = U.amp.value; U.kick.value *= Math.exp(-dt * 7.5); shake *= Math.exp(-dt * 9);
    const L = U.lev.value; L.set(...s.lev); for (let i = 0; i < 8; i++) U.waves.value[i] = Math.min(999, U.waves.value[i] + dt * 62);
    const P = U.press.value; KEYS.forEach((_, k) => { const i = k; P[k] += ((s.press?.[i] ? 1 : 0) - P[k]) * Math.min(1, dt * 22); pads[i].material.color.copy(KC[i]).multiplyScalar(0.8 + P[k] * 1.6); pads[i].scale.setScalar(1 - P[k] * 0.1); });
    rails.forEach(r => { r.userData.v = (r.userData.v || 0) * Math.exp(-dt * 5); r.material.color.copy(r.userData.c).multiplyScalar(0.5 + 0.6 * r.userData.v); });
    const g = s.lev[2], T = U.time.value; lasers.forEach(m => { const { s: sd, k } = m.userData, d = -m.position.z; m.position.x = sd * (10 + k * 1.5) + bendJS('x', S, d, amp); m.position.y = 1 + k * 2 + bendJS('y', S, d, amp); m.rotation.z = sd * (0.28 + 0.5 * Math.sin(T * (0.5 + k * 0.07) + k * 1.1)); m.rotation.x = -0.25 + 0.2 * Math.cos(T * 0.6 + k); m.material.opacity = Math.max(0, g - 0.12) * 0.5 * (calm ? 0.5 : 1); m.visible = m.material.opacity > 0.01; });
    fleet.forEach((f, i) => { f.z = (f.z + dt * f.v * (f.away ? 1 : -1) + 230) % 230; const d = f.z; carO.position.set(f.x + bendJS('x', S, d, amp), f.y + bendJS('y', S, d, amp), -d); carO.scale.set(1, 1, f.l); carO.updateMatrix(); cars.setMatrixAt(i, carO.matrix); }); cars.instanceMatrix.needsUpdate = true;
    let n = 0;
    if (s.notes) for (let i = s.from; i < s.notes.length && n < pool.length; i++) {
      const o = s.notes[i], z = -(o.t - s.t) * SPEED; if (z < -150) break; if (o.state === 1 && !o.holding) continue; const end = z - o.h * SPEED; if (end > 9) continue;
      const p = pool[n++], miss = o.state === 2; p.g.visible = true; p.g.position.set(laneX(o.lane), 0, o.holding ? 0 : z); p.body.material = miss ? missMat : noteMat[o.lane]; p.body.geometry = shape[o.lane][0]; p.cap.geometry = shape[o.lane][1]; p.body.visible = !o.holding; p.cap.visible = !miss && !o.holding && !KEYS[o.lane].wide;
      const len = o.holding ? -end : o.h * SPEED; p.tail.visible = len > 0.05 && o.h > 0; p.tail.position.y = KEYS[o.lane].up ? 0.22 : 0; p.tail.scale.z = Math.max(0.01, len); p.tail.material = miss ? missTail : o.holding ? tailOn[o.lane] : tailMat[o.lane]; if (o.holding && Math.random() < dt * 40) burst(o.lane, 2);
    }
    for (; n < pool.length; n++) pool[n].g.visible = false;
    let b = 0; if (s.bars) for (const t of s.bars) { const z = -(t - s.t) * SPEED; if (z > 5) continue; if (z < -140 || b >= bars.length) break; bars[b].visible = true; bars[b++].position.z = z; } for (; b < bars.length; b++) bars[b].visible = false;
    let c = 0; if (s.chords) for (const o of s.chords) { const z = -(o.t - s.t) * SPEED; if (z > 9) continue; if (z < -130 || c >= signs.length) break; const g = signs[c++], len = Math.min(8.5, o.room * SPEED - 1.2); g.g.visible = true; g.g.position.z = z; g.text.material.map = textOf(o.name); g.text.scale.set(o.name.length > 2 ? 4.6 : 3.3, 1, len); g.text.position.z = -0.5; g.edge.visible = o.change; const near = Math.min(1, Math.max(0, (9 - z) / 9)); g.text.material.opacity = (o.change ? 0.62 : 0.26) * near; } for (; c < signs.length; c++) signs[c].g.visible = false;
    stage.update(dt, s.lev, U.kick.value, calm); avatar.update(dt, { beat: s.beatf, ...s.dance, energy: s.energy ?? 1, mood: s.mood ?? 0.75, lev: s.lev, kick: U.kick.value });
    for (const r of rings) if (r.visible) { const a = r.userData.age += dt * 3.2; r.scale.setScalar(Math.max(0.01, 0.4 + a * 1.25)); r.material.opacity = a < 0 ? 0 : Math.max(0, 1 - a); if (a > 1) r.visible = false; }
    for (const m of flashes) m.material.opacity *= Math.exp(-dt * 11);
    chips.forEach((c, i) => { if (c.life <= 0) { if (c.p.y > -50) { c.p.y = -99; chipO.position.copy(c.p); chipO.scale.setScalar(0.001); chipO.updateMatrix(); chip.setMatrixAt(i, chipO.matrix); } return; } c.life -= dt; c.v.y -= dt * 24; c.p.addScaledVector(c.v, dt); if (c.p.y < 0.05 && c.v.y < 0) { c.p.y = 0.05; c.v.y *= -0.45; c.v.x *= 0.7; } c.r.addScaledVector(c.w, dt); chipO.position.copy(c.p); chipO.rotation.set(c.r.x, c.r.y, c.r.z); chipO.scale.copy(c.s).multiplyScalar(Math.min(1, Math.max(0.001, c.life * 4))); chipO.updateMatrix(); chip.setMatrixAt(i, chipO.matrix); }); chip.instanceMatrix.needsUpdate = true;
    for (const m of beams) m.material.uniforms.a.value *= Math.exp(-dt * 8);
    for (let i = 0; i < PN; i++) if (pl[i] > 0) { pl[i] -= dt; pv[i * 3 + 1] -= dt * 17; for (let k = 0; k < 3; k++) pp[i * 3 + k] += pv[i * 3 + k] * dt; if (pl[i] <= 0) pp[i * 3 + 1] = -99; } pg.attributes.position.needsUpdate = pg.attributes.color.needsUpdate = true;
    const q = calm ? 0 : 1; camera.position.set(Math.sin(T * 0.31) * 0.28 * q, 4.5 + Math.sin(T * 0.43) * 0.12 * q - shake * 0.10 * q, 6.4); camera.lookAt(Math.sin(T * 0.23) * 0.5 * q, -0.9, -17); const free = api.shot?.(camera); if (!free) { if (camera.fov !== fov()) { camera.fov = fov(); camera.updateProjectionMatrix(); } camera.rotation.z += Math.sin(T * 0.19) * 0.012 * q - turnOf(S) * 8 * amp * q; } const pan = -slope(S) * 75 * amp; city.update({ beat: s.beatf || 0, energy: s.energy ?? 1, pan, calm }, dt);
    composer.render(dt);
    if (s.film) return; frames++; if (dt > 0.022 && dt < 0.2) slow++; if (frames >= 90) { if (slow > 45 && base > 0.75) { base -= 0.15; size(); } frames = slow = 0; }  // 重いときは、画質を自動で下げる
  }
  // 街の電気。part: パートごとの色の強さ(0〜1)、power: 窓と店の灯り(0〜1)、exposure: 全体の明るさ
  const all = [...C, ...KC], tint = all.map(c => c.clone());
  function setLight(part, power, exposure) { all.forEach((c, i) => c.copy(tint[i]).multiplyScalar(Math.max(i < 4 ? 0.015 : 0.16, part[i < 4 ? i : KEYS[i - 4].part]))); U.power.value = power; renderer.toneMappingExposure = exposure; }
  const api = { U, setLight, shot: null, colors: all, road: [...pads, line, ...rails], stage, update, avatar, city, renderer, hit, fail, kick, bassWave, size, setAside(px, now) { asideTo = px; if (now) { aside = px; lean(); } }, setCalm(v) { calm = v; U.calm.value = v ? 0.35 : 1; U.amp.value = v ? 0.45 : 1; bloom.strength = v ? 0.25 : 0.48; }, get quality() { return base; }, bloom, scene, camera, laneX };
  return api;
}
