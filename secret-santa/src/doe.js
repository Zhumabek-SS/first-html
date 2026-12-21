// Олениха для танца на шесте: «скелет» из суставов как у человека, чтобы гнуться по-настоящему.
// Купальник и трусики — из новогодних гирлянд.
import * as THREE from 'three';
import { M, mesh } from './models.js';

export const JOINTS = ['hips', 'spine', 'chest', 'neck', 'head', 'shL', 'elL', 'shR', 'elR', 'thL', 'knL', 'thR', 'knR'];
const BULB_COLS = [0xff2d55, 0xffd166, 0x4cc9f0, 0x06d6a0, 0xff9f1c, 0xb388ff];

function joint(parent, x, y, z) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}
function capsule(parent, r, len, mat) {
  const m = mesh(new THREE.CapsuleGeometry(r, len, 6, 12), mat, 0, -len / 2, 0, parent);
  return m;
}

export function makeDoe() {
  const root = new THREE.Group();
  const fur = M(0xa86b3c), cream = M(0xf3dcc0), dark = M(0x2a1a10), wire = M(0x1f5130);
  const stock = new THREE.MeshPhongMaterial({ color: 0x1a0812, specular: 0x884466, shininess: 60 });
  const bulbs = [];
  const lids = [];
  const bulb = (parent, x, y, z, r = 0.028) => {
    const c = BULB_COLS[bulbs.length % BULB_COLS.length];
    const b = mesh(new THREE.SphereGeometry(r, 8, 6), new THREE.MeshBasicMaterial({ color: c }), x, y, z, parent);
    b.userData.c = c;
    bulbs.push(b);
    return b;
  };

  // таз и попа
  const hips = joint(root, 0, 1.02, 0);
  mesh(new THREE.SphereGeometry(0.25, 16, 12), fur, 0, 0, 0, hips).scale.set(1.5, 0.88, 1.05);
  // круглая попа
  for (const s of [-1, 1]) mesh(new THREE.SphereGeometry(0.2, 16, 12), fur, s * 0.12, -0.05, -0.15, hips);
  mesh(new THREE.SphereGeometry(0.06, 8, 8), cream, 0, 0.05, -0.29, hips); // хвостик
  // трусики из гирлянды: пояс + треугольник спереди
  const belt = mesh(new THREE.TorusGeometry(0.31, 0.012, 6, 32), wire, 0, -0.02, 0, hips);
  belt.rotation.x = Math.PI / 2;
  belt.scale.set(1.08, 0.95, 1);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    bulb(hips, Math.sin(a) * 0.335, -0.02, Math.cos(a) * 0.31);
  }
  for (const [x, y] of [[-0.12, -0.07], [0.12, -0.07], [-0.07, -0.13], [0.07, -0.13], [0, -0.19]]) bulb(hips, x, y, 0.24 - Math.abs(y) * 0.2, 0.032);

  // талия, грудная клетка, грудь
  const spine = joint(hips, 0, 0.13, 0);
  mesh(new THREE.SphereGeometry(0.17, 14, 10), fur, 0, 0.1, 0, spine).scale.set(0.82, 1.5, 0.74); // осиная талия
  mesh(new THREE.SphereGeometry(0.13, 12, 10), cream, 0, 0.08, 0.05, spine).scale.set(0.75, 1.5, 0.65);
  const chest = joint(spine, 0, 0.27, 0);
  mesh(new THREE.SphereGeometry(0.22, 16, 12), fur, 0, 0.08, 0, chest).scale.set(1.12, 1.05, 0.88);
  for (const s of [-1, 1]) {
    const b = mesh(new THREE.SphereGeometry(0.155, 16, 12), fur, s * 0.105, 0.04, 0.15, chest);
    b.scale.set(1, 0.95, 0.92);
    // «лифчик» из гирлянды: огоньки закрывают соски
    bulb(chest, s * 0.11, 0.05, 0.295, 0.042);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      bulb(chest, s * 0.11 + Math.cos(a) * 0.075, 0.05 + Math.sin(a) * 0.075, 0.27, 0.024);
    }
    // бретельки к шее
    const strap = mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.26, 4), wire, s * 0.08, 0.22, 0.14, chest);
    strap.rotation.z = s * 0.25;
    strap.rotation.x = -0.3;
  }
  const band = mesh(new THREE.TorusGeometry(0.235, 0.01, 6, 28), wire, 0, 0.0, 0, chest);
  band.rotation.x = Math.PI / 2;
  band.scale.set(1.1, 0.9, 1);

  // шея и голова
  const neck = joint(chest, 0, 0.28, 0.01);
  mesh(new THREE.CylinderGeometry(0.07, 0.085, 0.24, 10), fur, 0, 0.1, 0, neck);
  const head = joint(neck, 0, 0.25, 0.02);
  mesh(new THREE.SphereGeometry(0.19, 16, 12), fur, 0, 0.04, 0, head).scale.set(1, 1.05, 1.1);
  mesh(new THREE.SphereGeometry(0.12, 14, 10), cream, 0, -0.04, 0.16, head).scale.set(1, 0.85, 1.1);
  const nose = mesh(new THREE.SphereGeometry(0.045, 10, 8), new THREE.MeshLambertMaterial({ color: 0xff2020, emissive: 0xff1010, emissiveIntensity: 1 }), 0, -0.01, 0.29, head);
  mesh(new THREE.SphereGeometry(0.05, 12, 8), new THREE.MeshPhongMaterial({ color: 0xd0103a, specular: 0xffffff, shininess: 90 }), 0, -0.11, 0.245, head).scale.set(1.6, 0.62, 0.7); // пухлые губы
  for (const s of [-1, 1]) {
    mesh(new THREE.SphereGeometry(0.055, 10, 8), M(0xffffff), s * 0.085, 0.08, 0.15, head);
    mesh(new THREE.SphereGeometry(0.032, 8, 8), M(0x111111), s * 0.088, 0.08, 0.195, head);
    // томные веки (полуприкрыты; одним подмигивает)
    const lid = joint(head, s * 0.085, 0.08, 0.15);
    mesh(new THREE.SphereGeometry(0.06, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), M(0x8a5530), 0, 0, 0, lid);
    lid.rotation.x = 0.75;
    lids.push(lid);
    for (let k = 0; k < 3; k++) { // ресницы
      const l = mesh(new THREE.BoxGeometry(0.008, 0.05, 0.008), M(0x111111), s * (0.06 + k * 0.025), 0.14, 0.18, head);
      l.rotation.z = -s * (0.3 + k * 0.35);
    }
    mesh(new THREE.SphereGeometry(0.035, 8, 6), M(0xff8fa3), s * 0.12, -0.03, 0.15, head).scale.set(1, 0.6, 0.5); // румянец
    const ear = mesh(new THREE.SphereGeometry(0.06, 8, 6), fur, s * 0.19, 0.12, -0.02, head);
    ear.scale.set(1.8, 0.6, 0.8);
    const a = joint(head, s * 0.09, 0.2, -0.03);
    a.rotation.z = -s * 0.35;
    mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.3, 6), dark, 0, 0.15, 0, a);
    const br = mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.15, 6), dark, s * 0.05, 0.2, 0, a);
    br.rotation.z = -s * 0.9;
  }
  // бантик на роге
  for (const s of [-1, 1]) mesh(new THREE.SphereGeometry(0.04, 8, 6), M(0xff2d55), 0.13 + s * 0.045, 0.33, -0.03, head).scale.set(1.3, 0.7, 0.5);

  // руки (передние лапы)
  const arm = (side) => {
    const sh = joint(chest, side * 0.25, 0.17, 0);
    capsule(sh, 0.052, 0.26, fur);
    const el = joint(sh, 0, -0.32, 0);
    capsule(el, 0.045, 0.24, fur);
    mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.08, 8), dark, 0, -0.31, 0, el);
    return [sh, el];
  };
  const [shL, elL] = arm(1);
  const [shR, elR] = arm(-1);

  // ноги на «каблуках»
  const leg = (side) => {
    const th = joint(hips, side * 0.13, -0.08, 0);
    capsule(th, 0.085, 0.34, fur);
    const kn = joint(th, 0, -0.44, 0);
    capsule(kn, 0.06, 0.36, fur);
    mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.09, 8), dark, 0, -0.47, 0.01, kn);
    mesh(new THREE.BoxGeometry(0.03, 0.1, 0.03), M(0xff2d55), 0, -0.5, -0.04, kn); // красный каблук
    // чулки до бедра + подвязка из огоньков
    capsule(kn, 0.066, 0.36, stock);
    mesh(new THREE.CylinderGeometry(0.093, 0.072, 0.26, 12), stock, 0, -0.32, 0, th);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      bulb(th, Math.sin(a) * 0.097, -0.19, Math.cos(a) * 0.097, 0.02);
    }
    return [th, kn];
  };
  const [thL, knL] = leg(1);
  const [thR, knR] = leg(-1);

  // колпак набок
  const hat = joint(head, -0.04, 0.18, -0.02);
  hat.rotation.z = 0.5;
  mesh(new THREE.TorusGeometry(0.15, 0.04, 6, 16), M(0xffffff), 0, 0, 0, hat).rotation.x = Math.PI / 2;
  mesh(new THREE.ConeGeometry(0.15, 0.32, 12), M(0xd62839), 0, 0.17, 0, hat);
  mesh(new THREE.SphereGeometry(0.05, 8, 8), M(0xffffff), 0, 0.34, 0, hat);

  root.traverse((o) => { if (o.isMesh) o.castShadow = false; });
  const J = { hips, spine, chest, neck, head, shL, elL, shR, elR, thL, knL, thR, knR };
  return { root, J, bulbs, nose, lids };
}

// ---------- позы ----------
// Значения — углы суставов [x, y, z]. Правая рука держит шест (шест справа от неё).
export const POSES = {
  idle: {
    shR: [0, 0, -2.75], elR: [0, 0, -0.2],
    shL: [0.2, 0, 0.55], elL: [-0.3, 0, -1.7],
    thL: [-0.08, 0, 0.06], thR: [0.05, 0, -0.06], knL: [0.12, 0, 0],
  },
  // «пожарный» оборот вокруг шеста: внутренняя нога зацеплена, внешняя вытянута
  spin: {
    lift: 0.45,
    chest: [-0.35, 0, 0], neck: [-0.35, 0, 0], head: [-0.2, 0, 0.2],
    shR: [0, 0, -2.9], elR: [0, 0, -0.1],
    shL: [0, 0, 1.9], elL: [0, 0, 0.3],
    thR: [-1.3, 0, -0.2], knR: [1.9, 0, 0],
    thL: [0.5, 0, 0.6], knL: [0.25, 0, 0],
  },
  // вверх ногами, ноги шпагатом-«V»
  invert: {
    lift: 3.0, flip: Math.PI * 0.92,
    chest: [0.2, 0, 0], neck: [0.4, 0, 0], head: [0.3, 0, 0],
    shR: [0, 0, -2.4], elR: [0, 0, 0.4], shL: [0, 0, 2.4], elL: [0, 0, -0.4],
    thL: [0, 0, 1.0], thR: [0, 0, -1.0], knL: [0.1, 0, 0], knR: [0.1, 0, 0],
  },
  // присед «drop it low», колени врозь
  drop: {
    lift: -0.42,
    hips: [0.25, 0, 0], spine: [0.2, 0, 0], chest: [0.15, 0, 0], head: [-0.4, 0, 0],
    shR: [0, 0, -2.5], elR: [0, 0, -0.3], shL: [-0.4, 0, 0.8], elL: [-1.2, 0, 0],
    thL: [-1.35, 0, 0.75], knL: [2.25, 0, 0], thR: [-1.35, 0, -0.75], knR: [2.25, 0, 0],
  },
  // наклон спиной к публике, попа вверх (тверк)
  bend: {
    turn: Math.PI * 0.85,
    hips: [0.5, 0, 0], spine: [0.55, 0, 0], chest: [0.35, 0, 0], neck: [-0.5, 0, 0], head: [-0.6, 0.6, 0],
    shR: [0, 0, -2.6], elR: [0, 0, -0.3], shL: [-1.2, 0, 0.3], elL: [-0.4, 0, 0],
    thL: [-0.45, 0, 0.18], knL: [0.25, 0, 0], thR: [-0.45, 0, -0.18], knR: [0.25, 0, 0],
  },
  // воздушный поцелуй публике
  kiss: {
    hips: [0, 0, 0.25], chest: [-0.15, 0, -0.1], head: [0.1, 0.25, 0.25],
    shR: [0, 0, -2.75], elR: [0, 0, -0.2],
    shL: [-1.5, 0.3, -0.3], elL: [-1.9, 0, 0],
    thL: [-0.5, 0, 0.1], knL: [0.9, 0, 0], thR: [0.05, 0, -0.05],
  },
  // промах: поскользнулась и шлёпнулась
  slip: {
    lift: -0.55, lean: -0.5,
    hips: [-1.0, 0, 0], chest: [-0.3, 0, 0], head: [-0.5, 0, 0.3],
    shR: [0, 0, -2.6], elR: [0, 0, -0.8], shL: [0, 0, 2.7], elL: [0, 0, 0.8],
    thL: [-1.6, 0, 0.3], knL: [0.2, 0, 0], thR: [-1.9, 0, -0.3], knR: [0.4, 0, 0],
  },
};

export function blendPose(a, b, t) {
  const out = {};
  for (const j of JOINTS) {
    const x = a[j] || [0, 0, 0], y = b[j] || [0, 0, 0];
    out[j] = [x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t];
  }
  for (const k of ['lift', 'flip', 'lean', 'turn']) out[k] = (a[k] || 0) + ((b[k] || 0) - (a[k] || 0)) * t;
  return out;
}

export function applyPose(doe, p) {
  for (const j of JOINTS) {
    const r = p[j];
    doe.J[j].rotation.set(r[0], r[1], r[2]);
  }
}
