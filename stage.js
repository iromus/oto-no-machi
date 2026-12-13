// 宙に浮くステージ: 六角形の床、回る光の輪、音で伸びる光の柱、ホログラムの幕、下向きの噴射、浮かぶスピーカー
import * as THREE from 'three';
const { sin, cos, PI, max, min } = Math;

export function createStage(colors) {                                                    // colors: [ドラム, ベース, ギター, ボーカル]
  const g = new THREE.Group(), metal = new THREE.MeshStandardMaterial({ color: '#2a2950', roughness: 0.38, metalness: 0.35 }), dark = new THREE.MeshStandardMaterial({ color: '#15142e', roughness: 0.5, metalness: 0.3 }), cyan = new THREE.Color('#22e6ff'), pink = colors[3];
  const add = (geo, mat, p = [0, 0, 0], r = [0, 0, 0], parent = g) => { const m = new THREE.Mesh(geo, mat); m.position.set(...p); m.rotation.set(...r); parent.add(m); return m; };
  const lit = (c, k = 1.4) => new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(k) }), add2 = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }, flat = [PI / 2, 0, PI / 6];
  const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

  // 床と、その下
  add(new THREE.CylinderGeometry(2.4, 2.2, 0.24, 6), metal, [0, -0.13, 0]); add(new THREE.CylinderGeometry(2.0, 0.62, 0.95, 6), dark, [0, -0.72, 0]); add(new THREE.CylinderGeometry(0.62, 0.42, 0.28, 6), metal, [0, -1.33, 0]);
  const grid = canvas(1024, 1024, (c, w) => { c.fillStyle = '#12112b'; c.fillRect(0, 0, w, w); c.lineWidth = 3; const s = 46; for (let y = -1; y < 16; y++) for (let x = -1; x < 14; x++) { const cx = x * s * 1.732 + (y % 2) * s * 0.866, cy = y * s * 1.5; c.strokeStyle = `rgba(120,110,255,${0.16 + 0.3 * Math.random()})`; c.beginPath(); for (let k = 0; k < 6; k++) c.lineTo(cx + s * 0.94 * cos(PI / 6 + k * PI / 3), cy + s * 0.94 * sin(PI / 6 + k * PI / 3)); c.closePath(); c.stroke(); } });
  add(new THREE.CircleGeometry(2.28, 6, PI / 6), new THREE.MeshBasicMaterial({ map: grid }), [0, -0.005, 0], [-PI / 2, 0, 0]);
  const edge = add(new THREE.TorusGeometry(2.37, 0.045, 8, 6), lit(cyan), [0, -0.01, 0], flat), low = add(new THREE.TorusGeometry(2.08, 0.025, 8, 6), lit(pink), [0, -0.25, 0], flat), spot = add(new THREE.RingGeometry(0.98, 1.03, 64), lit(pink, 1.2), [0, 0.004, 0], [-PI / 2, 0, 0]);
  add(new THREE.CircleGeometry(0.75, 40), new THREE.MeshBasicMaterial({ color: '#05040f', transparent: true, opacity: 0.6, depthWrite: false }), [0, 0.008, 0], [-PI / 2, 0, 0]);
  for (let k = 0; k < 6; k++) { const a = k * PI / 3, seam = add(new THREE.BoxGeometry(0.035, 1.62, 0.035), lit(k % 2 ? cyan : pink, 0.8)); seam.position.set(sin(a) * 1.33, -0.72, cos(a) * 1.33); seam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(sin(a) * 1.4, 0.95, cos(a) * 1.4).normalize()); }

  // 噴射
  const jetM = new THREE.ShaderMaterial({ ...add2, uniforms: { c: { value: cyan }, t: { value: 0 }, k: { value: 1 } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;uniform vec3 c;uniform float t,k;void main(){float a=pow(clamp(u.y,0.,1.),2.)*(.5+.18*sin(u.y*34.+t*16.))*k;gl_FragColor=vec4(mix(vec3(.5,.3,1.),c,u.y)*a,1.);}' });
  add(new THREE.CylinderGeometry(0.36, 1.15, 2.6, 32, 1, true), jetM, [0, -2.7, 0]); add(new THREE.CylinderGeometry(0.18, 0.4, 2.1, 24, 1, true), jetM, [0, -2.5, 0]); const core = add(new THREE.SphereGeometry(0.34, 20, 14), lit(cyan, 1.6), [0, -1.45, 0]); core.scale.y = 0.35;

  // 回る輪
  const orbits = [[2.85, 1.35, cyan, 0.09, 0.35], [2.85, 0.5, cyan, 0.09, 0.35], [3.15, 0.95, pink, -0.06, -0.24]].map(([R, arc, c, tilt, v], i) => { const o = new THREE.Group(); o.rotation.x = tilt; g.add(o); const m = add(new THREE.TorusGeometry(R, 0.028, 8, 60, arc * PI), lit(c, 1.2), [0, -0.3 - 0.1 * (i > 1), 0], [PI / 2, 0, i === 1 ? 1.45 * PI : 0], o); m.userData.v = v; return m; });

  // 後ろ半分の、音で伸びる柱
  const N = 33, bars = new THREE.InstancedMesh(new THREE.BoxGeometry(0.085, 1, 0.03).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ ...add2, opacity: 0.85 }), N), o = new THREE.Object3D(), hue = new THREE.Color(), hs = new Float32Array(N); bars.frustumCulled = false; g.add(bars);
  for (let i = 0; i < N; i++) { const u = i / (N - 1) * 3, k = min(2, Math.floor(u)), order = [0, 2, 3, 1]; hue.copy(colors[order[k]]).lerp(colors[order[k + 1]], u - k); bars.setColorAt(i, hue); }

  // ホログラムの幕
  const film = canvas(2048, 512, (c, w, h) => { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.textBaseline = 'middle'; for (let k = 0; k < 2; k++) { c.font = '800 230px "Yu Gothic UI",sans-serif'; c.fillText('音の街', 60 + k * 1024, 220); c.font = '700 64px Bahnschrift,"Segoe UI",sans-serif'; c.fillText('OTO CITY LIVE', 66 + k * 1024, 400); c.font = '600 34px Bahnschrift,"Segoe UI",sans-serif'; c.fillText('SOUND SYSTEM 04 / NIGHT DRIVE', 560 + k * 1024, 400); } });
  film.wrapS = THREE.RepeatWrapping; const filmU = { m: { value: film }, t: { value: 0 }, v: { value: 0 }, a: { value: pink }, b: { value: cyan } };
  add(new THREE.CylinderGeometry(2.75, 2.75, 1.25, 48, 1, true, PI * 0.62, PI * 0.76), new THREE.ShaderMaterial({ ...add2, uniforms: filmU, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec2 u;uniform sampler2D m;uniform float t,v;uniform vec3 a,b;void main(){vec2 q=vec2((1.-u.x)*1.15+t*.035,u.y);float s=texture2D(m,q).r;float line=.72+.28*sin(u.y*150.-t*7.);float e=smoothstep(0.,.1,u.x)*smoothstep(1.,.9,u.x);float rim=smoothstep(.035,.0,min(u.y,1.-u.y));gl_FragColor=vec4(mix(a,b,u.x)*(s*(.5+.5*v)+.07+rim*.6)*line*e,1.);}' }), [0, 3.1, 0]);

  // 後ろの光: 髪の色が夜の街に溶けないように
  const halo = add(new THREE.PlaneGeometry(9, 9), new THREE.ShaderMaterial({ ...add2, uniforms: { k: { value: 0.5 } }, vertexShader: 'varying vec2 u;void main(){u=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;uniform float k;void main(){float d=length(u*vec2(1.25,1.));float a=pow(max(0.,1.-d),2.);gl_FragColor=vec4(mix(vec3(.16,.2,.62),vec3(.62,.2,.6),clamp(.5-u.y*.6,0.,1.))*a*k,1.);}' }), [0, 3.4, -2.3]);

  // スピーカー
  const speakers = [-1, 1].map(s => { const q = new THREE.Group(); q.position.set(s * 2.25, 1.9, -1.35); q.rotation.y = -s * 0.35; g.add(q); add(new THREE.BoxGeometry(0.72, 1.15, 0.5), dark, [0, 0, 0], [0, 0, 0], q); add(new THREE.BoxGeometry(0.78, 0.04, 0.54), lit(s > 0 ? pink : cyan), [0, 0.59, 0], [0, 0, 0], q); add(new THREE.BoxGeometry(0.78, 0.04, 0.54), lit(s > 0 ? pink : cyan), [0, -0.59, 0], [0, 0, 0], q); const cones = [[0.24, -0.2], [0.14, 0.3]].map(([r, y]) => { const m = add(new THREE.TorusGeometry(r, 0.03, 8, 32), lit(s > 0 ? cyan : pink), [0, y, 0.26], [0, 0, 0], q); add(new THREE.CircleGeometry(r * 0.92, 24), metal, [0, y, 0.255], [0, 0, 0], q); return m; }); return { q, cones, s }; });

  let T = 0;
  return { group: g, update(dt, lev, kick, calm) {
    T += dt; jetM.uniforms.t.value = filmU.t.value = T; filmU.v.value = lev[3]; jetM.uniforms.k.value = 0.8 + 0.6 * lev[1]; core.scale.x = core.scale.z = 1 + 0.15 * kick; halo.material.uniforms.k.value = 0.75 + 0.3 * kick;
    for (const m of orbits) m.rotation.z += dt * m.userData.v * (1 + lev[2]); edge.material.color.copy(cyan).multiplyScalar(0.8 + 1.1 * kick); low.material.color.copy(pink).multiplyScalar(0.7 + 0.9 * lev[3]); spot.scale.setScalar(1 + 0.14 * kick);
    const part = [0, 2, 3, 1]; for (let i = 0; i < N; i++) { const u = i / (N - 1), k = u * 3, j = min(2, Math.floor(k)), v = lev[part[j]] * (1 - k + j) + lev[part[j + 1]] * (k - j), want = 0.08 + 1.5 * v * (0.35 + 0.65 * Math.abs(sin(i * 2.3 + T * (3 + i % 5)))); hs[i] += (want - hs[i]) * min(1, dt * 14); const a = PI * (0.62 + 0.76 * (1 - u)); o.position.set(sin(a) * 2.5, 0.02, cos(a) * 2.5); o.rotation.y = a; o.scale.set(1, hs[i], 1); o.updateMatrix(); bars.setMatrixAt(i, o.matrix); } bars.instanceMatrix.needsUpdate = true;
    for (const { q, cones, s } of speakers) { q.position.y = 1.9 + 0.1 * sin(T * 1.3 + s); cones[0].scale.setScalar(1 + 0.16 * lev[1]); cones[1].scale.setScalar(1 + 0.2 * kick); }
    const w = calm ? 0.3 : 1; g.position.y = 1.1 + 0.14 * w * sin(T * 0.9); g.rotation.z = 0.022 * w * sin(T * 0.7); g.rotation.x = 0.018 * w * sin(T * 0.53);
  } };
}
