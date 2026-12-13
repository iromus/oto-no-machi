// 踊る女の子: VTuber と同じ VRM 形式の3Dモデルを、人の動きのデータで踊らせる。モデルは cast.js の一覧から選べる
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from './vendor/three-vrm.module.min.js';
import { VRMAnimationLoaderPlugin, createVRMAnimationClip } from './vendor/three-vrm-animation.module.min.js';
import { CLIPS, MOVES } from './dance.js';
import { CAST } from './cast.js';
import { COLORS } from './lanes.js';
const { sin, cos, PI, max, min, abs, floor, sqrt, atan2 } = Math, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), UP = V(0, 1, 0);
const FINGERS = ['Index', 'Middle', 'Ring', 'Little'].flatMap(f => ['Proximal', 'Intermediate', 'Distal'].map(j => f + j));

// 動きのデータを整える: 正面を向ける、動き回る幅を舞台に収める、左右を入れかえる
function tidy(clip, vrm, flip, span) {                                                   // span: 使う範囲(秒)。この間の立ち位置の真ん中を、舞台の真ん中に合わせる
  const c = clip.clone(), node = {}, swap = {}; for (const b of Object.keys(vrm.humanoid.humanBones)) { const n = vrm.humanoid.getNormalizedBoneNode(b); if (n) node[b] = n.name; }
  for (const b in node) swap[node[b]] = node[b.startsWith('left') ? 'right' + b.slice(4) : b.startsWith('right') ? 'left' + b.slice(5) : b] || node[b];
  c.tracks = c.tracks.filter(t => /\.(quaternion|position)$/.test(t.name) && Object.values(node).includes(t.name.split('.')[0])); const q = Q(), f = V(); let sx = 0, sz = 0;
  const of = k => c.tracks.find(t => t.name === `${node.hips}.${k}`), rot = of('quaternion'), pos = of('position'); for (let i = 0; i < rot.values.length; i += 4) { f.set(0, 0, 1).applyQuaternion(q.fromArray(rot.values, i)); sx += f.x; sz += f.z; }
  const fix = Q().setFromAxisAngle(UP, -atan2(sx, sz)), mean = V(); for (let i = 0; i < rot.values.length; i += 4) q.fromArray(rot.values, i).premultiply(fix).toArray(rot.values, i);
  if (pos) { const n = pos.values.length / 3, lo = V(9, 0, 9), hi = V(-9, 0, -9), D = clip.duration; for (let i = 0; i < n; i++) if (!span || ((pos.times[i] - span[0]) % D + D) % D <= span[1] - span[0]) { f.fromArray(pos.values, i * 3); lo.min(f); hi.max(f); } mean.addVectors(lo, hi).multiplyScalar(0.5).setY(0); for (let i = 0; i < n; i++) { f.fromArray(pos.values, i * 3).sub(mean).applyQuaternion(fix); f.x *= 0.75; f.z *= 0.6; f.toArray(pos.values, i * 3); } }
  if (flip) for (const t of c.tracks) { const [n, k] = t.name.split('.'), v = t.values; t.name = `${swap[n] || n}.${k}`; if (k === 'position') for (let i = 0; i < v.length; i += 3) v[i] *= -1; else for (let i = 0; i < v.length; i += 4) { v[i + 1] *= -1; v[i + 2] *= -1; } }
  return c;
}

// 古い形式(VRM 0)は後ろ向きに作られている。前向きの骨組みを別に用意して踊らせ、その姿勢を毎コマ写す。新しい形式はそのまま使う
function bridge(vrm) {
  const h = vrm.humanoid; if (vrm.meta?.metaVersion !== '0') return { body: vrm, base: vrm.scene, copy() {} };
  const base = new THREE.Group(), node = {}, pair = []; for (const b of Object.keys(h.humanBones)) { const n = h.getNormalizedBoneNode(b); if (!n) continue; const m = node[b] = new THREE.Object3D(); m.name = 'Rig_' + b; m.position.set(-n.position.x, n.position.y, -n.position.z); pair.push([n, m, b]); }
  for (const [n, m] of pair) { const p = pair.find(q => q[0] === n.parent); (p ? p[1] : base).add(m); } base.rotation.y = PI; vrm.scene.rotation.y = PI; vrm.scene.add(base);
  return { base, body: { meta: { metaVersion: '1' }, humanoid: { humanBones: h.humanBones, normalizedRestPose: h.normalizedRestPose, getNormalizedBoneNode: b => node[b] || null } }, copy() { for (const [n, m, b] of pair) { n.quaternion.set(-m.quaternion.x, m.quaternion.y, -m.quaternion.z, m.quaternion.w); if (b === 'hips') n.position.set(-m.position.x, m.position.y, -m.position.z); } } };
}

export function createAvatar(camera) {
  const root = new THREE.Group(), api = { root, ready: false, id: '', update: glow, cheer() { joy = 2.2; }, settle() { moved = true; }, trip() { if (slip <= 0) slip = 0.7; }, vrm: null }; let joy = 0, slip = 0, moved = false, want = '', drop = null;
  const mic = new THREE.Group(), guitar = new THREE.Group(), basic = (c, k = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) }), add = (g, geo, mat, p) => { const m = new THREE.Mesh(geo, mat); if (p) m.position.set(...p); g.add(m); return m; };
  { const a = new THREE.CylinderGeometry(0.013, 0.01, 0.15, 16), b = new THREE.MeshStandardMaterial({ color: '#17152b', roughness: 0.35, metalness: 0.6 }); add(mic, a, b); add(mic, new THREE.SphereGeometry(0.026, 20, 16), new THREE.MeshStandardMaterial({ color: '#b9b6d6', roughness: 0.5, metalness: 0.7 }), [0, 0.092, 0]).scale.y = 1.12; add(mic, new THREE.TorusGeometry(0.019, 0.004, 8, 24), basic('#ff4fa3', 1.3), [0, 0.068, 0]).rotation.x = PI / 2; }
  { const q = new THREE.Shape(); q.moveTo(-0.17, 0.02); q.bezierCurveTo(-0.2, 0.14, -0.08, 0.16, -0.02, 0.1); q.bezierCurveTo(0.03, 0.07, 0.07, 0.14, 0.15, 0.12); q.lineTo(0.09, 0.03); q.lineTo(0.09, -0.03); q.lineTo(0.15, -0.1); q.bezierCurveTo(0.06, -0.12, 0.03, -0.07, -0.02, -0.1); q.bezierCurveTo(-0.1, -0.17, -0.2, -0.11, -0.17, 0.02);
    const body = new THREE.ExtrudeGeometry(q, { depth: 0.03, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2 }), holo = new THREE.MeshBasicMaterial({ color: '#22e6c0', transparent: true, opacity: 0.32, depthWrite: false }), edge = new THREE.LineBasicMaterial({ color: new THREE.Color('#7dffe4').multiplyScalar(1.5) });
    const wire = (geo, p) => { const m = new THREE.Mesh(geo, holo), e = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 35), edge); m.position.set(...p); e.position.set(...p); guitar.add(m, e); }; wire(body, [0, 0, 0]); wire(new THREE.BoxGeometry(0.42, 0.034, 0.02), [0.29, 0, 0.02]); wire(new THREE.BoxGeometry(0.1, 0.06, 0.02), [0.54, 0.008, 0.02]); for (const y of [-0.008, 0, 0.008]) add(guitar, new THREE.BoxGeometry(0.58, 0.002, 0.002), basic('#ffffff', 1.3), [0.2, y, 0.045]); }
  mic.visible = guitar.visible = false; root.add(guitar);
  // おどる子がいないとき(モデルを置いていない、読み込み中)は、4つの音の灯りが舞台で回る
  const orbs = new THREE.Group(), lamp = COLORS.map(c => add(orbs, new THREE.SphereGeometry(0.07, 24, 16), basic(c, 1.5))); let turn = 0; root.add(orbs);
  function glow(dt, { lev = [], kick = 0 }) { turn += dt * 0.9; lamp.forEach((m, i) => { const a = turn + i * PI / 2, v = lev[i] || 0; m.position.set(cos(a) * 0.34, 0.95 + 0.07 * sin(turn * 1.7 + i * 2) + 0.12 * v, sin(a) * 0.34); m.scale.setScalar(0.75 + 1.1 * v + 0.15 * kick); }); }

  const loader = new GLTFLoader(); loader.register(p => new VRMLoaderPlugin(p)); loader.register(p => new VRMAnimationLoaderPlugin(p)); const load = f => loader.loadAsync(`./model/${f}`);
  let anims = null; const motions = () => anims ||= Promise.all(Object.values(CLIPS).map(c => load(`${c.file}.vrma`)));
  api.use = async id => {                                                                // キャラを入れかえる。読み込めたら true
    const who = CAST.find(c => c.id === id) || CAST[0]; want = who.id; if (api.id === want) return true;
    try { const [g, a] = await Promise.all([load(who.file), motions()]); if (want !== who.id) return false; drop?.(); build(who, g, a); orbs.visible = false; api.id = who.id; api.ready = true; return true; } catch (e) { console.error('モデルを読み込めませんでした。', e); return false; }
  };
  function build(who, g, anims) {
    const vrm = api.vrm = g.userData.vrm; VRMUtils.removeUnnecessaryVertices(g.scene); VRMUtils.combineSkeletons(g.scene); vrm.scene.traverse(o => { o.frustumCulled = false; }); const pick = (o, n) => o[Object.keys(o).find(k => n.includes(k)) || 'OTHER'];
    const mats = new Set(); vrm.scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => mats.add(m)); }); for (const m of mats) { const k = pick(who.light, m.name); m.color.multiplyScalar(k); m.shadeColorFactor?.multiplyScalar(k); if (m.parametricRimColorFactor && !m.isOutline && !/FACE|EYE|Face/.test(m.name)) { m.parametricRimColorFactor.set(pick(who.rim, m.name)); m.parametricRimFresnelPowerFactor = 3.2; m.parametricRimLiftFactor = 0.02; m.rimLightingMixFactor = 0; } }   // 夜の街の強い光で白く飛ばないように
    root.add(vrm.scene);
    const { body, base, copy } = bridge(vrm), bone = n => body.humanoid.getNormalizedBoneNode(n), mixer = new THREE.AnimationMixer(base), raw = Object.fromEntries(Object.keys(CLIPS).map((k, i) => [k, createVRMAnimationClip(anims[i].userData.vrmAnimations[0], body)]));
    const acts = MOVES.map(m => { const a = (({ at }) => { const n = at.length - 1, a = at[m.from % n], b = at[(m.from + 8) % n]; return mixer.clipAction(tidy(raw[m.clip], body, m.flip, n <= 8 ? null : [a, b > a ? b : b + raw[m.clip].duration])); })(CLIPS[m.clip]); a.play(); a.weight = 0; return a; }), dur = MOVES.map(m => raw[m.clip].duration), low = mixer.clipAction(tidy(raw.shy, body)); low.play(); low.weight = 0;
    const timeOf = (i, q) => { const { at } = CLIPS[MOVES[i].clip], n = at.length - 1, loop = at[n] - at[0], x = MOVES[i].from + q, k = floor(x), j = ((k % n) + n) % n, t = at[j] + (at[j + 1] - at[j]) * (x - k) + loop * floor(k / n); return ((t % dur[i]) + dur[i]) % dur[i]; };
    drop = () => { mixer.stopAllAction(); mixer.uncacheRoot(base); mic.removeFromParent(); root.remove(vrm.scene); VRMUtils.deepDispose(vrm.scene); };
    // 髪や服の揺れは、大きさに合わせて強さをそろえる
    const S = root.getWorldScale(V()).x, springs = vrm.springBoneManager; if (springs) { for (const j of springs.joints) { j.settings.stiffness *= S; j.settings.gravityPower *= S; j.settings.hitRadius *= S; } for (const c of springs.colliders) if (c.shape.radius) c.shape.radius *= S; }
    vrm.lookAt.target = camera; const handR = bone('rightHand'); handR.add(mic); mic.position.set(-0.075, -0.03, 0.012); mic.rotation.x = PI / 2;

    const rootQ = Q(), A = V(), B = V(), C = V(), D = V(), E = V(), N = V(), X = V(), Y = V(), Z = V(), T = V(), m4 = new THREE.Matrix4(), q1 = Q(), q2 = Q(), q3 = Q(), eul = new THREE.Euler();
    const at = (o, v) => root.worldToLocal(o.getWorldPosition(v)), rot = (o, q) => o.getWorldQuaternion(q).premultiply(rootQ), frame = (q, x, y, z) => q.setFromRotationMatrix(m4.makeBasis(x, y, z));
    const L = Object.fromEntries(['left', 'right'].map(s => { const u = bone(s + 'UpperArm'), l = bone(s + 'LowerArm'), h = bone(s + 'Hand'); return [s, { u, l, h, a: l.position.length(), b: h.position.length(), k: s === 'left' ? 1 : -1, f: FINGERS.map(f => bone(s + f)).filter(Boolean) }]; }));
    // 手を目標に届かせる。hand: 手の向き(小指から親指の方向 z と、指先の方向 x)
    function reach(s, target, pole, w, hz, hx, curl) {
      const o = L[s]; at(o.u, A); D.copy(target).sub(A); const d = min(D.length(), (o.a + o.b) * 0.995), x = (o.a ** 2 - o.b ** 2 + d * d) / (2 * d), h = sqrt(max(0, o.a ** 2 - x * x)); D.normalize(); N.copy(pole).addScaledVector(D, -pole.dot(D)).normalize(); E.copy(A).addScaledVector(D, x).addScaledVector(N, h); C.copy(A).addScaledVector(D, d);
      X.copy(E).sub(A).normalize(); B.copy(C).sub(E).normalize(); Y.crossVectors(X, B).normalize().multiplyScalar(-o.k); const U = X.clone().multiplyScalar(o.k), F = B.clone().multiplyScalar(o.k);
      frame(q1, U, Y, Z.crossVectors(U, Y)); frame(q2, F, Y, Z.crossVectors(F, Y)); rot(o.u.parent, q3).invert(); o.u.quaternion.slerp(q3.multiply(q1), w); o.l.quaternion.slerp(q3.copy(q1).invert().multiply(q2), w);
      Z.copy(hz).normalize(); X.copy(hx).addScaledVector(Z, -hx.dot(Z)).normalize().multiplyScalar(o.k); frame(q3, X, Y.crossVectors(Z, X), Z); o.h.quaternion.slerp(q2.invert().multiply(q3), w); for (const f of o.f) f.quaternion.slerp(q3.setFromAxisAngle(Z.set(0, 0, 1), -o.k * curl), w);
    }
    const bend = (n, x, y = 0, z = 0) => { const b = bone(n); if (b) b.quaternion.multiply(q3.setFromEuler(eul.set(x, y, z))); };
    let sad = 0, micOn = 0, guiOn = 0, sing = 0, vow = 0, blink = 2, jump = 0, vy = 0, clock = 0, seen = 0, smile = 0, lookW = 0; const ex = vrm.expressionManager, go = (v, to, k) => v + (to - v) * min(1, k);

    api.update = (dt, { beat, move = 0, next = 0, mix = 0, q = 0, len = 8, mood = 0.75, lev, kick = 0 }) => {
      clock += dt; sad = go(sad, min(1, max(0, (0.6 - mood) / 0.4)), dt * 2.5); slip = max(0, slip - dt); q -= sad * (0.3 + 0.25 * sin(clock * 1.3));   // mood: 演奏の出来(0〜1)。下がると、拍から遅れ、動きが小さくなり、うつむく
      const now = MOVES[mix > 0.5 ? next : move]; if (moved || abs(beat - seen) > 2) { moved = false; springs?.reset(); } seen = beat;
      for (const a of acts) a.weight = 0; if (next !== move) { acts[next].time = timeOf(next, q - len); acts[next].weight = mix * (1 - sad * 0.8); } acts[move].time = timeOf(move, q); acts[move].weight = (next === move ? 1 : 1 - mix) * (1 - sad * 0.8); low.time = clock % raw.shy.duration; low.weight = sad * 0.8; mixer.update(0);
      const st2 = slip > 0 ? sin((0.7 - slip) / 0.7 * PI) : 0;                              // つまずく
      if (joy === 2.2 && jump <= 0) vy = 2.3; joy = max(0, joy - dt); if (vy || jump > 0) { vy -= dt * 9.5; jump = max(0, jump + vy * dt); if (!jump) vy = 0; } vrm.scene.position.y = jump;
      bend('spine', 0.03 * kick + 0.14 * sad + 0.3 * st2, 0, 0.16 * st2 * sin(slip * 9)); bend('neck', 0.05 * kick + 0.1 * sad); bend('head', 0.05 * kick + 0.12 * sad);
      root.updateWorldMatrix(true, false); rootQ.copy(root.getWorldQuaternion(q1)).invert(); vrm.scene.updateMatrixWorld(true);

      // 顔をこちらへ向ける
      const head = bone('head'), neck = bone('neck'); root.worldToLocal(T.copy(camera.position)); at(head, A); T.sub(A).applyQuaternion(rot(neck.parent, q1).invert()); const yaw = atan2(T.x, T.z), pitch = -atan2(T.y, Math.hypot(T.x, T.z)); lookW = go(lookW, abs(yaw) < 1.5 && sad < 0.5 ? 0.6 : 0, dt * 5);
      q2.setFromEuler(eul.set(max(-0.3, min(0.3, pitch)), max(-0.85, min(0.85, yaw)), 0, 'YXZ')); q3.copy(neck.quaternion).multiply(head.quaternion); q3.slerp(q2, lookW); neck.quaternion.slerp(q1.identity().slerp(q3, 0.4), lookW); head.quaternion.copy(neck.quaternion).invert().multiply(q3); eul.order = 'XYZ'; neck.updateMatrixWorld(true);

      micOn = go(micOn, now.mic && sad < 0.5 ? 1 : 0, dt * 7); mic.visible = micOn > 0.04; mic.scale.setScalar(max(0.001, micOn)); guiOn = go(guiOn, now.guitar && sad < 0.5 ? 1 : 0, dt * 7); guitar.visible = guiOn > 0.04;
      if (mic.visible) { at(head, A); rot(head, q1); const mouth = V(0, 0.055, 0.1).applyQuaternion(q1).add(A), t = V(-0.06, -0.125, 0.125).applyQuaternion(q1).add(mouth); reach('right', t, V(-0.45, -1, 0).applyQuaternion(rot(bone('spine'), q2)), micOn, mouth.clone().sub(t), V(0.75, 0.2, -0.5).applyQuaternion(q1), 1.1); }
      if (guitar.visible) {
        at(bone('hips'), A); rot(bone('chest') || bone('spine'), q1); eul.set(0, 0, 0.36); const gq = q1.clone(), gp = V(-0.02, 0.06, 0.2).applyQuaternion(gq).add(A); gq.multiply(q2.setFromEuler(eul)); guitar.position.copy(gp); guitar.quaternion.copy(gq); guitar.scale.setScalar(guiOn); const on = (x, y, z) => V(x, y, z).applyQuaternion(gq), st = 0.05 * sin(PI * 2 * beat);
        reach('right', on(-0.07, 0.07 + st, 0.085).add(gp), on(-1, 0.1, -0.5), guiOn, on(0.5, 0.8, 0), on(0.8, -0.55, -0.12), 0.45); reach('left', on(0.34 - 0.09 * (floor(beat / 2) % 2), -0.06, 0.02).add(gp), on(0.5, -1, 0.1), guiOn, on(-1, 0.1, 0.1), on(0, 1, 0.25), 0.8);
      }

      // 表情
      sing = go(sing, max(0, lev[3] - 0.1) * 1.5 * (1 - sad), dt * 18); if (sing < 0.08) vow = (floor(beat * 2) * 7 + 3) % 5; const open = min(0.9, sing), V5 = ['aa', 'ih', 'ou', 'ee', 'oh']; smile = go(smile, sad > 0.3 ? 0 : joy > 0 ? 1 : mood > 0.88 ? 0.7 : 0, dt * 6);
      vow = (floor(beat * 2) * 7) % 5; V5.forEach((v, i) => ex.setValue(v, go(ex.getValue(v) || 0, (i === ((vow % 5) + 5) % 5 ? open : 0) * (1 - 0.6 * smile), dt * 20))); blink -= dt; if (blink < -0.14) blink = 1.6 + Math.random() * 3.2; ex.setValue('blink', blink < 0 ? sin(PI * min(1, -blink / 0.14)) * (1 - smile) : 0); ex.setValue('happy', smile); ex.setValue('relaxed', 0.35 * (1 - sad) * (1 - smile)); ex.setValue('sad', sad * 0.9);
      copy(); vrm.update(min(dt, 1 / 30));
    };
  }
  return api;
}
