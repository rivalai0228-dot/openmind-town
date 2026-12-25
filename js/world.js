/* 3D 小鎮：島、房子、霓虹燈、樹、雲、狗狗、角色。 */
import * as THREE from '../lib/three.module.min.js';
import { save, reducedMotion, unseenUpdate } from './store.js?v=20261225e';
import { CHEER_WALL, XMAS } from './config.js?v=20261225e';
import { apiOn, remote } from './api.js?v=20261225e';

export { THREE };

/* ---------- 渲染器、場景、燈光 ---------- */
export const canvas = document.getElementById('scene');
// WebGL 不能用時這裡會丟出錯誤，main.js 會接住並顯示提示
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;

export const scene = new THREE.Scene();
/* 天空：上淡藍、地平線奶白的漸層 */
const skyTex = (() => {
  const c = document.createElement('canvas'); c.width = 4; c.height = 256;
  const x = c.getContext('2d'); const g = x.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#BFD8E6'); g.addColorStop(0.55, '#DCEBEF'); g.addColorStop(1, '#F3EEE3');
  x.fillStyle = g; x.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
scene.background = skyTex;
scene.fog = new THREE.Fog('#DCE9EA', 45, 90);
export const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 200);

/* 光：天光＋主光（有影子）＋反方向的淡藍補光，讓房子的三個面亮度不同、更有立體感 */
scene.add(new THREE.HemisphereLight('#FFF6E8', '#9FB08E', 0.9));
const sun = new THREE.DirectionalLight('#FFF1DC', 3.0);
sun.position.set(-14, 24, 12);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.radius = 4;
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
Object.assign(sun.shadow.camera, { left: -38, right: 38, top: 38, bottom: -38, near: 1, far: 90 });
scene.add(sun);
const fill = new THREE.DirectionalLight('#CFE3F5', 0.55);
fill.position.set(16, 10, -10);
scene.add(fill);
const rim = new THREE.DirectionalLight('#FFE9C9', 0.35);
rim.position.set(4, 8, -20);
scene.add(rim);

/* ---------- 小工具 ---------- */
const INK = '#3F322A';
const matCache = new Map();
/** 同色共用材質，省記憶體 */
const M = c => {
  if (!matCache.has(c)) matCache.set(c, new THREE.MeshStandardMaterial({ color: c, roughness: 0.78, metalness: 0.02, flatShading: true }));
  return matCache.get(c);
};
function mesh(geo, color, x = 0, y = 0, z = 0, parent = scene) {
  const m = new THREE.Mesh(geo, typeof color === 'string' ? M(color) : color);
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  parent.add(m);
  return m;
}
const rand = (a, b) => a + Math.random() * (b - a);

/* ---------- 島與水面 ---------- */
export const R = 32;
export const ground = mesh(new THREE.CylinderGeometry(R, R - 1.5, 2, 64), [M('#C9A27E'), M('#CBDCC0'), M('#A98564')], 0, -1, 0);
/* 水面：有輕微起伏的波浪，會慢慢動 */
const waterGeo = new THREE.PlaneGeometry(140, 140, 56, 56);
const waterBase = waterGeo.attributes.position.array.slice();
const water = new THREE.Mesh(waterGeo, new THREE.MeshStandardMaterial({ color: '#A8CFD8', roughness: 0.3, metalness: 0.1, flatShading: true }));
water.rotation.x = -Math.PI / 2; water.position.y = -1.6; water.receiveShadow = true; scene.add(water);
/* 岸邊的淺色波紋 */
const shore = new THREE.Mesh(new THREE.RingGeometry(R + 0.3, R + 2.2, 72), new THREE.MeshBasicMaterial({ color: '#EAF4F5', transparent: true, opacity: 0.45 }));
shore.rotation.x = -Math.PI / 2; shore.position.y = -1.55; scene.add(shore);
/* 島的底部：讓島看起來浮在水上 */
const under = mesh(new THREE.CylinderGeometry(R - 1.5, R - 4, 2.2, 64), '#8E6E52', 0, -3.1, 0);
under.castShadow = false;

/* ---------- 小路 ---------- */
function pathSeg(x1, z1, x2, z2, w = 2.2) {
  const dx = x2 - x1, dz = z2 - z1, len = Math.hypot(dx, dz);
  const p = mesh(new THREE.BoxGeometry(w, 0.08, len + w * 0.5), '#E6D3B6', (x1 + x2) / 2, 0.02, (z1 + z2) / 2);
  p.rotation.y = Math.atan2(dx, dz);
  p.castShadow = false;
}

/* ---------- 名牌（文字畫在 canvas 上，再貼成 Sprite） ---------- */
function label(text, opt = {}) {
  const s = 2, c = document.createElement('canvas'), ctx = c.getContext('2d');
  const font = `700 ${44 * s}px "LXGW WenKai TC", serif`;
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(text).width) + 56 * s, h = 84 * s;
  c.width = w; c.height = h;
  ctx.font = font;
  ctx.fillStyle = opt.bg || '#FFFFFF'; ctx.strokeStyle = INK; ctx.lineWidth = 5 * s;
  if (opt.dash) ctx.setLineDash([14 * s, 10 * s]);
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(4 * s, 4 * s, w - 8 * s, h - 8 * s, h / 2 - 4 * s);
  else ctx.rect(4 * s, 4 * s, w - 8 * s, h - 8 * s);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = INK; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h / 2 + 3 * s);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
  const H = opt.h || 1.1;
  sp.scale.set(H * w / h, H, 1);
  sp.userData.base = sp.scale.clone();
  sp.renderOrder = 10;
  return sp;
}

/* ---------- 房子 ---------- */
function house(g, { w, d, h, body, roof, roofH = 2.4 }) {
  mesh(new THREE.BoxGeometry(w, h, d), body, 0, h / 2, 0, g);
  const rf = mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.78, roofH, 4), roof, 0, h + roofH / 2, 0, g);
  rf.rotation.y = Math.PI / 4;
  rf.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d));
  mesh(new THREE.BoxGeometry(1.1, 1.8, 0.15), '#8A5A3E', 0, 0.9, d / 2 + 0.05, g);
  mesh(new THREE.BoxGeometry(0.9, 0.8, 0.12), '#DDE7E3', -w / 2 + 1, h * 0.6, d / 2 + 0.05, g);
  mesh(new THREE.BoxGeometry(0.9, 0.8, 0.12), '#DDE7E3', w / 2 - 1, h * 0.6, d / 2 + 0.05, g);
}

/** 所有建築：{ id, name, group, door, label, labelY, neon, solid:[半寬, 半深] } */
export const buildings = [];
/** 可以點的東西（建築點擊框、名牌、霓虹燈、狗狗） */
export const hitMeshes = [];

function building(id, name, x, z, build, size = [4.5, 4.5, 6], opt = {}) {
  const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
  build(g);
  const hit = new THREE.Mesh(new THREE.BoxGeometry(size[0] + 0.6, size[2], size[1] + 0.6), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.y = size[2] / 2; g.add(hit);
  const lb = label(name, opt.label);
  g.add(lb);
  const b = {
    id, name, group: g, label: lb,
    labelY: opt.labelY ?? 8.1,
    labelOpt: opt.label || {},
    door: new THREE.Vector3(x, 0, z + size[1] / 2 + 1.6),
    size,
    solid: opt.solid === false ? null : [2.8, 2.6],
  };
  lb.position.set(0, b.labelY, 0);
  hit.userData.b = b; lb.userData.b = b;
  hitMeshes.push(hit, lb);
  buildings.push(b);
  pathSeg(x, z + size[1] / 2, x, z + size[1] / 2 + 2);
  return b;
}

/* 祝福郵局 */
building('post', '祝福郵局', -9, -6, g => {
  house(g, { w: 4.6, d: 4, h: 3, body: '#FFF8EE', roof: '#D98E6B' });
  mesh(new THREE.CylinderGeometry(0.35, 0.35, 1.2, 12), '#B4704E', 3, 0.6, 2.2, g);
  mesh(new THREE.SphereGeometry(0.36, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), '#B4704E', 3, 1.2, 2.2, g);
  mesh(new THREE.BoxGeometry(1.4, 0.9, 0.12), '#FFFFFF', 0, 3.6, 2.05, g).rotation.x = -0.15;
}, [4.6, 4, 6.4]);

/* 烘豆小屋（煙囪會冒煙） */
const steam = [];
building('roast', '烘豆小屋', 9, -6, g => {
  house(g, { w: 4.6, d: 4, h: 3, body: '#FFF8EE', roof: '#8A6A55' });
  mesh(new THREE.BoxGeometry(0.7, 1.6, 0.7), '#B4704E', 1.2, 4.4, -0.6, g);
  for (let i = 0; i < 6; i++) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), new THREE.MeshStandardMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.8 }));
    g.add(s);
    steam.push({ s, o: i / 6, base: new THREE.Vector3(1.2, 5.2, -0.6) });
  }
  mesh(new THREE.CylinderGeometry(0.55, 0.42, 0.8, 16), '#FFFFFF', -3.1, 0.4, 2.3, g);
  mesh(new THREE.TorusGeometry(0.22, 0.07, 6, 12), '#FFFFFF', -2.5, 0.45, 2.3, g);
  mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.05, 16), '#6B4A35', -3.1, 0.79, 2.3, g);
}, [4.6, 4, 6.4]);

/* 市集廣場（三頂帳篷，人可以走進去） */
const flags = [];
building('market', '市集廣場', 0, 3, g => {
  mesh(new THREE.CylinderGeometry(4.6, 4.6, 0.1, 40), '#EADBC3', 0, 0.05, 0, g).castShadow = false;
  [[-2.6, 0, '#B4704E'], [0, -1.6, '#FFFFFF'], [2.6, 0, '#6E8063']].forEach(([tx, tz, c], i) => {
    const t = new THREE.Group(); t.position.set(tx, 0, tz); g.add(t);
    for (const [px, pz] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.2, 6), INK, px, 1.1, pz, t);
    mesh(new THREE.ConeGeometry(1.45, 1, 4), c, 0, 2.6, 0, t).rotation.y = Math.PI / 4;
    mesh(new THREE.BoxGeometry(1.6, 0.7, 0.8), '#E9C9B3', 0, 0.35, 0.3, t);
    for (let j = -1; j <= 1; j++) mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.3, 10), '#FFFFFF', j * 0.45, 0.85, 0.3, t);
    const flagMat = new THREE.MeshStandardMaterial({ color: c === '#FFFFFF' ? '#D98E6B' : '#F2D27A', side: THREE.DoubleSide });
    const f = mesh(new THREE.PlaneGeometry(0.5, 0.32), flagMat, 0.25, 3.35, 0, t);
    f.userData.p = i * 2.1;
    mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.6, 4), INK, 0, 3.3, 0, t);
    flags.push(f);
  });
}, [8, 5, 3.6], { labelY: 5, solid: false });

/* 慢讀文章館（書本漂浮在屋頂） */
const bookTops = [];
building('library', '慢讀文章館', -9, 11, g => {
  mesh(new THREE.BoxGeometry(5.4, 0.4, 4.4), '#FFF8EE', 0, 0.2, 0, g);
  mesh(new THREE.BoxGeometry(4.6, 3, 3.4), '#DDE7E3', 0, 1.9, -0.3, g);
  for (const x of [-1.9, -0.65, 0.65, 1.9]) mesh(new THREE.CylinderGeometry(0.18, 0.2, 3, 10), '#FFF8EE', x, 1.9, 1.7, g);
  mesh(new THREE.BoxGeometry(5.2, 0.4, 4.2), '#FFF8EE', 0, 3.6, 0, g);
  const ped = mesh(new THREE.ConeGeometry(3.4, 1.3, 4), '#DDE7E3', 0, 4.45, 0, g);
  ped.rotation.y = Math.PI / 4; ped.scale.set(1, 1, 0.8);
  mesh(new THREE.BoxGeometry(1, 1.7, 0.15), '#6E8063', 0, 1.25, 1.42, g);
  const bk = new THREE.Group(); bk.position.set(0, 5.4, 0); bk.userData.y = 5.4; g.add(bk); bookTops.push(bk);
  mesh(new THREE.BoxGeometry(1.1, 0.12, 0.8), '#B4704E', -0.56, 0, 0, bk).rotation.z = 0.25;
  mesh(new THREE.BoxGeometry(1.1, 0.12, 0.8), '#6E8063', 0.56, 0, 0, bk).rotation.z = -0.25;
}, [5.4, 4.4, 6.4]);

/* 慢熟生活所（施工中） */
building('office', '慢熟生活所', 9, 11, g => {
  const ghost = new THREE.MeshStandardMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.55, roughness: 1 });
  mesh(new THREE.BoxGeometry(4.6, 3, 4), ghost, 0, 1.5, 0, g);
  const rf = mesh(new THREE.ConeGeometry(3.4, 2.2, 4), new THREE.MeshStandardMaterial({ color: '#E9C9B3', transparent: true, opacity: 0.55 }), 0, 4.1, 0, g);
  rf.rotation.y = Math.PI / 4; rf.scale.set(1, 1, 4 / 4.6);
  const pole = '#B9AFA4';
  for (const x of [-2.6, 2.6]) for (const z of [-2.3, 2.3]) mesh(new THREE.BoxGeometry(0.12, 4.6, 0.12), pole, x, 2.3, z, g);
  for (const y of [1.4, 2.9]) for (const z of [2.3, -2.3]) mesh(new THREE.BoxGeometry(5.3, 0.1, 0.12), pole, 0, y, z, g);
  mesh(new THREE.BoxGeometry(5.6, 0.45, 0.08), '#F2D27A', 0, 1.9, 2.42, g).rotation.z = -0.12;
  const tl = label('施工中', { bg: '#F2D27A', h: 0.7 }); tl.position.set(0, 1.95, 2.6); g.add(tl);
  mesh(new THREE.ConeGeometry(0.3, 0.7, 10), '#E58A4E', -3, 0.35, 2.6, g);
  mesh(new THREE.ConeGeometry(0.3, 0.7, 10), '#E58A4E', 3, 0.35, 2.6, g);
}, [4.6, 4, 6.4], { label: { dash: true } });

/* 閱讀共鳴屋（圓形小屋） */
building('reading', '閱讀共鳴屋', -17, 3, g => {
  mesh(new THREE.CylinderGeometry(2.3, 2.4, 3, 10), '#FFF8EE', 0, 1.5, 0, g);
  mesh(new THREE.ConeGeometry(2.9, 2.4, 10), '#86A379', 0, 4.2, 0, g);
  mesh(new THREE.BoxGeometry(1.1, 1.8, 0.2), '#8A5A3E', 0, 0.9, 2.32, g);
  mesh(new THREE.BoxGeometry(0.8, 0.7, 0.12), '#DDE7E3', -1.4, 1.9, 1.85, g).rotation.y = -0.6;
  mesh(new THREE.BoxGeometry(0.8, 0.7, 0.12), '#DDE7E3', 1.4, 1.9, 1.85, g).rotation.y = 0.6;
  const bk = new THREE.Group(); bk.position.set(0, 5.9, 0); bk.userData.y = 5.9; g.add(bk); bookTops.push(bk);
  mesh(new THREE.BoxGeometry(0.9, 0.1, 0.7), '#F2D27A', -0.46, 0, 0, bk).rotation.z = 0.3;
  mesh(new THREE.BoxGeometry(0.9, 0.1, 0.7), '#E9A6A6', 0.46, 0, 0, bk).rotation.z = -0.3;
  ['#B4704E', '#6E8063', '#8A6A55'].forEach((c, i) => mesh(new THREE.BoxGeometry(0.3, 0.9 - i * 0.1, 0.6), c, 2.6 + i * 0.32, 0.45, 1.6, g));
}, [4.8, 4.6, 6.6]);

/* 打氣小站 */
building('cheer', '打氣小站', 17, 3, g => {
  mesh(new THREE.BoxGeometry(4.4, 3, 4), '#FFF8EE', 0, 1.5, 0, g);
  const rf = mesh(new THREE.ConeGeometry(3.3, 2.2, 4), '#E9A06B', 0, 4.1, 0, g); rf.rotation.y = Math.PI / 4; rf.scale.set(1, 1, 4 / 4.4);
  mesh(new THREE.BoxGeometry(1.1, 1.8, 0.15), '#8A5A3E', -1, 0.9, 2.05, g);
  mesh(new THREE.BoxGeometry(1.9, 1.4, 0.12), '#B98A5E', 0.95, 1.65, 2.06, g);
  ['#F2D27A', '#E9A6A6', '#BFD9DE', '#CFE3B8', '#F6C9A0', '#FFFFFF'].forEach((c, i) => {
    const n = mesh(new THREE.BoxGeometry(0.42, 0.42, 0.05), c, 0.35 + (i % 3) * 0.6, 1.95 - Math.floor(i / 3) * 0.6, 2.14, g); n.rotation.z = (Math.random() - 0.5) * 0.3;
  });
  for (let i = 0; i < 5; i++) { const pw = mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.03, 10), '#B4704E', -0.6 + i * 0.5, 0.03, 2.8 + (i % 2) * 0.35, g); pw.castShadow = false; }
}, [4.4, 4, 6.4]);

/* 狗狗安定站（狗屋） */
building('calm', '狗狗安定站', 0, -11, g => {
  mesh(new THREE.BoxGeometry(4.2, 2.8, 3.8), '#E8F1EA', 0, 1.4, 0, g);
  const r1 = mesh(new THREE.BoxGeometry(3.2, 0.25, 4.3), '#6E8063', -1.05, 3.35, 0, g); r1.rotation.z = 0.62;
  const r2 = mesh(new THREE.BoxGeometry(3.2, 0.25, 4.3), '#6E8063', 1.05, 3.35, 0, g); r2.rotation.z = -0.62;
  mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.2, 16, 1, false, 0, Math.PI), '#3F322A', 0, 0.75, 1.92, g).rotation.x = Math.PI / 2;
  mesh(new THREE.BoxGeometry(1.5, 0.75, 0.2), '#3F322A', 0, 0.38, 1.92, g);
  const bone = new THREE.Group(); bone.position.set(0, 2.2, 2.0); g.add(bone);
  mesh(new THREE.BoxGeometry(1.1, 0.24, 0.1), '#FFFFFF', 0, 0, 0, bone);
  [[-0.55, 0.12], [-0.55, -0.12], [0.55, 0.12], [0.55, -0.12]].forEach(([x, y]) => mesh(new THREE.SphereGeometry(0.16, 8, 6), '#FFFFFF', x, y, 0, bone));
  mesh(new THREE.CylinderGeometry(0.45, 0.4, 0.18, 14), '#B4704E', 2.7, 0.09, 1.6, g);
}, [4.2, 3.8, 5.6]);

/* 學員分享屋（相片小屋：門口有一張大拍立得） */
building('share', '學員分享屋', 15.5, -9, g => {
  house(g, { w: 4.4, d: 4, h: 3, body: '#FFF8EE', roof: '#C98E9E' });
  const pf = new THREE.Group(); pf.position.set(1.35, 1.95, 2.12); pf.rotation.z = -0.08; g.add(pf);
  mesh(new THREE.BoxGeometry(1.25, 1.45, 0.08), '#FFFFFF', 0, 0, 0, pf);
  mesh(new THREE.BoxGeometry(1.05, 0.95, 0.05), '#BFD9DE', 0, 0.14, 0.05, pf);
  mesh(new THREE.BoxGeometry(1.05, 0.35, 0.05), '#CBDCC0', 0, -0.17, 0.06, pf);
  mesh(new THREE.SphereGeometry(0.13, 10, 8), '#F2D27A', 0.28, 0.4, 0.08, pf);
  const cam = new THREE.Group(); cam.position.set(-2.9, 0, 2.2); g.add(cam);
  mesh(new THREE.CylinderGeometry(0.06, 0.06, 1, 6), INK, 0, 0.5, 0, cam);
  mesh(new THREE.BoxGeometry(0.8, 0.5, 0.42), '#3F322A', 0, 1.2, 0, cam);
  mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.18, 14), '#DDE7E3', 0, 1.2, 0.28, cam).rotation.x = Math.PI / 2;
  mesh(new THREE.BoxGeometry(0.18, 0.1, 0.12), '#C98E9E', 0.25, 1.5, 0, cam);
}, [4.4, 4, 6.4]);

/* 慢熟成長樹：訪客每逛一棟房子，樹就長大一點；集滿章會開花結咖啡果 */
const grow = { crown: [], trunk: null, blossoms: [], cherries: [], cur: 0 };
building('grow', '慢熟成長樹', -12, 22, g => {
  const hill = mesh(new THREE.SphereGeometry(2.6, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), '#B9CFA6', 0, 0, 0, g);
  hill.scale.set(1, 0.32, 1); hill.receiveShadow = true;
  const t = new THREE.Group(); t.position.y = 0.75; g.add(t); grow.tree = t;
  grow.trunk = mesh(new THREE.CylinderGeometry(0.22, 0.34, 2, 7), '#8A6A55', 0, 1, 0, t);
  [[0, 2.6, 0, 1.25], [-0.9, 2.2, 0.3, 0.9], [0.9, 2.3, -0.2, 0.95], [0.2, 3.3, 0.2, 0.9], [-0.5, 3.0, -0.6, 0.8], [0.6, 3.0, 0.7, 0.75]]
    .forEach(([x, y, z, r], i) => { const c = mesh(new THREE.IcosahedronGeometry(r, 0), i % 2 ? '#86A379' : '#9DB58C', x, y, z, t); grow.crown.push(c); });
  for (let i = 0; i < 14; i++) {
    const a = i * 2.3, y = 2.2 + (i % 5) * 0.3, r = 1.05 + (i % 3) * 0.12;
    grow.blossoms.push(mesh(new THREE.SphereGeometry(0.11, 6, 4), i % 3 ? '#F4B6C2' : '#FFFFFF', Math.cos(a) * r, y, Math.sin(a) * r, t));
  }
  for (let i = 0; i < 9; i++) {
    const a = i * 2.9 + 1, y = 2.0 + (i % 4) * 0.35, r = 1.15;
    grow.cherries.push(mesh(new THREE.SphereGeometry(0.12, 8, 6), '#C8323C', Math.cos(a) * r, y, Math.sin(a) * r, t));
  }
  const sign = new THREE.Group(); sign.position.set(2.4, 0, 1.8); sign.rotation.y = -0.4; g.add(sign);
  mesh(new THREE.BoxGeometry(0.1, 1.1, 0.1), '#8A6A55', 0, 0.55, 0, sign);
  mesh(new THREE.BoxGeometry(0.9, 0.5, 0.08), '#F3E3C8', 0, 1.1, 0, sign);
  for (let i = 0; i < 4; i++) mesh(new THREE.BoxGeometry(0.5 - i * 0.08, 0.05, 0.02), '#86A379', 0, 0.95 + i * 0.1, 0.06, sign);
}, [5.2, 5.2, 6.4], { solid: false, labelY: 7.2 });

/* 待開發空地：還沒蓋，不是不會，是「還沒」 */
export const plots = [];
function plot(x, z, ry = 0) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
  const soil = mesh(new THREE.BoxGeometry(6, 0.08, 4.6), '#D2B48C', 0, 0.04, 0, g); soil.castShadow = false; soil.receiveShadow = true;
  for (let i = -2; i <= 2; i++) { const f = mesh(new THREE.BoxGeometry(5.4, 0.1, 0.16), '#BF9F78', 0, 0.09, i * 0.85, g); f.castShadow = false; }
  for (const [sx, sz] of [[-3, -2.3], [3, -2.3], [-3, 2.3], [3, 2.3]]) mesh(new THREE.BoxGeometry(0.12, 0.9, 0.12), '#B98A5E', sx, 0.45, sz, g);
  const rope = (x1, z1, x2, z2) => { const r = mesh(new THREE.BoxGeometry(Math.hypot(x2 - x1, z2 - z1), 0.04, 0.04), '#E58A4E', (x1 + x2) / 2, 0.78, (z1 + z2) / 2, g); r.rotation.y = -Math.atan2(z2 - z1, x2 - x1); r.castShadow = false; };
  rope(-3, -2.3, 3, -2.3); rope(-3, 2.3, 3, 2.3); rope(-3, -2.3, -3, 2.3); rope(3, -2.3, 3, 2.3);
  for (let i = 0; i < 6; i++) {
    const sp = new THREE.Group(); sp.position.set(-2 + (i % 3) * 2, 0.1, -0.85 + Math.floor(i / 3) * 1.7); g.add(sp);
    mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.35, 4), '#6E8063', 0, 0.17, 0, sp);
    const l1 = mesh(new THREE.SphereGeometry(0.13, 6, 4), '#9BC47A', -0.1, 0.36, 0, sp); l1.scale.set(1, 0.45, 0.7);
    const l2 = mesh(new THREE.SphereGeometry(0.13, 6, 4), '#9BC47A', 0.1, 0.38, 0, sp); l2.scale.set(1, 0.45, 0.7);
  }
  const post = new THREE.Group(); post.position.set(-2.3, 0, 2.6); g.add(post);
  mesh(new THREE.BoxGeometry(0.12, 1.4, 0.12), '#8A6A55', 0, 0.7, 0, post);
  mesh(new THREE.BoxGeometry(1.2, 0.6, 0.08), '#F3E3C8', 0, 1.3, 0, post);
  const lb = label('待開發空地', { dash: true, bg: '#FFF4E0', h: 0.9 }); lb.position.set(0, 3.1, 0); g.add(lb);
  const sub = label('還沒蓋，不是不會', { bg: '#FFFFFF', h: 0.62 }); sub.position.set(0, 2.25, 0); g.add(sub);
  const hit = new THREE.Mesh(new THREE.BoxGeometry(6.4, 2, 5), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.y = 1; g.add(hit);
  const p = { group: g, label: lb, sub };
  hit.userData.plot = p; lb.userData.plot = p; sub.userData.plot = p;
  hitMeshes.push(hit, lb, sub); plots.push(p);
}
plot(12, 22); plot(0, -21); plot(-25.5, -4, Math.PI / 2); plot(25.5, -2, -Math.PI / 2);

/* 主要道路 */
pathSeg(0, 27.5, 0, 20); pathSeg(-12, 27.5, 0, 27.5);
pathSeg(9, -1.4, 15.5, -1.4); pathSeg(15.5, -5, 15.5, -1.4);
pathSeg(0, -9.1, 0, -1.4);
pathSeg(0, 20, 0, 6); pathSeg(-9, 15.6, 9, 15.6);
pathSeg(-5, 8.6, 5, 8.6); pathSeg(-5, 8.6, -5, -1.4); pathSeg(5, 8.6, 5, -1.4);
pathSeg(-9, -1.4, 9, -1.4);
pathSeg(-17, 8.6, -5, 8.6); pathSeg(-17, 6.6, -17, 8.6);
pathSeg(5, 8.6, 17, 8.6); pathSeg(17, 6.6, 17, 8.6);

/* ---------- 霓虹燈：每棟房子的造訪次數 ---------- */
const NEON_COLORS = { post: '#FF5C8A', roast: '#FFB23F', market: '#3FE0D0', library: '#7CC6FF', office: '#C59BFF', reading: '#9BF06B', cheer: '#FF9F6B', calm: '#5DD39E', share: '#FFE066', grow: '#9BF06B' };
function neonCanvas(text, color) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 160;
  const x = c.getContext('2d');
  x.fillStyle = 'rgba(30,22,18,.88)';
  x.beginPath();
  if (x.roundRect) x.roundRect(10, 10, 492, 140, 36); else x.rect(10, 10, 492, 140);
  x.fill();
  x.lineWidth = 7; x.strokeStyle = color; x.shadowColor = color; x.shadowBlur = 26; x.stroke();
  x.font = '700 64px "Noto Sans TC", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillStyle = '#FFFFFF';
  x.shadowBlur = 30; x.fillText(text, 256, 84);
  x.shadowBlur = 12; x.fillText(text, 256, 84);
  return c;
}
const wallNow = () => (apiOn() && remote.wall) ? remote.wall : CHEER_WALL;
export const cheerNewCount = () => wallNow().filter(m => (Date.now() - new Date(m.date + 'T00:00:00+08:00').getTime()) < 7 * 864e5).length;
const neonText = b => {
  if (b.id === 'cheer') { const k = cheerNewCount(); return k ? `新上牆 ${k} 則` : '打氣中'; }
  if (apiOn() && remote.loaded) { const n = remote.visits[b.id] || 0; return n ? `造訪 ${n} 次` : '等你來逛'; }
  const n = save.visits[b.id] || 0; return n ? `來過 ${n} 次` : '還沒來過';
};
function neonTexture(b) {
  const tex = new THREE.CanvasTexture(neonCanvas(neonText(b), NEON_COLORS[b.id] || '#FFFFFF'));
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
for (const b of buildings) {
  const y = b.id === 'market' ? 3.9 : b.id === 'grow' ? 0.75 : 3.35;
  const z = b.id === 'market' ? 2.2 : b.id === 'reading' ? 2.7 : b.id === 'grow' ? 3.3 : 2.4;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: neonTexture(b), depthTest: false, transparent: true }));
  sp.scale.set(3.2, 1, 1); sp.userData.base = sp.scale.clone();
  sp.position.set(0, y, z); sp.renderOrder = 9; sp.userData.b = b;
  b.group.add(sp); hitMeshes.push(sp); b.neon = sp;
}
/** 造訪次數變了就重畫霓虹燈 */
export function neonUpdate(b) {
  if (!b?.neon) return;
  const m = b.neon.material;
  m.map.dispose(); m.map = neonTexture(b); m.needsUpdate = true;
}

/** 字型載入後重畫名牌（第一次畫的時候霞鶩文楷可能還沒下載完） */
export function refreshLabels() {
  for (const b of buildings) {
    const old = b.label, nl = label(b.name, b.labelOpt);
    nl.position.copy(old.position); nl.userData.b = b;
    b.group.remove(old); old.material.map.dispose(); old.material.dispose();
    b.group.add(nl); b.label = nl;
    hitMeshes.splice(hitMeshes.indexOf(old), 1, nl);
  }
  for (const p of plots) for (const [key, text, opt] of [['label', '待開發空地', { dash: true, bg: '#FFF4E0', h: 0.9 }], ['sub', '還沒蓋，不是不會', { bg: '#FFFFFF', h: 0.62 }]]) {
    const old = p[key], nl = label(text, opt);
    nl.position.copy(old.position); nl.userData.plot = p;
    p.group.remove(old); old.material.map.dispose(); old.material.dispose();
    p.group.add(nl); p[key] = nl;
    hitMeshes.splice(hitMeshes.indexOf(old), 1, nl);
  }
  buildings.forEach(b => { if (b.badge) { b.group.remove(b.badge); hitMeshes.splice(hitMeshes.indexOf(b.badge), 1); b.badge = null; } badgeUpdate(b); });
}

/* ---------- 碰撞：房子實體 + 島的邊緣 ---------- */
export function blocked(p) {
  for (const b of buildings) {
    if (!b.solid) continue;
    const g = b.group.position;
    if (Math.abs(p.x - g.x) < b.solid[0] && Math.abs(p.z - g.z) < b.solid[1]) return true;
  }
  return Math.hypot(p.x, p.z) > R - 1.2;
}

/* ---------- 樹、花、雲 ---------- */
/* ---------- 聖誕節佈置（config.js 的 XMAS 改成 false 就收起來） ---------- */
const twinkles = [], deers = [], snow = { pts: null };
if (XMAS) {
  const RED = '#C8323C', GREEN = '#2F6B45', GOLD = '#F2C14E';
  const glow = (c, k = 0.6) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: k, roughness: 0.4 });

  /* 拐杖糖 */
  const caneSeg = new THREE.CylinderGeometry(0.075, 0.075, 0.2, 8);
  const caneHook = new THREE.TorusGeometry(0.17, 0.075, 8, 14, Math.PI);
  function cane(parent, x, z, ry = 0) {
    const c = new THREE.Group(); c.position.set(x, 0, z); c.rotation.y = ry; c.scale.setScalar(1.25); parent.add(c);
    for (let i = 0; i < 5; i++) mesh(caneSeg, i % 2 ? '#FFFFFF' : RED, 0, 0.1 + i * 0.2, 0, c);
    mesh(caneHook, RED, -0.17, 1.0, 0, c);
    mesh(new THREE.SphereGeometry(0.075, 8, 6), '#FFFFFF', -0.34, 1.0, 0, c);
    return c;
  }
  /* 聖誕花圈 */
  const wreathGeo = new THREE.TorusGeometry(0.42, 0.14, 8, 20);
  const berryGeo = new THREE.SphereGeometry(0.06, 6, 4);
  function wreath(parent, x, y, z) {
    const w = new THREE.Group(); w.position.set(x, y, z); parent.add(w);
    mesh(wreathGeo, GREEN, 0, 0, 0, w);
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + 0.3; mesh(berryGeo, i % 2 ? RED : GOLD, Math.cos(a) * 0.42, Math.sin(a) * 0.42, 0.13, w); }
    mesh(new THREE.BoxGeometry(0.22, 0.16, 0.06), RED, -0.13, -0.42, 0.14, w).rotation.z = 0.4;
    mesh(new THREE.BoxGeometry(0.22, 0.16, 0.06), RED, 0.13, -0.42, 0.14, w).rotation.z = -0.4;
    mesh(new THREE.SphereGeometry(0.07, 8, 6), RED, 0, -0.42, 0.16, w);
  }
  /* 聖誕樹（大小都用這個） */
  function xtree(x, z, s = 1, gifts = true) {
    const t = new THREE.Group(); t.position.set(x, 0, z); t.scale.setScalar(s); scene.add(t);
    mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.7, 8), '#8A5A3E', 0, 0.35, 0, t);
    [[1.5, 1.5, 1.3], [1.2, 1.3, 2.2], [0.85, 1.1, 3.0]].forEach(([r, h, y]) => mesh(new THREE.ConeGeometry(r, h, 9), GREEN, 0, y, 0, t));
    const star = mesh(new THREE.OctahedronGeometry(0.28, 0), glow(GOLD, 0.9), 0, 3.75, 0, t);
    star.scale.set(1, 1.2, 0.5); twinkles.push({ m: star, p: 0, base: 0.9 });
    const cols = [RED, GOLD, '#FFFFFF', '#7CC6FF', '#F4A6C0'];
    for (let i = 0; i < 16; i++) {
      const y = 0.9 + (i / 16) * 2.4, r = 1.35 - (y - 0.7) * 0.42, a = i * 2.4;
      const o = mesh(new THREE.SphereGeometry(0.1, 8, 6), glow(cols[i % cols.length], 0.35), Math.cos(a) * r, y, Math.sin(a) * r, t);
      twinkles.push({ m: o, p: i * 0.9, base: 0.35 });
    }
    if (gifts) [[0.9, 0.7, RED, '#FFFFFF'], [-0.8, 0.9, '#6E8063', RED], [0.2, 1.2, '#F2D27A', RED]].forEach(([gx, gz, c, rib]) => {
      mesh(new THREE.BoxGeometry(0.5, 0.42, 0.5), c, gx, 0.21, gz, t);
      mesh(new THREE.BoxGeometry(0.52, 0.44, 0.1), rib, gx, 0.21, gz, t);
      mesh(new THREE.BoxGeometry(0.1, 0.44, 0.52), rib, gx, 0.21, gz, t);
    });
    return t;
  }
  /* 馴鹿 */
  function deer(x, z, ry, lead = false) {
    const d = new THREE.Group(); d.position.set(x, 0, z); d.rotation.y = ry; scene.add(d);
    const fur = '#9A6B4A', light = '#E8D5BC', horn = '#D9BE8E';
    mesh(new THREE.BoxGeometry(1.15, 0.55, 0.5), fur, 0, 0.95, 0, d);
    mesh(new THREE.BoxGeometry(0.7, 0.2, 0.42), light, 0, 0.7, 0, d);
    for (const [lx, lz] of [[-0.4, -0.17], [-0.4, 0.17], [0.4, -0.17], [0.4, 0.17]]) mesh(new THREE.BoxGeometry(0.13, 0.7, 0.13), fur, lx, 0.35, lz, d);
    mesh(new THREE.BoxGeometry(0.14, 0.14, 0.14), '#FFFFFF', -0.62, 1.12, 0, d);
    const head = new THREE.Group(); head.position.set(0.55, 1.2, 0); d.add(head);
    mesh(new THREE.BoxGeometry(0.28, 0.5, 0.3), fur, 0.05, 0.15, 0, head).rotation.z = -0.35;
    mesh(new THREE.BoxGeometry(0.42, 0.34, 0.34), fur, 0.22, 0.48, 0, head);
    mesh(new THREE.BoxGeometry(0.22, 0.2, 0.26), light, 0.45, 0.42, 0, head);
    mesh(new THREE.SphereGeometry(lead ? 0.1 : 0.07, 10, 8), lead ? glow(RED, 1.1) : '#3F322A', 0.58, 0.45, 0, head);
    for (const s of [-1, 1]) {
      mesh(new THREE.BoxGeometry(0.06, 0.06, 0.06), INK, 0.35, 0.55, 0.14 * s, head);
      mesh(new THREE.BoxGeometry(0.08, 0.16, 0.18), fur, 0.1, 0.62, 0.2 * s, head).rotation.x = 0.6 * s;
      const a = new THREE.Group(); a.position.set(0.15, 0.65, 0.1 * s); a.rotation.x = -0.35 * s; head.add(a);
      mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.55, 5), horn, 0, 0.27, 0, a);
      mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.28, 5), horn, 0.09, 0.4, 0, a).rotation.z = -0.8;
      mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.22, 5), horn, -0.08, 0.5, 0, a).rotation.z = 0.8;
    }
    mesh(new THREE.TorusGeometry(0.22, 0.04, 6, 14), RED, 0.05, 0.05, 0, head).rotation.y = Math.PI / 2;
    deers.push({ d, head, p: Math.random() * 6 });
    return d;
  }

  /* 小鎮入口：大聖誕樹＋馴鹿雪橇 */
  xtree(-3.3, 12.4, 1.15);
  deer(3.2, 11.6, Math.PI * 0.85, true);
  deer(4.6, 12.6, Math.PI * 0.85);
  const sl = new THREE.Group(); sl.position.set(6.3, 0, 13.9); sl.rotation.y = Math.PI * 0.85; scene.add(sl);
  mesh(new THREE.BoxGeometry(1.4, 0.5, 0.9), RED, 0, 0.55, 0, sl);
  mesh(new THREE.BoxGeometry(0.25, 0.8, 0.9), RED, -0.6, 0.85, 0, sl);
  for (const s of [-1, 1]) mesh(new THREE.BoxGeometry(1.8, 0.06, 0.07), GOLD, 0.05, 0.18, 0.4 * s, sl);
  mesh(new THREE.BoxGeometry(0.5, 0.4, 0.45), '#6E8063', 0.15, 0.98, 0.05, sl);
  mesh(new THREE.BoxGeometry(0.52, 0.42, 0.08), GOLD, 0.15, 0.98, 0.05, sl);

  /* 每棟房子門口：花圈＋兩根拐杖糖；沒有門牆的地方放小聖誕樹 */
  const WREATH = { post: [0, 2.35], roast: [0, 2.35], library: [0, 2.95, 1.95], reading: [0, 2.35], cheer: [-1, 2.35], share: [0, 2.35], calm: [0, 2.85] };
  for (const b of buildings) {
    const g = b.group, front = b.size[1] / 2;
    const wr = WREATH[b.id];
    if (wr) wreath(g, wr[0], wr[1], wr[2] ?? front + 0.14);
    else xtree(g.position.x + 3.4, g.position.z + front + 1.6, 0.45, false);
    const dx = wr ? wr[0] : 0;
    cane(g, dx - 1.2, front + 1.0, 0.3);
    cane(g, dx + 1.2, front + 1.0, Math.PI - 0.3);
  }

  /* 飄雪 */
  const N = 1000, pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { pos[i * 3] = rand(-36, 36); pos[i * 3 + 1] = rand(0, 22); pos[i * 3 + 2] = rand(-36, 36); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const sc = document.createElement('canvas'); sc.width = sc.height = 32;
  const sx = sc.getContext('2d'); const gr = sx.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  sx.fillStyle = gr; sx.fillRect(0, 0, 32, 32);
  snow.pts = new THREE.Points(sg, new THREE.PointsMaterial({ size: 0.32, map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false, opacity: 0.9 }));
  scene.add(snow.pts);

  /* 地上薄薄的積雪 */
  for (let i = 0; i < 26; i++) {
    const a = Math.random() * Math.PI * 2, r = rand(7, 29);
    const p = mesh(new THREE.CircleGeometry(rand(0.6, 1.4), 12), '#FFFFFF', Math.cos(a) * r, 0.03, Math.sin(a) * r);
    p.rotation.x = -Math.PI / 2; p.castShadow = false;
  }
}

const trees = [];
function tree(x, z, s = 1) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s); scene.add(g);
  mesh(new THREE.CylinderGeometry(0.18, 0.25, 1.4, 6), '#8A6A55', 0, 0.7, 0, g);
  mesh(new THREE.IcosahedronGeometry(1.1, 0), Math.random() > 0.5 ? '#9DB58C' : '#86A379', 0, 1.9, 0, g);
  mesh(new THREE.IcosahedronGeometry(0.75, 0), '#B3C9A0', 0.2, 2.7, 0.1, g);
  g.userData.p = Math.random() * 6; trees.push(g);
}
[[-17, -12], [-21, 12], [-14, 17], [19.5, -12.5], [21, 9], [14, 17], [-4, -14], [5, -15], [-12, -16], [11.5, -16.5], [-5, 18], [5, 18], [-20, -3], [21.5, -9],
 [-27, 10], [27, 12], [-22, -19], [22, -19], [-8, -27], [8, -27.5], [-28, -12], [28, -11], [-24, 19], [24, 19], [-4.5, 29], [4.5, 29], [-17, 26], [17, 26]]
  .forEach(([x, z]) => tree(x, z, rand(0.8, 1.3)));

const flowerCols = ['#F2D27A', '#E9A6A6', '#FFFFFF', '#D98E6B'];
const flowerGeo = new THREE.SphereGeometry(0.13, 6, 4);
for (let i = 0; i < 110; i++) {
  const a = Math.random() * Math.PI * 2, r = rand(6, 29);
  const x = Math.cos(a) * r, z = Math.sin(a) * r;
  if (Math.abs(x) < 1.8 && z > 4) continue; // 不要長在主路上
  mesh(flowerGeo, flowerCols[i % 4], x, 0.15, z).castShadow = false;
}

const clouds = [];
const cloudMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 1, flatShading: true });
for (let i = 0; i < 6; i++) {
  const g = new THREE.Group(); scene.add(g);
  for (let j = 0; j < 4; j++) mesh(new THREE.IcosahedronGeometry(rand(1, 1.8), 1), cloudMat, j * 1.3, Math.random() * 0.5, Math.random() * 0.6, g).castShadow = false;
  g.position.set(rand(-50, 50), rand(6, 12), rand(-48, -36));
  g.userData.v = rand(0.4, 0.9); clouds.push(g);
}

/* ---------- 散步的狗狗（原創低多邊形造型） ---------- */
const DOG_TYPES = [
  { name: '豆豆', body: '#D9894E', belly: '#FFF3E2', len: 1.1, leg: 0.38, ear: 'up', tail: 'curl', lines: ['摸我之前，先讓我聞聞你的手。', '我把頭轉開的時候，是想休息一下喔。', '汪！今天也慢慢來。'] },
  { name: '黑糖', body: '#2E2A28', belly: '#E9C9A0', len: 1.1, leg: 0.38, ear: 'up', tail: 'curl' },
  { name: '麻糬', body: '#F6F1E7', belly: '#FFFFFF', len: 1.1, leg: 0.38, ear: 'up', tail: 'curl' },
  { name: '阿福', body: '#E2B66B', belly: '#F2D9A8', len: 1.35, leg: 0.5, ear: 'flop', tail: 'long', s: 1.15 },
  { name: '餅乾', body: '#D9894E', belly: '#FFFFFF', len: 1.15, leg: 0.2, ear: 'up', tail: 'stub' },
  { name: '可可', body: '#7A4A2E', belly: '#9C6A4A', len: 1.55, leg: 0.2, ear: 'flop', tail: 'long', s: 0.9 },
  { name: '布丁', body: '#FFFFFF', belly: '#FFFFFF', len: 1.25, leg: 0.5, ear: 'flop', tail: 'long', spots: '#2B2B2B', s: 1.1 },
  { name: '拿鐵', body: '#C9A27E', belly: '#D9BC9A', len: 1, leg: 0.42, ear: 'flop', tail: 'puff', curly: true },
  { name: '芝麻', body: '#2B2B2B', belly: '#3A3A3A', len: 1.3, leg: 0.5, ear: 'flop', tail: 'long', s: 1.15 },
];
export const dogs = [];
const tmp = new THREE.Vector3();

function randomSpot(minR, maxR, awayFrom) {
  for (let i = 0; i < 40; i++) {
    const a = Math.random() * Math.PI * 2, r = rand(minR, maxR);
    const p = new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r);
    if (!blocked(p) && (!awayFrom || p.distanceTo(awayFrom) > 3)) return p;
  }
  return null;
}

function makeDog(t) {
  const g = new THREE.Group(); g.scale.setScalar(t.s || 1); scene.add(g);
  const L = t.len, H = t.leg;
  mesh(new THREE.BoxGeometry(0.55, 0.45, L), t.body, 0, H + 0.22, 0, g);
  mesh(new THREE.BoxGeometry(0.5, 0.12, L * 0.8), t.belly, 0, H + 0.02, 0, g);
  if (t.spots) for (let i = 0; i < 6; i++) mesh(new THREE.BoxGeometry(0.12, 0.02, 0.12), t.spots, (Math.random() - 0.5) * 0.4, H + 0.455, (Math.random() - 0.5) * L * 0.8, g);

  const head = new THREE.Group(); head.position.set(0, H + 0.55, L / 2 + 0.12); g.add(head);
  mesh(t.curly ? new THREE.IcosahedronGeometry(0.32, 0) : new THREE.BoxGeometry(0.5, 0.45, 0.45), t.body, 0, 0, 0, head);
  mesh(new THREE.BoxGeometry(0.28, 0.2, 0.28), t.belly, 0, -0.1, 0.3, head);
  mesh(new THREE.BoxGeometry(0.1, 0.08, 0.06), '#1E1A18', 0, -0.02, 0.45, head);
  for (const sx of [-1, 1]) {
    mesh(new THREE.BoxGeometry(0.06, 0.06, 0.03), '#1E1A18', sx * 0.12, 0.07, 0.23, head);
    if (t.ear === 'up') mesh(new THREE.ConeGeometry(0.11, 0.24, 4), t.body, sx * 0.16, 0.32, -0.02, head).rotation.y = Math.PI / 4;
    else mesh(new THREE.BoxGeometry(0.1, 0.3, 0.2), t.body === '#FFFFFF' ? '#2B2B2B' : t.body, sx * 0.27, -0.02, 0, head).rotation.z = sx * 0.2;
  }

  const legs = [];
  for (const [lx, lz] of [[-0.18, L / 2 - 0.15], [0.18, L / 2 - 0.15], [-0.18, -L / 2 + 0.15], [0.18, -L / 2 + 0.15]]) {
    const pivot = new THREE.Group(); pivot.position.set(lx, H, lz); g.add(pivot);
    mesh(new THREE.BoxGeometry(0.13, H, 0.13), t.body, 0, -H / 2, 0, pivot);
    legs.push(pivot);
  }

  const tail = new THREE.Group(); tail.position.set(0, H + 0.4, -L / 2); g.add(tail);
  if (t.tail === 'curl') mesh(new THREE.TorusGeometry(0.13, 0.06, 6, 10), t.body, 0, 0.1, -0.05, tail).rotation.y = Math.PI / 2;
  else if (t.tail === 'puff') mesh(new THREE.IcosahedronGeometry(0.14, 0), t.body, 0, 0.08, -0.08, tail);
  else if (t.tail === 'stub') mesh(new THREE.BoxGeometry(0.1, 0.1, 0.12), t.body, 0, 0, -0.05, tail);
  else mesh(new THREE.BoxGeometry(0.07, 0.07, 0.5), t.body, 0, 0.12, -0.22, tail).rotation.x = -0.6;

  const hit = new THREE.Mesh(new THREE.BoxGeometry(0.9, H + 1, L + 0.6), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.y = (H + 1) / 2; g.add(hit);

  const d = { t, g, head, legs, tail, target: new THREE.Vector3(), speed: rand(1.4, 2.8), wait: rand(0, 3), phase: Math.random() * 6 };
  hit.userData.dog = d; hitMeshes.push(hit);
  const p = randomSpot(4, 28) || new THREE.Vector3(0, 0, 12);
  g.position.copy(p); d.target.copy(p);
  dogs.push(d);
}
DOG_TYPES.forEach(makeDog);

/* ---------- 散步的貓咪和兔子（原創低多邊形造型，和狗狗一起走動） ---------- */
const CAT_LINES = ['喵～今天也慢慢來。', '晒太陽是一種自我照顧。', '先伸個懶腰再說。', '我在等人摸摸頭。'];
const RABBIT_LINES = ['蹦！一步一步慢慢來。', '吃點東西，休息一下。', '耳朵豎起來，聽聽自己的心。', '慢慢熟也很好。'];
const CAT_TYPES = [
  { name: '小橘', body: '#E8A253', belly: '#FFF1DE' },
  { name: '煤球', body: '#2B2B2B', belly: '#3A3A3A', eye: '#F2D27A' },
  { name: '三花', body: '#FBF6EE', belly: '#FFFFFF', spots: ['#E8A253', '#2B2B2B'] },
  { name: '灰灰', body: '#9C9A96', belly: '#D8D6D2', stripes: '#6E6C68' },
];
const RABBIT_TYPES = [
  { name: '雪球', body: '#F7F3EE', inner: '#F2B8B8' },
  { name: '可可亞', body: '#B38B6D', inner: '#E3B9A0' },
  { name: '垂垂', body: '#D8C3A5', inner: '#EBD9C0', lop: true },
];
function makeCat(t) {
  const g = new THREE.Group(); g.scale.setScalar(0.85); scene.add(g);
  const L = 0.95, H = 0.34;
  mesh(new THREE.BoxGeometry(0.42, 0.36, L), t.body, 0, H + 0.18, 0, g);
  mesh(new THREE.BoxGeometry(0.38, 0.1, L * 0.75), t.belly, 0, H + 0.02, 0, g);
  if (t.spots) for (let i = 0; i < 5; i++) mesh(new THREE.BoxGeometry(0.2, 0.02, 0.22), t.spots[i % 2], (Math.random() - 0.5) * 0.2, H + 0.365, (Math.random() - 0.5) * L * 0.7, g);
  if (t.stripes) for (let i = 0; i < 4; i++) mesh(new THREE.BoxGeometry(0.44, 0.02, 0.06), t.stripes, 0, H + 0.365, -0.3 + i * 0.2, g);
  const head = new THREE.Group(); head.position.set(0, H + 0.45, L / 2 + 0.05); g.add(head);
  mesh(new THREE.BoxGeometry(0.42, 0.36, 0.36), t.body, 0, 0, 0, head);
  mesh(new THREE.BoxGeometry(0.06, 0.04, 0.04), '#E9A6A6', 0, -0.05, 0.19, head);
  for (const sx of [-1, 1]) {
    mesh(new THREE.BoxGeometry(0.07, 0.07, 0.03), t.eye || '#1E1A18', sx * 0.1, 0.05, 0.18, head);
    mesh(new THREE.ConeGeometry(0.09, 0.18, 4), t.body, sx * 0.13, 0.25, 0, head).rotation.y = Math.PI / 4;
  }
  const legs = [];
  for (const [lx, lz] of [[-0.13, L / 2 - 0.12], [0.13, L / 2 - 0.12], [-0.13, -L / 2 + 0.12], [0.13, -L / 2 + 0.12]]) {
    const pivot = new THREE.Group(); pivot.position.set(lx, H, lz); g.add(pivot);
    mesh(new THREE.BoxGeometry(0.1, H, 0.1), t.body, 0, -H / 2, 0, pivot); legs.push(pivot);
  }
  const tail = new THREE.Group(); tail.position.set(0, H + 0.3, -L / 2); g.add(tail);
  mesh(new THREE.BoxGeometry(0.07, 0.6, 0.07), t.stripes || t.body, 0, 0.28, -0.08, tail).rotation.x = -0.35;
  return finishCritter(g, { ...t, kind: 'cat', lines: CAT_LINES }, head, legs, tail, H, L, rand(0.8, 1.5));
}
function makeRabbit(t) {
  const g = new THREE.Group(); g.scale.setScalar(0.8); scene.add(g);
  const L = 0.7, H = 0.12;
  mesh(new THREE.IcosahedronGeometry(0.36, 0), t.body, 0, H + 0.3, -0.05, g).scale.set(1, 0.9, 1.2);
  const head = new THREE.Group(); head.position.set(0, H + 0.55, 0.32); g.add(head);
  mesh(new THREE.IcosahedronGeometry(0.24, 0), t.body, 0, 0, 0, head);
  mesh(new THREE.BoxGeometry(0.05, 0.04, 0.03), '#E9A6A6', 0, -0.04, 0.23, head);
  for (const sx of [-1, 1]) {
    mesh(new THREE.BoxGeometry(0.05, 0.05, 0.03), '#1E1A18', sx * 0.1, 0.05, 0.2, head);
    const ear = new THREE.Group(); ear.position.set(sx * 0.09, 0.18, -0.02); head.add(ear);
    mesh(new THREE.BoxGeometry(0.1, 0.42, 0.05), t.body, 0, 0.2, 0, ear);
    mesh(new THREE.BoxGeometry(0.05, 0.32, 0.02), t.inner, 0, 0.2, 0.03, ear);
    if (t.lop) { ear.rotation.z = sx * 2.3; ear.position.y = 0.05; } else ear.rotation.z = sx * -0.12;
  }
  const legs = [];
  for (const [lx, lz] of [[-0.12, 0.2], [0.12, 0.2], [-0.15, -0.25], [0.15, -0.25]]) {
    const pivot = new THREE.Group(); pivot.position.set(lx, H + 0.05, lz); g.add(pivot);
    mesh(new THREE.BoxGeometry(0.1, 0.12, lz < 0 ? 0.22 : 0.1), t.body, 0, -0.06, 0, pivot); legs.push(pivot);
  }
  const tail = new THREE.Group(); tail.position.set(0, H + 0.3, -0.45); g.add(tail);
  mesh(new THREE.IcosahedronGeometry(0.11, 0), '#FFFFFF', 0, 0, 0, tail);
  return finishCritter(g, { ...t, kind: 'rabbit', lines: RABBIT_LINES }, head, legs, tail, H + 0.3, L, rand(1.6, 2.4));
}
function finishCritter(g, t, head, legs, tail, H, L, speed) {
  const hit = new THREE.Mesh(new THREE.BoxGeometry(0.9, H + 1, L + 0.6), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.y = (H + 1) / 2; g.add(hit);
  const d = { t, g, head, legs, tail, target: new THREE.Vector3(), speed, wait: rand(0, 3), phase: Math.random() * 6 };
  hit.userData.dog = d; hitMeshes.push(hit);
  const p = randomSpot(4, 28) || new THREE.Vector3(0, 0, 12);
  g.position.copy(p); d.target.copy(p);
  dogs.push(d); return d;
}
CAT_TYPES.forEach(makeCat);
RABBIT_TYPES.forEach(makeRabbit);

function updateDog(d, dt, t) {
  const pos = d.g.position;
  if (d.wait > 0) {
    d.wait -= dt;
    d.legs.forEach(l => (l.rotation.x *= 0.8));
    d.tail.rotation.y = Math.sin(t * 12 + d.phase) * 0.6;
    d.head.rotation.y = Math.sin(t * 0.8 + d.phase) * 0.4;
    if (d.t.kind === 'rabbit') { pos.y = 0; d.head.rotation.x = Math.sin(t * 6 + d.phase) * 0.08; }
    if (d.wait <= 0) { const p = randomSpot(3, 28, pos); if (p) d.target.copy(p); }
    return;
  }
  tmp.subVectors(d.target, pos); tmp.y = 0; pos.y = 0;
  const dist = tmp.length();
  if (dist < 0.3) { d.wait = rand(1.5, 5.5); return; }
  tmp.setLength(Math.min(dist, d.speed * dt)).add(pos);
  if (blocked(tmp)) { d.wait = 0.5; return; }
  const ang = Math.atan2(d.target.x - pos.x, d.target.z - pos.z);
  let da = ang - d.g.rotation.y; da = Math.atan2(Math.sin(da), Math.cos(da));
  d.g.rotation.y += da * Math.min(1, dt * 6);
  pos.copy(tmp);
  const sw = Math.sin(t * d.speed * 7 + d.phase) * 0.6;
  d.legs[0].rotation.x = sw; d.legs[3].rotation.x = sw;
  d.legs[1].rotation.x = -sw; d.legs[2].rotation.x = -sw;
  d.tail.rotation.y = Math.sin(t * (d.t.kind === 'cat' ? 3 : 10) + d.phase) * 0.4;
  d.head.rotation.y *= 0.9;
  if (d.t.kind === 'rabbit') {
    const hop = Math.abs(Math.sin(t * d.speed * 3.2 + d.phase));
    pos.y = hop * 0.35;
    d.legs.forEach(l => (l.rotation.x = (hop - 0.5) * 0.8));
  }
}

/** 狗狗停下來（被點到時用） */
export function petDog(d) { d.wait = 3; }

/* ---------- 角色：吱吱與泡芙（圖片 Sprite） ---------- */
const loader = new THREE.TextureLoader();
function charSprite(src, h) {
  const mat = new THREE.SpriteMaterial({ transparent: true });
  const sp = new THREE.Sprite(mat); sp.center.set(0.5, 0); scene.add(sp);
  sp.scale.set(h * 0.7, h, 1);
  loader.load(src, tex => {
    tex.colorSpace = THREE.SRGBColorSpace;
    mat.map = tex; mat.needsUpdate = true;
    sp.scale.set(h * tex.image.width / tex.image.height, h, 1);
  });
  const sh = new THREE.Mesh(new THREE.CircleGeometry(h * 0.22, 20), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.16, depthWrite: false }));
  sh.rotation.x = -Math.PI / 2; scene.add(sh);
  return { sp, sh, pos: new THREE.Vector3() };
}
/* 吱吱與泡芙：用整套動作圖（轉面、走路、姿勢）換格播放 */
const FR = {"zz_front":{"h":2.937,"w":1.154},"zz_wave":{"h":2.948,"w":1.275},"zz_side":{"h":2.931,"w":0.923},"zz_back":{"h":2.92,"w":1.014},"zz_point":{"h":2.942,"w":1.245},"zz_walk1":{"h":2.939,"w":1.446},"zz_walk2":{"h":2.979,"w":1.114},"zz_walk3":{"h":2.944,"w":1.485},"zz_walk4":{"h":2.957,"w":1.037},"puff_sit":{"h":1.497,"w":0.739},"puff_sit34":{"h":1.504,"w":0.96},"puff_sitside":{"h":1.499,"w":1.332},"puff_back":{"h":1.487,"w":0.727},"puff_stand34":{"h":1.462,"w":0.939},"puff_walk1":{"h":1.44,"w":1.858},"puff_walk2":{"h":1.411,"w":1.761},"puff_walk3":{"h":1.407,"w":1.878},"puff_walk4":{"h":1.414,"w":1.806},"puff_lie":{"h":0.671,"w":1.582},"puff_belly":{"h":0.817,"w":1.829},"puff_bow":{"h":1.193,"w":1.404},"puff_paw":{"h":1.333,"w":1.187},"zz_fwalk1":{"h":2.993,"w":1.133},"zz_fwalk2":{"h":2.998,"w":1.112},"zz_fwalk3":{"h":2.993,"w":1.128},"zz_fwalk4":{"h":2.993,"w":1.106},"zz_bwalk1":{"h":2.828,"w":1.385},"zz_bwalk2":{"h":2.865,"w":1.129},"zz_bwalk3":{"h":2.828,"w":1.411},"zz_bwalk4":{"h":2.849,"w":1.172},"zz_coffee":{"h":2.938,"w":1.129},"zz_letter":{"h":3.003,"w":1.203},"zz_read":{"h":2.373,"w":1.375},"zz_heart":{"h":2.982,"w":1.126},"zz_clap":{"h":2.93,"w":1.164},"zz_chest":{"h":2.91,"w":1.018}};
function animChar(names, shadowR) {
  const mat = new THREE.SpriteMaterial({ transparent: true, alphaTest: 0.02 });
  const sp = new THREE.Sprite(mat); sp.center.set(0.5, 0); scene.add(sp);
  const tex = {}, flipTex = {};
  let cur = null, curFlip = 1, want = [names[0], 1];
  const apply = (n, f) => {
    const t = f < 0 ? flipTex[n] : tex[n];
    if (!t) return;
    if (mat.map !== t) { const first = !mat.map; mat.map = t; if (first) mat.needsUpdate = true; }
    cur = n; curFlip = f;
    sp.scale.set(FR[n].w, FR[n].h, 1);
  };
  names.forEach(n => loader.load(`img/anim/${n}.webp`, t => {
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const f = t.clone(); f.repeat.set(-1, 1); f.offset.set(1, 0); f.needsUpdate = true;
    tex[n] = t; flipTex[n] = f;
    if (want[0] === n) apply(n, want[1]);
  }));
  const sh = new THREE.Mesh(new THREE.CircleGeometry(shadowR, 20), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.16, depthWrite: false }));
  sh.rotation.x = -Math.PI / 2; scene.add(sh);
  return {
    sp, sh, pos: new THREE.Vector3(),
    set(n, f = 1) { want = [n, f]; if (cur !== n || curFlip !== f) apply(n, f); },
    get frame() { return cur; },
  };
}
const ZZ_FRAMES = ['zz_front', 'zz_walk1', 'zz_walk2', 'zz_walk3', 'zz_walk4', 'zz_fwalk1', 'zz_fwalk2', 'zz_fwalk3', 'zz_fwalk4', 'zz_bwalk1', 'zz_bwalk2', 'zz_bwalk3', 'zz_bwalk4', 'zz_back', 'zz_wave', 'zz_point', 'zz_side', 'zz_coffee', 'zz_heart', 'zz_clap', 'zz_chest', 'zz_letter', 'zz_read'];
const PUFF_FRAMES = ['puff_sit', 'puff_walk1', 'puff_walk2', 'puff_walk3', 'puff_walk4', 'puff_back', 'puff_stand34', 'puff_lie', 'puff_belly', 'puff_bow', 'puff_paw', 'puff_sit34', 'puff_sitside'];
export const zz = animChar(ZZ_FRAMES, 0.62);
export const puff = animChar(PUFF_FRAMES, 0.5);
puff.sp.userData.puff = true; hitMeshes.push(puff.sp);

/* 動作狀態 */
const IDLE_GEST = ['zz_wave', 'zz_coffee', 'zz_point', 'zz_heart', 'zz_clap', 'zz_chest'];
const za = { phase: 0, prev: new THREE.Vector3(), idle: 0, face: 1, gest: null, gestT: 0, next: 5, gi: 0 };
const pa = { phase: 0, prev: new THREE.Vector3(), rest: 0, face: 1, act: null, actT: 0, bellyAt: 22 + Math.random() * 10 };
/** 點泡芙：前腳趴下、屁股翹高，邀你一起玩 */
export function petPuff() { pa.act = 'puff_bow'; pa.actT = 2.4; pa.rest = Math.min(pa.rest, 3); }

function animZZ(dt, t, moving, motion) {
  const vx = (zz.pos.x - za.prev.x) / Math.max(dt, 1e-4), vz = (zz.pos.z - za.prev.z) / Math.max(dt, 1e-4);
  za.prev.copy(zz.pos);
  const v = Math.hypot(vx, vz);
  let y = 0, rot = 0;
  if (moving && v > 0.3) {
    za.idle = 0; za.gest = null;
    za.phase += dt * v * 1.6;
    if (Math.abs(vx) > 0.38 * v) {
      if (Math.abs(vx) > 0.3) za.face = vx > 0 ? 1 : -1;
      zz.set('zz_walk' + (1 + (Math.floor(za.phase) % 4)), za.face);
      y = Math.abs(Math.sin(za.phase * Math.PI / 2)) * 0.05;
    } else {
      const k = 1 + (Math.floor(za.phase) % 4);
      if (vz < 0) zz.set('zz_bwalk' + k, vx < -0.3 ? -1 : 1);
      else zz.set('zz_fwalk' + k);
      y = Math.abs(Math.sin(za.phase * Math.PI / 2)) * 0.05;
    }
  } else {
    za.idle += dt;
    if (za.gest) {
      za.gestT -= dt;
      zz.set(za.gest);
      if (za.gestT <= 0) { za.gest = null; za.next = za.idle + 4 + Math.random() * 3; }
    } else {
      zz.set('zz_front');
      if (motion && za.idle > 30) zz.set('zz_read');
      else if (motion && za.idle > za.next) { za.gest = IDLE_GEST[za.gi++ % IDLE_GEST.length]; za.gestT = 2.2; }
      y = Math.sin(t * 1.8) * 0.015;
    }
  }
  zz.sp.material.rotation = rot * motion;
  zz.sp.position.set(zz.pos.x, y * motion, zz.pos.z);
  zz.sh.position.set(zz.pos.x, 0.04, zz.pos.z);
}

function animPuff(dt, t, zzMoving, motion) {
  tmp.set(zz.pos.x + 1.5, 0, zz.pos.z + 1);
  const pd = puff.pos.distanceTo(tmp);
  const resting = pa.frame === 'puff_lie' || pa.frame === 'puff_belly';
  // 趴著的時候吱吱出發：先伸個懶腰再跟上
  if (pd > 0.6 && resting && !pa.act) { pa.act = 'puff_bow'; pa.actT = 0.55; }
  if (pd > 0.3 && !(pa.act === 'puff_bow')) puff.pos.lerp(tmp, Math.min(1, dt * 3));
  const vx = (puff.pos.x - pa.prev.x) / Math.max(dt, 1e-4), vz = (puff.pos.z - pa.prev.z) / Math.max(dt, 1e-4);
  pa.prev.copy(puff.pos);
  const v = Math.hypot(vx, vz);
  let y = 0, f;
  if (pa.act) {
    pa.actT -= dt; f = pa.act; puff.set(f, pa.face);
    if (pa.actT <= 0) pa.act = null;
  } else if (v > 0.45) {
    pa.rest = 0;
    pa.phase += dt * Math.max(v, 1.5) * 2.0;
    if (Math.abs(vx) > 0.38 * v) {
      if (Math.abs(vx) > 0.3) pa.face = vx > 0 ? -1 : 1;
      f = 'puff_walk' + (1 + (Math.floor(pa.phase) % 4)); puff.set(f, pa.face);
      y = Math.abs(Math.sin(pa.phase * Math.PI / 2)) * 0.04;
    } else {
      f = vz < 0 ? 'puff_back' : 'puff_stand34'; puff.set(f, vz < 0 ? 1 : -pa.face);
      y = Math.abs(Math.sin(pa.phase * Math.PI / 2)) * 0.08;
    }
  } else {
    pa.rest += dt;
    if (motion && pa.rest > pa.bellyAt && pa.rest < pa.bellyAt + 3.5) f = 'puff_belly';
    else if (motion && pa.rest > 12) f = 'puff_lie';
    else f = 'puff_sit';
    if (pa.rest > pa.bellyAt + 3.5) pa.bellyAt = pa.rest + 25 + Math.random() * 15;
    puff.set(f, f === 'puff_sit' ? 1 : pa.face);
    if (f === 'puff_sit') y = Math.sin(t * 2) * 0.01;
  }
  pa.frame = f;
  puff.sp.position.set(puff.pos.x, y * motion, puff.pos.z);
  const wide = f === 'puff_lie' || f === 'puff_belly' || (f && f.startsWith('puff_walk'));
  puff.sh.scale.set(wide ? 1.7 : 1, 1, 1);
  puff.sh.position.set(puff.pos.x, 0.04, puff.pos.z);
}
zz.pos.set(0, 0, 17); za.prev.copy(zz.pos);
puff.pos.set(1.5, 0, 18); pa.prev.copy(puff.pos);

/** 瞬間移到某棟建築門口（快速前往用） */
export function teleportTo(b) {
  zz.pos.copy(b.door); za.prev.copy(zz.pos);
  puff.pos.set(b.door.x + 1.5, 0, b.door.z + 1); pa.prev.copy(puff.pos);
}

/* ---------- 點地面時的漣漪 ---------- */
const ring = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.5, 24), new THREE.MeshBasicMaterial({ color: '#B4704E', transparent: true, opacity: 0 }));
ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06; scene.add(ring);
export function marker(p) {
  ring.position.x = p.x; ring.position.z = p.z;
  ring.material.opacity = 0.9; ring.scale.setScalar(1);
}

/* ---------- 每一格畫面的動態 ---------- */
/* 成長樹長多大：看這位訪客逛了幾棟、集了幾個章 */
export function growLevel() {
  const N = buildings.length, n = buildings.filter(b => save.visited[b.id]).length;
  const s = Object.values(save.stamps || {}).filter(Boolean).length;
  return { n, N, s };
}
function growTick(dt) {
  if (!grow.tree) return;
  const { n, N, s } = growLevel();
  const target = n / N;
  grow.cur += (target - grow.cur) * Math.min(1, dt * (reducedMotion ? 99 : 1.2));
  const k = grow.cur;
  grow.tree.scale.setScalar(0.7 + 0.8 * k);
  const show = 1 + Math.round(k * (grow.crown.length - 1));
  grow.crown.forEach((c, i) => { const on = i < show; c.visible = on; });
  grow.blossoms.forEach(b => (b.visible = s >= 3));
  grow.cherries.forEach(b => (b.visible = s >= 5));
}

/* 30 天內有更新、訪客還沒看過的房子：上方飄一個「有更新」 */
function badgeSprite() {
  const c = document.createElement('canvas'); c.width = 360; c.height = 120;
  const x = c.getContext('2d');
  x.fillStyle = '#FF7A59'; x.strokeStyle = '#FFFFFF'; x.lineWidth = 10;
  x.beginPath(); if (x.roundRect) x.roundRect(8, 8, 344, 104, 52); else x.rect(8, 8, 344, 104); x.fill(); x.stroke();
  x.fillStyle = '#FFFFFF'; x.font = '700 58px "LXGW WenKai TC", "Noto Sans CJK TC", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText('✦ 有更新', 180, 64);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  sp.scale.set(2.4, 0.8, 1); sp.renderOrder = 11;
  return sp;
}
export function badgeUpdate(b) {
  const on = !!unseenUpdate(b.id);
  if (on && !b.badge) { b.badge = badgeSprite(); b.badge.userData.b = b; b.group.add(b.badge); hitMeshes.push(b.badge); }
  if (b.badge) b.badge.visible = on;
}
buildings.forEach(badgeUpdate);

let waterTick = 0;
export function animateWorld(dt, t, { portrait, zzMoving }) {
  const motion = reducedMotion ? 0 : 1;

  animZZ(dt, t, zzMoving, motion);
  animPuff(dt, t, zzMoving, motion);  // 泡芙跟在吱吱右後方

  for (const s of steam) {
    const k = (t * 0.35 + s.o) % 1;
    s.s.position.set(s.base.x + Math.sin(k * 6) * 0.2, s.base.y + k * 2.4, s.base.z);
    s.s.scale.setScalar(0.6 + k * 1.2);
    s.s.material.opacity = 0.8 * (1 - k);
  }
  if (motion) {
    for (const g of trees) g.rotation.z = Math.sin(t * 1.3 + g.userData.p) * 0.035;
    for (const f of flags) f.rotation.y = Math.sin(t * 3 + f.userData.p) * 0.4;
    for (const bk of bookTops) bk.position.y = bk.userData.y + Math.sin(t * 2) * 0.12;
  }
  for (const c of clouds) { c.position.x += c.userData.v * dt; if (c.position.x > 55) c.position.x = -55; }

  // 水面波浪（每兩格算一次，省效能）
  if (motion && (waterTick = (waterTick + 1) % 2) === 0) {
    const p = waterGeo.attributes.position.array;
    for (let i = 0; i < p.length; i += 3) {
      const x = waterBase[i], y = waterBase[i + 1];
      p[i + 2] = Math.sin(x * 0.35 + t * 0.9) * 0.08 + Math.cos(y * 0.28 - t * 0.7) * 0.08 + Math.sin((x + y) * 0.15 + t * 0.5) * 0.06;
    }
    waterGeo.attributes.position.needsUpdate = true;
    waterGeo.computeVertexNormals();
    shore.material.opacity = 0.35 + Math.sin(t * 1.2) * 0.12;
    shore.scale.setScalar(1 + Math.sin(t * 1.2) * 0.012);
  }
  for (const d of dogs) updateDog(d, dt, t);

  growTick(dt);
  for (const b of buildings) if (b.badge?.visible) {
    b.badge.position.set(0, b.labelY + 1.15 + (motion ? Math.sin(t * 2.2) * 0.12 : 0), 0);
    const k = motion ? 1 + Math.sin(t * 3) * 0.05 : 1; b.badge.scale.set(2.4 * k, 0.8 * k, 1);
  }

  // 聖誕：燈泡閃爍、馴鹿點頭、飄雪
  for (const k of twinkles) k.m.material.emissiveIntensity = motion ? k.base * (0.55 + 0.45 * Math.sin(t * 2.4 + k.p)) + 0.1 : k.base;
  if (motion) for (const r of deers) { r.head.rotation.z = Math.sin(t * 1.6 + r.p) * 0.08; r.d.position.y = Math.abs(Math.sin(t * 1.6 + r.p)) * 0.03; }
  if (snow.pts && motion) {
    const a = snow.pts.geometry.attributes.position.array;
    for (let i = 0; i < a.length; i += 3) {
      a[i + 1] -= dt * (0.9 + (i % 7) * 0.08);
      a[i] += Math.sin(t * 0.8 + i) * dt * 0.25;
      if (a[i + 1] < 0) a[i + 1] = 22;
    }
    snow.pts.geometry.attributes.position.needsUpdate = true;
  }

  // 直式手機上把名牌、霓虹燈放大，比較好點
  for (const b of buildings) {
    b.neon.scale.copy(b.neon.userData.base).multiplyScalar(portrait ? 1.5 : 1);
    b.neon.material.opacity = motion ? 0.86 + Math.sin(t * 9 + b.door.x) * 0.06 + (Math.random() < 0.004 ? -0.5 : 0) : 0.9;
    b.label.position.y = b.labelY + Math.sin(t * 2 + b.door.x) * 0.08 * motion;
    b.label.scale.copy(b.label.userData.base).multiplyScalar(portrait ? 1.7 : 1);
  }

  if (ring.material.opacity > 0) {
    ring.material.opacity = Math.max(0, ring.material.opacity - dt * 1.2);
    ring.scale.multiplyScalar(1 + dt * 0.8);
  }
}
