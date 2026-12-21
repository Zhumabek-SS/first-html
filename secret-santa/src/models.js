import * as THREE from 'three';

export const rand = (a, b) => a + Math.random() * (b - a);

// ---------- модели ----------
export const M = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });
export function mesh(geo, mat, x = 0, y = 0, z = 0, parent) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  if (parent) parent.add(m);
  return m;
}

export function makeReindeer() {
  const root = new THREE.Group();
  const g = new THREE.Group();
  root.add(g);
  const brown = M(0x9a6232), dark = M(0x4a2c14), cream = M(0xf0dcc0), black = M(0x111111);
  const body = mesh(new THREE.CapsuleGeometry(0.45, 0.9, 6, 14), brown, 0, 1.05, 0, g);
  body.rotation.x = Math.PI / 2;
  mesh(new THREE.SphereGeometry(0.36, 14, 10), cream, 0, 0.95, 0.2, g).scale.set(0.9, 0.7, 1.2);
  const legs = [];
  for (const [x, z] of [[-0.25, 0.45], [0.25, 0.45], [-0.25, -0.45], [0.25, -0.45]]) {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.9, z);
    g.add(pivot);
    mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.8, 8), brown, 0, -0.4, 0, pivot);
    mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.14, 8), dark, 0, -0.82, 0, pivot);
    legs.push(pivot);
  }
  const neck = mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.7, 10), brown, 0, 1.5, 0.62, g);
  neck.rotation.x = 0.5;
  const head = new THREE.Group();
  head.position.set(0, 1.9, 0.85);
  g.add(head);
  mesh(new THREE.SphereGeometry(0.32, 16, 12), brown, 0, 0, 0, head);
  mesh(new THREE.SphereGeometry(0.22, 14, 10), cream, 0, -0.08, 0.26, head).scale.set(1, 0.85, 1.1);
  const nose = mesh(new THREE.SphereGeometry(0.1, 12, 10), new THREE.MeshLambertMaterial({ color: 0xff2020, emissive: 0xff1010, emissiveIntensity: 1.2 }), 0, -0.02, 0.5, head);
  for (const s of [-1, 1]) {
    mesh(new THREE.SphereGeometry(0.06, 10, 8), black, s * 0.14, 0.1, 0.26, head);
    mesh(new THREE.SphereGeometry(0.02, 6, 6), M(0xffffff), s * 0.13, 0.13, 0.31, head);
    const ear = mesh(new THREE.SphereGeometry(0.1, 8, 6), brown, s * 0.3, 0.12, -0.05, head);
    ear.scale.set(1.6, 0.6, 0.8);
    // рога
    const a = new THREE.Group();
    a.position.set(s * 0.16, 0.28, -0.05);
    a.rotation.z = -s * 0.4;
    head.add(a);
    mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.55, 6), dark, 0, 0.27, 0, a);
    const b1 = mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.3, 6), dark, s * 0.1, 0.3, 0.05, a);
    b1.rotation.z = -s * 0.9;
    const b2 = mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.25, 6), dark, -s * 0.07, 0.48, 0.02, a);
    b2.rotation.z = s * 0.8;
  }
  // шарф
  const scarf = mesh(new THREE.TorusGeometry(0.27, 0.08, 8, 16), M(0xd62839), 0, 1.6, 0.68, g);
  scarf.rotation.x = Math.PI / 2 + 0.5;
  mesh(new THREE.BoxGeometry(0.14, 0.4, 0.06), M(0xd62839), 0.18, 1.4, 0.9, g).rotation.z = 0.3;
  const tail = mesh(new THREE.SphereGeometry(0.12, 8, 8), cream, 0, 1.15, -0.95, g);
  // бита
  const bat = new THREE.Group();
  bat.position.set(0.5, 1.35, 0.35);
  bat.rotation.order = 'YXZ';
  g.add(bat);
  const batMesh = mesh(new THREE.CylinderGeometry(0.11, 0.045, 1.4, 10), M(0xc08a4a), 0, 0, 0.75, bat);
  batMesh.rotation.x = Math.PI / 2;
  mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 10), M(0x222222), 0, 0, 0.06, bat).rotation.x = Math.PI / 2;
  mesh(new THREE.SphereGeometry(0.09, 8, 8), dark, 0, 0, 0, bat); // «копыто» держит биту
  const mats = [];
  g.traverse((o) => { if (o.isMesh && o.material !== nose.material) { o.material = o.material.clone(); mats.push(o.material); } });
  return { root, g, legs, head, bat, nose, tail, mats };
}

export const SCARVES = [0x2a9d8f, 0x4361ee, 0xe9c46a];

export function makePenguin(i) {
  const root = new THREE.Group();
  const g = new THREE.Group();
  root.add(g);
  const black = M(0x1d2433), white = M(0xffffff), orange = M(0xff9f1c), red = M(0xd62839);
  mesh(new THREE.SphereGeometry(0.55, 18, 14), black, 0, 0.75, 0, g).scale.set(1, 1.25, 0.95);
  mesh(new THREE.SphereGeometry(0.45, 16, 12), white, 0, 0.7, 0.24, g).scale.set(0.85, 1.12, 0.6);
  mesh(new THREE.SphereGeometry(0.38, 16, 12), black, 0, 1.55, 0, g);
  mesh(new THREE.SphereGeometry(0.28, 14, 10), white, 0, 1.52, 0.18, g).scale.set(1, 0.9, 0.7);
  for (const s of [-1, 1]) {
    mesh(new THREE.SphereGeometry(0.06, 10, 8), M(0x000000), s * 0.12, 1.6, 0.36, g);
    mesh(new THREE.SphereGeometry(0.02, 6, 6), white, s * 0.11, 1.63, 0.41, g);
    mesh(new THREE.SphereGeometry(0.14, 10, 8), orange, s * 0.22, 0.06, 0.18, g).scale.set(1, 0.35, 1.5);
  }
  const beak = mesh(new THREE.ConeGeometry(0.09, 0.26, 10), orange, 0, 1.5, 0.46, g);
  beak.rotation.x = Math.PI / 2;
  const eyes = [];
  g.traverse((o) => { if (o.isMesh && o.geometry.parameters && o.geometry.parameters.radius === 0.06) eyes.push(o); });
  const flippers = [];
  for (const s of [-1, 1]) {
    const p = new THREE.Group();
    p.position.set(s * 0.52, 1.05, 0);
    g.add(p);
    const f = mesh(new THREE.SphereGeometry(0.2, 10, 8), black, s * 0.05, -0.3, 0, p);
    f.scale.set(0.35, 1.4, 0.7);
    flippers.push(p);
  }
  // колпак Санты
  const hat = new THREE.Group();
  hat.position.set(0, 1.82, 0);
  hat.rotation.z = 0.25;
  g.add(hat);
  mesh(new THREE.TorusGeometry(0.3, 0.08, 8, 18), white, 0, 0, 0, hat).rotation.x = Math.PI / 2;
  mesh(new THREE.ConeGeometry(0.3, 0.6, 14), red, 0, 0.32, 0, hat);
  mesh(new THREE.SphereGeometry(0.09, 8, 8), white, 0, 0.64, 0, hat);
  // шарф своего цвета, чтобы различать пингвинов
  const sc = M(SCARVES[i % SCARVES.length]);
  mesh(new THREE.TorusGeometry(0.38, 0.09, 8, 18), sc, 0, 1.2, 0, g).rotation.x = Math.PI / 2;
  mesh(new THREE.BoxGeometry(0.14, 0.35, 0.06), sc, 0.2, 1.02, 0.36, g).rotation.z = 0.25;
  // свои материалы для вспышки при ударе
  const mats = [];
  g.traverse((o) => {
    if (o.isMesh) { o.material = o.material.clone(); mats.push(o.material); }
  });
  return { root, g, flippers, mats, eyes, hat, color: SCARVES[i % SCARVES.length] };
}

export function makeFish() {
  const g = new THREE.Group();
  const m = M(0x7fb8e0), fin = M(0xff8c42);
  mesh(new THREE.SphereGeometry(0.22, 10, 8), m, 0, 0, 0, g).scale.set(0.6, 0.8, 1.6);
  const tail = mesh(new THREE.ConeGeometry(0.18, 0.3, 4), fin, 0, 0, -0.42, g);
  tail.rotation.x = -Math.PI / 2;
  tail.scale.set(0.3, 1, 1);
  mesh(new THREE.SphereGeometry(0.04, 6, 6), M(0x000000), 0.11, 0.06, 0.2, g);
  return g;
}

export function makeTree(scale = 1, lights = true) {
  const g = new THREE.Group();
  mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.6, 8), M(0x6b4423), 0, 0.3, 0, g);
  const green = M(0x1f7a4d);
  for (let i = 0; i < 3; i++) {
    mesh(new THREE.ConeGeometry(1.2 - i * 0.3, 1.3, 10), green, 0, 1.0 + i * 0.7, 0, g);
    mesh(new THREE.ConeGeometry(1.15 - i * 0.3, 0.25, 10), M(0xffffff), 0, 1.6 + i * 0.7, 0, g);
  }
  mesh(new THREE.OctahedronGeometry(0.22), new THREE.MeshLambertMaterial({ color: 0xffd166, emissive: 0xffb000, emissiveIntensity: 1 }), 0, 3.2, 0, g);
  if (lights) {
    const cols = [0xff4d6d, 0xffd166, 0x4cc9f0, 0x06d6a0];
    for (let i = 0; i < 12; i++) {
      const lvl = i % 3, a = i * 2.4;
      const r = 1.0 - lvl * 0.3;
      const c = cols[i % cols.length];
      mesh(new THREE.SphereGeometry(0.08, 6, 6), new THREE.MeshLambertMaterial({ color: c, emissive: c, emissiveIntensity: 0.9 }), Math.cos(a) * r, 0.8 + lvl * 0.7, Math.sin(a) * r, g);
    }
  }
  g.scale.setScalar(scale);
  return g;
}

export function makeGift(color, ribbon) {
  const g = new THREE.Group();
  mesh(new THREE.BoxGeometry(0.7, 0.6, 0.7), M(color), 0, 0.3, 0, g);
  mesh(new THREE.BoxGeometry(0.72, 0.62, 0.14), M(ribbon), 0, 0.3, 0, g);
  mesh(new THREE.BoxGeometry(0.14, 0.62, 0.72), M(ribbon), 0, 0.3, 0, g);
  return g;
}


// Мультяшный автомат для пингвинов
export function makeAK() {
  // узнаваемый АК-47: изогнутый «рожок», деревянные приклад/цевьё, газовая трубка, мушка, дульный тормоз
  const g = new THREE.Group();
  const metal = M(0x2b2d33), wood = M(0xa0522d), dark = M(0x16171a);
  mesh(new THREE.BoxGeometry(0.1, 0.12, 0.5), metal, 0, 0, 0.02, g); // ствольная коробка
  mesh(new THREE.BoxGeometry(0.09, 0.04, 0.42), metal, 0, 0.075, 0.0, g); // крышка
  const barrel = mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.62, 8), dark, 0, 0.02, 0.58, g);
  barrel.rotation.x = Math.PI / 2;
  const gas = mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.34, 8), metal, 0, 0.075, 0.42, g); // газовая трубка
  gas.rotation.x = Math.PI / 2;
  mesh(new THREE.BoxGeometry(0.06, 0.09, 0.05), metal, 0, 0.05, 0.6, g); // газовый блок
  mesh(new THREE.BoxGeometry(0.11, 0.09, 0.3), wood, 0, -0.01, 0.38, g); // цевьё
  mesh(new THREE.BoxGeometry(0.08, 0.05, 0.22), wood, 0, 0.08, 0.38, g); // накладка
  mesh(new THREE.BoxGeometry(0.02, 0.09, 0.02), metal, 0, 0.08, 0.84, g); // мушка
  mesh(new THREE.BoxGeometry(0.07, 0.04, 0.02), metal, 0, 0.05, 0.84, g);
  const brake = mesh(new THREE.CylinderGeometry(0.032, 0.03, 0.1, 8), dark, 0, 0.02, 0.92, g); // дульный тормоз
  brake.rotation.x = Math.PI / 2;
  mesh(new THREE.BoxGeometry(0.03, 0.04, 0.06), metal, 0, 0.09, 0.2, g); // прицел
  // приклад: деревянный, книзу
  const stock = mesh(new THREE.BoxGeometry(0.08, 0.13, 0.42), wood, 0, -0.07, -0.4, g);
  stock.rotation.x = -0.22;
  mesh(new THREE.BoxGeometry(0.085, 0.2, 0.05), wood, 0, -0.12, -0.6, g).rotation.x = -0.22;
  // пистолетная рукоять
  const grip = mesh(new THREE.BoxGeometry(0.06, 0.16, 0.07), wood, 0, -0.12, -0.12, g);
  grip.rotation.x = -0.35;
  const guard = mesh(new THREE.TorusGeometry(0.05, 0.01, 4, 10, Math.PI), metal, 0, -0.06, -0.02, g); // спусковая скоба
  guard.rotation.set(0, Math.PI / 2, Math.PI);
  // изогнутый магазин-«рожок» из сегментов
  const mag = new THREE.Group();
  mag.position.set(0, -0.06, 0.1);
  g.add(mag);
  const magMat = M(0xb5652a);
  for (let i = 0; i < 5; i++) {
    const seg = mesh(new THREE.BoxGeometry(0.06, 0.07, 0.11), magMat, 0, -0.035 - i * 0.065, 0.02 + i * i * 0.012 + i * 0.01, mag);
    seg.rotation.x = 0.12 + i * 0.12;
  }
  const flash = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd166 }));
  flash.position.set(0, 0.02, 1.02);
  flash.visible = false;
  g.add(flash);
  g.userData.flash = flash;
  return g;
}

// Санта, спускающийся с неба (для кино-сцены смерти оленя)
export function makeSanta() {
  const root = new THREE.Group();
  const red = M(0xd62839), white = M(0xffffff), skin = M(0xffc9a3), black = M(0x111111), gold = M(0xffd166);
  mesh(new THREE.SphereGeometry(0.75, 18, 14), red, 0, 1.0, 0, root).scale.set(1, 1.1, 0.9);
  mesh(new THREE.TorusGeometry(0.72, 0.08, 6, 24), black, 0, 0.95, 0, root).rotation.x = Math.PI / 2;
  mesh(new THREE.BoxGeometry(0.26, 0.2, 0.08), gold, 0, 0.95, 0.68, root);
  mesh(new THREE.SphereGeometry(0.42, 16, 12), skin, 0, 2.05, 0, root);
  const beard = mesh(new THREE.SphereGeometry(0.42, 14, 10), white, 0, 1.78, 0.18, root);
  beard.scale.set(1, 1.25, 0.7);
  mesh(new THREE.SphereGeometry(0.09, 8, 8), M(0xff8a7a), 0, 2.08, 0.42, root);
  for (const s of [-1, 1]) {
    mesh(new THREE.SphereGeometry(0.05, 8, 8), black, s * 0.14, 2.2, 0.37, root);
    const brow = mesh(new THREE.BoxGeometry(0.16, 0.05, 0.05), white, s * 0.15, 2.3, 0.36, root);
    brow.rotation.z = s * 0.25;
    const arm = new THREE.Group();
    arm.position.set(s * 0.7, 1.45, 0);
    arm.rotation.z = s * 2.3; // руки вверх: «аллилуйя»
    root.add(arm);
    mesh(new THREE.CapsuleGeometry(0.16, 0.5, 4, 10), red, 0, -0.35, 0, arm);
    mesh(new THREE.SphereGeometry(0.17, 10, 8), white, 0, -0.75, 0, arm);
  }
  mesh(new THREE.TorusGeometry(0.4, 0.1, 8, 20), white, 0, 2.35, 0, root).rotation.x = Math.PI / 2;
  const hat = mesh(new THREE.ConeGeometry(0.4, 0.8, 14), red, 0, 2.75, 0, root);
  hat.rotation.z = -0.3;
  mesh(new THREE.SphereGeometry(0.12, 8, 8), white, 0.2, 3.1, 0, root);
  for (const s of [-1, 1]) mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.35, 10), black, s * 0.3, 0.15, 0.1, root);
  // нимб
  const halo = mesh(new THREE.TorusGeometry(0.45, 0.05, 6, 28), new THREE.MeshBasicMaterial({ color: 0xffe680 }), 0, 3.4, 0, root);
  halo.rotation.x = Math.PI / 2;
  root.userData.halo = halo;
  return root;
}
