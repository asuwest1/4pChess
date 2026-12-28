/* Procedural medieval figures. Each piece is two merged, vertex-coloured
 * meshes (matte + metal) for the body and two more for a moving "arm" part. */
const Pieces = (() => {
  'use strict';
  const T = THREE, PI = Math.PI;

  // Turn order: South, West, North, East.
  const HOUSES = [
    { name: 'Rougemont', colour: 'Red', main: 0xc3261d, dark: 0x7d1511, second: 0xf4efe2, metal: 0xc9ced6, charge: 'cross', css: '#c3261d', css2: '#f4efe2' },
    { name: 'Azurel', colour: 'Blue', main: 0x2352bd, dark: 0x15327a, second: 0xf2c230, metal: 0xc9ced6, charge: 'chevron', css: '#2352bd', css2: '#f2c230' },
    { name: 'Orval', colour: 'Gold', main: 0xefb31a, dark: 0xa86f08, second: 0x1f6b46, metal: 0xe0b24a, charge: 'bend', css: '#efb31a', css2: '#1f6b46' },
    { name: 'Sablemont', colour: 'Black', main: 0x2b2830, dark: 0x141218, second: 0xe9e6ee, metal: 0x8d919c, charge: 'saltire', css: '#2b2830', css2: '#e9e6ee' }
  ];
  const SKIN = 0xe0ab84, LEATHER = 0x5a3a22, WOOD = 0x7a5230, GOLD = 0xe8b53a, STEEL = 0xc4cad4, STONE = 0xc9c1ae,
    STONE2 = 0xa79e8b, DARK = 0x1c1a1f, WHITE = 0xf6f1e6, CREST = 0xffffff;

  class Builder {
    constructor() { this.parts = {}; this.m = new T.Matrix4(); this.stack = []; this.part = 'body'; }
    push(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) {
      this.stack.push(this.m.clone());
      this.m.multiply(new T.Matrix4().compose(new T.Vector3(x, y, z),
        new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(s, s, s)));
      return this;
    }
    pop() { this.m = this.stack.pop(); return this; }
    add(geo, colour, metal, local) {
      const g = geo.index ? geo.toNonIndexed() : geo;
      if (local) g.applyMatrix4(local);
      g.applyMatrix4(this.m);
      const k = this.part + (metal ? 'Metal' : 'Matte');
      (this.parts[k] = this.parts[k] || []).push([g, new T.Color(colour)]);
      return this;
    }
    at(x, y, z, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) {
      return new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(sx, sy, sz));
    }
    ball(x, y, z, r, c, metal, sy = 1, sz = 1, sx = 1) {
      return this.add(new T.SphereGeometry(1, 14, 10), c, metal, this.at(x, y, z, r * sx, r * sy, r * sz));
    }
    box(x, y, z, w, h, d, c, metal, rx = 0, ry = 0, rz = 0) {
      return this.add(new T.BoxGeometry(w, h, d), c, metal, this.at(x, y, z, 1, 1, 1, rx, ry, rz));
    }
    cyl(x, y, z, r1, r2, h, c, metal, seg = 16) { // r1 at the bottom, y is the base
      return this.add(new T.CylinderGeometry(r2, r1, h, seg), c, metal, this.at(x, y + h / 2, z));
    }
    limb(a, b, r1, r2, c, metal, cap = true) {
      const A = new T.Vector3(...a), D = new T.Vector3(...b).sub(A), len = D.length();
      const m = new T.Matrix4().compose(A.clone().addScaledVector(D, 0.5),
        new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), D.clone().normalize()), new T.Vector3(1, 1, 1));
      this.add(new T.CylinderGeometry(r2, r1, len, 10), c, metal, m);
      if (cap) { this.ball(...a, r1, c, metal); this.ball(...b, r2, c, metal); }
      return this;
    }
    lathe(points, c, metal, seg = 28, sx = 1, sz = 1) {
      return this.add(new T.LatheGeometry(points.map(p => new T.Vector2(p[0], p[1])), seg), c, metal, this.at(0, 0, 0, sx, 1, sz));
    }
    ring(x, y, z, r, tube, c, metal, rx = PI / 2, arc = PI * 2, rz = 0, sy = 1) {
      return this.add(new T.TorusGeometry(r, tube, 8, 28, arc), c, metal, this.at(x, y, z, 1, sy, 1, rx, 0, rz));
    }
    build() {
      const out = {};
      for (const k in this.parts) {
        let n = 0;
        for (const [g] of this.parts[k]) n += g.attributes.position.count;
        const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
        let i = 0;
        for (const [g, c] of this.parts[k]) {
          pos.set(g.attributes.position.array, i * 3); nor.set(g.attributes.normal.array, i * 3);
          for (let j = 0, m = g.attributes.position.count; j < m; j++, i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
          g.dispose();
        }
        const o = out[k] = new T.BufferGeometry();
        o.setAttribute('position', new T.BufferAttribute(pos, 3));
        o.setAttribute('normal', new T.BufferAttribute(nor, 3));
        o.setAttribute('color', new T.BufferAttribute(col, 3));
        o.computeBoundingSphere();
      }
      return out;
    }
  }

  /* ---- shared details ---- */
  function base(b, h, r = 0.36) {
    b.lathe([[0, 0], [r, 0], [r + 0.02, 0.03], [r, 0.07], [r - 0.05, 0.085], [r - 0.06, 0.12], [0, 0.12]], h.main);
    b.ring(0, 0.085, 0, r - 0.02, 0.014, GOLD, true);
  }
  function shield(b, h, s = 1) { // heater shield facing +z, centred at the origin
    b.push(0, 0, 0, 0, 0, 0, s);
    const outline = k => {
      const p = new T.Shape();
      p.moveTo(-0.13 * k, 0.15 * k); p.lineTo(0.13 * k, 0.15 * k); p.lineTo(0.13 * k, 0.02 * k);
      p.quadraticCurveTo(0.12 * k, -0.12 * k, 0, -0.2 * k); p.quadraticCurveTo(-0.12 * k, -0.12 * k, -0.13 * k, 0.02 * k);
      return p;
    };
    b.add(new T.ExtrudeGeometry(outline(1.12), { depth: 0.02, bevelEnabled: false }), h.metal, true, b.at(0, 0, -0.02));
    b.add(new T.ExtrudeGeometry(outline(1), { depth: 0.02, bevelEnabled: false }), h.main, false, b.at(0, 0, 0.002));
    const z = 0.026, c = h.second;
    if (h.charge === 'cross') { b.box(0, -0.02, z, 0.045, 0.3, 0.012, c); b.box(0, 0.045, z, 0.24, 0.045, 0.012, c); }
    if (h.charge === 'chevron') { b.box(-0.052, -0.025, z, 0.15, 0.045, 0.012, c, false, 0, 0, 0.75); b.box(0.052, -0.025, z, 0.15, 0.045, 0.012, c, false, 0, 0, -0.75); }
    if (h.charge === 'bend') b.box(0, 0, z, 0.3, 0.06, 0.012, c, false, 0, 0, -0.85);
    if (h.charge === 'saltire') { b.box(0, 0.01, z, 0.31, 0.045, 0.012, c, false, 0, 0, 0.85); b.box(0, 0.01, z, 0.31, 0.045, 0.012, c, false, 0, 0, -0.85); }
    b.pop();
  }
  function face(b, y, r, z = 0) {
    for (const s of [-1, 1]) b.ball(s * r * 0.36, y + r * 0.12, z + r * 0.9, r * 0.12, DARK);
    b.ball(0, y - r * 0.08, z + r * 0.98, r * 0.15, SKIN);
  }
  function crown(b, y, r, points, cap) {
    b.add(new T.CylinderGeometry(r * 1.08, r, r * 0.5, 20, 1, true), GOLD, true, b.at(0, y + r * 0.25, 0));
    b.add(new T.CylinderGeometry(r * 0.94, r * 0.94, r * 0.44, 20), cap, false, b.at(0, y + r * 0.22, 0));
    b.ring(0, y, 0, r * 1.02, r * 0.09, GOLD, true);
    for (let i = 0; i < points; i++) {
      const a = i / points * PI * 2, x = Math.sin(a) * r * 1.06, z = Math.cos(a) * r * 1.06;
      b.cyl(x, y + r * 0.45, z, r * 0.2, r * 0.03, r * 0.5, GOLD, true, 6);
      b.ball(x, y + r * 1.02, z, r * 0.12, i % 2 ? 0xd63a4a : 0x3b7de0, true);
    }
  }

  /* ---- the figures, all facing +z ---- */
  const MAKE = {
    // Man-at-arms: kettle hat, tabard, spear and shield.
    1(b, h) {
      base(b, h, 0.31);
      for (const s of [-1, 1]) {
        b.limb([s * 0.075, 0.42, 0], [s * 0.085, 0.2, 0.01], 0.06, 0.045, h.dark);
        b.ball(s * 0.085, 0.15, 0.035, 0.055, LEATHER, false, 0.7, 1.5);
      }
      b.lathe([[0.19, 0.34], [0.165, 0.45], [0.125, 0.56], [0.14, 0.68], [0.12, 0.77], [0.05, 0.8], [0, 0.8]], h.main, false, 20, 1, 0.78);
      b.box(0, 0.5, 0.118, 0.055, 0.33, 0.02, h.second, false, -0.1);
      b.box(0, 0.64, 0.112, 0.17, 0.05, 0.02, h.second);
      b.ring(0, 0.555, 0, 0.128, 0.018, LEATHER, false, PI / 2, PI * 2, 0, 0.8);
      b.lathe([[0.13, 0.73], [0.1, 0.8], [0.075, 0.84]], STEEL, true, 16);
      b.ball(0, 0.9, 0, 0.1, STEEL, true); b.ball(0, 0.9, 0.022, 0.09, SKIN);
      face(b, 0.9, 0.088, 0.022);
      b.lathe([[0.17, 0.925], [0.165, 0.94], [0.1, 0.96], [0.085, 1.02], [0.03, 1.06], [0, 1.065]], STEEL, true, 20);
      b.limb([-0.15, 0.73, 0], [-0.2, 0.6, 0.09], 0.05, 0.042, STEEL, true);
      b.limb([-0.2, 0.6, 0.09], [-0.12, 0.57, 0.18], 0.042, 0.036, STEEL, true);
      b.push(-0.13, 0.56, 0.225, 0, -0.25); shield(b, h, 0.95); b.pop();
      b.part = 'arm'; // origin at the shoulder
      b.limb([0, 0, 0], [0.06, -0.14, 0.05], 0.05, 0.042, STEEL, true);
      b.limb([0.06, -0.14, 0.05], [0.06, -0.1, 0.17], 0.042, 0.036, STEEL, true);
      b.ball(0.06, -0.1, 0.19, 0.042, LEATHER);
      b.limb([0.06, -0.56, 0.19], [0.06, 0.55, 0.19], 0.014, 0.014, WOOD);
      b.cyl(0.06, 0.55, 0.19, 0.036, 0, 0.17, STEEL, true, 4); b.ball(0.06, 0.55, 0.19, 0.026, GOLD, true);
      return { pivot: [0.15, 0.73, 0], height: 1.12 };
    },
    // Mounted knight on a rearing, caparisoned charger with couched lance.
    2(b, h) {
      base(b, h, 0.37);
      b.push(0, 0.44, -0.08, -0.36);
      b.ball(0, 0.12, 0, 0.17, h.main, false, 1, 1.75);
      // caparison: an open skirt draped from the barrel
      b.add(new T.CylinderGeometry(0.16, 0.235, 0.3, 26, 1, true), h.main, false, b.at(0, 0.02, 0, 0.9, 1, 1.55));
      b.add(new T.CylinderGeometry(0.15, 0.225, 0.29, 26, 1, true).scale(-1, 1, 1), h.dark, false, b.at(0, 0.02, 0, 0.9, 1, 1.55));
      b.add(new T.TorusGeometry(0.235, 0.018, 6, 30), h.second, false, b.at(0, -0.13, 0, 0.9, 1.55, 1, PI / 2));
      for (let i = 0; i < 10; i++) { const a = (i + 0.5) / 10 * PI * 2; b.ball(Math.sin(a) * 0.205, -0.02, Math.cos(a) * 0.335, 0.03, h.second, false, 1, 0.7); }
      // hind legs planted, forelegs pawing
      const coat = h.charge === 'saltire' ? 0x4a4652 : h.charge === 'cross' ? 0xe8e2d6 : h.charge === 'bend' ? 0x7a4a26 : 0x8b8f99;
      b.pop();
      for (const s of [-1, 1]) {
        b.limb([s * 0.1, 0.4, -0.26], [s * 0.11, 0.27, -0.14], 0.065, 0.045, coat);
        b.limb([s * 0.11, 0.27, -0.14], [s * 0.11, 0.15, -0.2], 0.042, 0.034, coat);
        b.cyl(s * 0.11, 0.11, -0.19, 0.05, 0.038, 0.05, DARK);
        b.limb([s * 0.09, 0.58, 0.2], [s * 0.1, 0.55, 0.38 + s * 0.02], 0.055, 0.04, coat);
        b.limb([s * 0.1, 0.55, 0.38 + s * 0.02], [s * 0.1, 0.4 + s * 0.03, 0.36], 0.038, 0.03, coat);
        b.ball(s * 0.1, 0.37 + s * 0.03, 0.36, 0.042, DARK);
      }
      // neck, head, mane
      b.limb([0, 0.68, 0.14], [0, 0.98, 0.3], 0.135, 0.085, h.main);
      b.ring(0, 0.83, 0.22, 0.118, 0.016, h.second, false, 1.08);
      b.limb([0, 1.02, 0.31], [0, 0.88, 0.5], 0.088, 0.052, coat);
      b.ball(0, 0.865, 0.515, 0.055, coat, false, 0.9);
      b.limb([0, 1.07, 0.35], [0, 0.95, 0.485], 0.05, 0.034, h.metal, true); // chamfron
      b.cyl(0, 1.08, 0.4, 0.018, 0, 0.12, GOLD, true, 6);
      for (const s of [-1, 1]) {
        b.cyl(s * 0.05, 1.08, 0.28, 0.026, 0, 0.09, coat, false, 6);
        b.ball(s * 0.078, 1.0, 0.36, 0.016, DARK);
        b.limb([s * 0.052, 0.89, 0.48], [s * 0.1, 0.92, 0.12], 0.009, 0.009, LEATHER, false, false);
      }
      for (let i = 0; i < 6; i++) b.ball(0, 1.1 - i * 0.075, 0.25 - i * 0.042, 0.045, DARK, false, 1.1, 0.9, 0.5);
      b.limb([0, 0.47, -0.36], [0, 0.42, -0.45], 0.04, 0.05, DARK); b.limb([0, 0.42, -0.45], [0, 0.2, -0.43], 0.05, 0.015, DARK);
      // saddle and rider
      b.box(0, 0.63, -0.19, 0.2, 0.15, 0.04, LEATHER, false, -0.5);
      for (const s of [-1, 1]) {
        b.limb([s * 0.08, 0.68, -0.06], [s * 0.2, 0.56, 0.1], 0.065, 0.05, STEEL, true);
        b.limb([s * 0.2, 0.56, 0.1], [s * 0.215, 0.38, 0.05], 0.045, 0.034, STEEL, true);
        b.ball(s * 0.215, 0.35, 0.09, 0.036, STEEL, true, 0.7, 1.9);
      }
      b.push(0, 0.66, -0.08);
      b.lathe([[0.15, -0.04], [0.12, 0.06], [0.11, 0.12], [0.145, 0.27], [0.12, 0.34], [0, 0.38]], h.main, false, 20, 1, 0.8);
      b.box(0, 0.17, 0.112, 0.045, 0.28, 0.02, h.second); b.box(0, 0.24, 0.112, 0.16, 0.045, 0.02, h.second);
      b.ring(0, 0.09, 0, 0.115, 0.016, GOLD, true, PI / 2, PI * 2, 0, 0.8);
      for (const s of [-1, 1]) b.ball(s * 0.155, 0.31, 0, 0.066, STEEL, true);
      b.lathe([[0.1, 0.36], [0.105, 0.42], [0.112, 0.52], [0.1, 0.6], [0.05, 0.635], [0, 0.64]], h.metal, true, 20); // great helm
      b.box(0, 0.525, 0.105, 0.17, 0.016, 0.03, DARK); b.box(0, 0.49, 0.112, 0.018, 0.22, 0.016, GOLD, true);
      for (let i = 0; i < 6; i++) b.ball(0, 0.66 + Math.sin(i / 5 * PI) * 0.09, 0.09 - i * 0.05, 0.04, i % 2 ? h.second : h.main, false, 1.3, 1, 0.6);
      b.limb([-0.155, 0.3, 0], [-0.24, 0.17, 0.05], 0.048, 0.042, STEEL, true);
      b.push(-0.25, 0.16, 0.12, 0, -0.75); shield(b, h, 0.95); b.pop();
      b.pop();
      b.part = 'arm';
      b.limb([0, 0, 0], [0.09, -0.13, -0.02], 0.05, 0.042, STEEL, true);
      b.limb([0.09, -0.13, -0.02], [0.07, -0.13, 0.1], 0.042, 0.036, STEEL, true);
      b.limb([0.07, -0.21, -0.18], [0.07, 0.29, 0.86], 0.024, 0.012, h.second);
      b.add(new T.ConeGeometry(0.06, 0.09, 14), h.metal, true, b.at(0.07, -0.1, 0.1, 1, 1, 1, 1.12));
      b.limb([0.07, 0.29, 0.86], [0.07, 0.33, 0.95], 0.02, 0.003, STEEL, true, false);
      const pen = new T.Shape(); pen.moveTo(0, 0); pen.lineTo(0, 0.13); pen.lineTo(-0.3, 0.1); pen.lineTo(-0.2, 0.065); pen.lineTo(-0.3, 0.02);
      b.add(new T.ExtrudeGeometry(pen, { depth: 0.008, bevelEnabled: false }), h.main, false, b.at(0.066, 0.24, 0.8, 1, 1, 1, 0, -PI / 2, 0));
      return { pivot: [0.155, 0.97, -0.08], height: 1.42 };
    },
    // Bishop: cope, mitre and crozier.
    3(b, h) {
      base(b, h, 0.34);
      b.lathe([[0.25, 0.12], [0.235, 0.22], [0.2, 0.45], [0.16, 0.7]], WHITE);
      b.ring(0, 0.16, 0, 0.246, 0.018, GOLD, true);
      // cope: open at the front
      const cope = new T.LatheGeometry([[0.3, 0.14], [0.27, 0.3], [0.22, 0.6], [0.195, 0.8], [0.12, 0.93], [0.07, 0.95]].map(p => new T.Vector2(...p)), 28, 0.42, PI * 2 - 0.84);
      b.add(cope, h.main);
      b.add(cope.clone().scale(0.96, 1, 0.96), h.dark);
      for (const s of [-1, 1]) {
        b.limb([s * 0.125, 0.15, 0.275], [s * 0.09, 0.6, 0.2], 0.017, 0.017, GOLD, true);
        b.limb([s * 0.09, 0.6, 0.2], [s * 0.05, 0.92, 0.075], 0.017, 0.017, GOLD, true);
        b.box(s * 0.045, 0.45, 0.2, 0.045, 0.44, 0.014, h.second === WHITE ? h.main : h.second, false, -0.15);
      }
      b.ball(0, 0.8, 0.165, 0.032, 0xb0252f, true);
      b.lathe([[0.1, 0.9], [0.08, 0.96], [0.05, 0.99]], WHITE, false, 16);
      b.ball(0, 1.05, 0.01, 0.1, SKIN); face(b, 1.05, 0.098, 0.01);
      b.ball(0, 0.985, 0.06, 0.07, 0xe8e4dc, false, 1.1, 0.8);
      const mit = new T.Shape();
      mit.moveTo(-0.1, 0); mit.lineTo(0.1, 0); mit.quadraticCurveTo(0.175, 0.17, 0, 0.36); mit.quadraticCurveTo(-0.175, 0.17, -0.1, 0);
      for (const s of [1, -1]) {
        b.push(0, 1.1, s * 0.055 + 0.005, s * 0.1);
        b.add(new T.ExtrudeGeometry(mit, { depth: 0.035, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2 }), WHITE, false, b.at(0, 0, -0.018));
        b.box(0, 0.15, s * 0.037, 0.032, 0.27, 0.02, GOLD, true); b.box(0, 0.17, s * 0.037, 0.15, 0.032, 0.02, GOLD, true);
        b.pop();
      }
      b.add(new T.CylinderGeometry(0.113, 0.108, 0.05, 20), GOLD, true, b.at(0, 1.12, 0.005, 1, 1, 0.95));
      // left hand raised in blessing
      b.limb([-0.17, 0.83, 0.02], [-0.24, 0.72, 0.16], 0.065, 0.075, h.main);
      b.limb([-0.24, 0.72, 0.16], [-0.215, 0.87, 0.25], 0.065, 0.042, WHITE);
      b.ball(-0.21, 0.92, 0.26, 0.04, SKIN); b.limb([-0.205, 0.93, 0.26], [-0.2, 1.01, 0.265], 0.014, 0.012, SKIN);
      b.part = 'arm';
      b.limb([0, 0, 0], [0.08, -0.12, 0.11], 0.065, 0.072, h.main);
      b.limb([0.08, -0.12, 0.11], [0.08, -0.06, 0.21], 0.062, 0.045, WHITE);
      b.ball(0.08, -0.05, 0.24, 0.042, SKIN);
      b.limb([0.08, -0.7, 0.24], [0.08, 0.46, 0.24], 0.016, 0.016, GOLD, true);
      b.ball(0.08, 0.44, 0.24, 0.035, GOLD, true);
      b.ring(0.08 - 0.085, 0.5, 0.24, 0.085, 0.018, GOLD, true, 0, PI * 1.45, 0);
      b.ring(0.08 - 0.075, 0.5, 0.24, 0.042, 0.015, GOLD, true, 0, PI * 1.5, PI * 1.3);
      return { pivot: [0.17, 0.83, 0.02], height: 1.5 };
    },
    // Rook: castle tower.
    4(b, h) {
      base(b, h, 0.38);
      b.lathe([[0.33, 0.12], [0.315, 0.2], [0.27, 0.3], [0.255, 0.82], [0.27, 0.86], [0.325, 0.94], [0.325, 1.04], [0.25, 1.04], [0.25, 0.98], [0, 0.98]], STONE, false, 28);
      for (let r = 0; r < 5; r++) for (let i = 0; i < 9; i++) { // scattered darker ashlar
        const a = (i + (r % 2) * 0.5) / 9 * PI * 2 + 0.17;
        if ((i * 7 + r * 5) % 4 < 2) b.push(0, 0.35 + r * 0.105, 0, 0, a).box(0, 0, 0.258, 0.1, 0.06, 0.016, (i + r) % 3 ? STONE2 : 0xdcd5c4).pop();
      }
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * PI * 2 + PI / 8;
        b.push(0, 1.09, 0, 0, a).box(0, 0, 0.287, 0.13, 0.13, 0.075, STONE).box(0, 0.07, 0.287, 0.145, 0.02, 0.09, STONE2).pop();
        b.push(0, 0.885, 0, 0, a + PI / 8).box(0, 0, 0.29, 0.045, 0.08, 0.07, STONE2).pop();
      }
      // gate with portcullis
      b.box(0, 0.24, 0.285, 0.18, 0.24, 0.06, STONE2, false, -0.1); b.push(0, 0.35, 0.255, PI / 2).cyl(0, 0, 0, 0.09, 0.09, 0.05, STONE2, false, 20).pop();
      b.box(0, 0.23, 0.31, 0.12, 0.22, 0.03, DARK, false, -0.1); b.push(0, 0.34, 0.275, PI / 2).cyl(0, 0, 0, 0.06, 0.06, 0.04, DARK, false, 20).pop();
      for (const x of [-0.035, 0, 0.035]) b.box(x, 0.255, 0.322, 0.01, 0.24, 0.012, STEEL, true, -0.1);
      for (const y of [0.18, 0.25, 0.32]) b.box(0, y, 0.33 - (y - 0.18) * 0.1, 0.12, 0.01, 0.01, STEEL, true);
      for (const a of [PI / 2, -PI / 2, PI]) b.push(0, 0.62, 0, 0, a).box(0, 0, 0.255, 0.03, 0.15, 0.02, DARK).box(0, 0, 0.255, 0.08, 0.025, 0.02, DARK).pop();
      b.push(0, 0.66, 0.275).box(0, 0, 0, 0.17, 0.3, 0.016, h.main); // hanging banner
      b.push(0, 0.01, -0.01, 0, 0, 0, 0.62); shield(b, { ...h, main: h.main }, 1); b.pop();
      b.box(0, 0.155, 0, 0.2, 0.02, 0.03, GOLD, true).box(0, -0.155, 0.002, 0.17, 0.025, 0.018, h.second).pop();
      b.cyl(0, 0.98, 0, 0.19, 0.19, 0.14, STONE2, false, 20);
      b.cyl(0, 1.12, 0, 0.235, 0.0, 0.32, h.main, false, 20); b.ring(0, 1.125, 0, 0.232, 0.014, h.second);
      b.part = 'arm'; // flag, pivoting on its pole
      b.limb([0, -0.05, 0], [0, 0.3, 0], 0.011, 0.011, WOOD); b.ball(0, 0.31, 0, 0.024, GOLD, true);
      const f = new T.Shape(); f.moveTo(0, 0.28); f.lineTo(0.27, 0.24); f.lineTo(0.19, 0.19); f.lineTo(0.27, 0.13); f.lineTo(0, 0.11);
      b.add(new T.ExtrudeGeometry(f, { depth: 0.01, bevelEnabled: false }), h.main);
      b.box(0.08, 0.195, 0.005, 0.04, 0.15, 0.018, h.second);
      return { pivot: [0, 1.42, 0], height: 1.6, flag: true };
    },
    // Queen: gown, veil, crown and sceptre.
    5(b, h) {
      base(b, h, 0.36);
      b.lathe([[0.32, 0.12], [0.3, 0.17], [0.235, 0.36], [0.16, 0.6], [0.108, 0.78], [0.125, 0.88], [0.142, 0.96], [0.12, 1.04], [0.05, 1.08], [0, 1.08]], h.main, false, 32);
      b.ring(0, 0.15, 0, 0.313, 0.02, h.second); b.ring(0, 0.195, 0, 0.293, 0.009, GOLD, true);
      for (let i = 0; i < 9; i++) { const a = (i + 0.5) / 9 * PI * 2; b.push(0, 0, 0, 0, a).limb([0, 0.18, 0.293], [0, 0.6, 0.152], 0.017, 0.006, h.dark, false, false).pop(); }
      b.push(0, 0, 0); b.box(0, 0.44, 0.214, 0.09, 0.56, 0.02, h.second, false, -0.35); b.pop();
      b.ring(0, 0.775, 0, 0.112, 0.018, GOLD, true); b.limb([0, 0.77, 0.12], [0, 0.55, 0.2], 0.014, 0.011, GOLD, true); b.ball(0, 0.54, 0.205, 0.022, GOLD, true);
      b.ball(0, 1.05, 0.03, 0.075, SKIN, false, 0.6); b.ring(0, 1.045, 0.02, 0.078, 0.012, GOLD, true, PI / 2 + 0.25);
      b.cyl(0, 1.06, 0.005, 0.042, 0.038, 0.09, SKIN);
      b.ball(0, 1.2, 0.01, 0.094, SKIN, false, 1.1); face(b, 1.2, 0.092, 0.012); b.ball(0, 1.165, 0.104, 0.018, 0xb5353a, false, 0.6);
      const hair = h.charge === 'saltire' ? 0x1d1719 : h.charge === 'chevron' ? 0xd9a441 : h.charge === 'cross' ? 0x9c3d1a : 0x4f2d18;
      b.ball(0, 1.225, -0.022, 0.108, hair, false, 1.05);
      for (const s of [-1, 1]) { b.ball(s * 0.09, 1.17, 0.015, 0.042, hair, false, 1.5); for (let i = 0; i < 5; i++) b.ball(s * 0.095, 1.09 - i * 0.055, 0.05 + i * 0.016, 0.027, hair); }
      const veil = new T.LatheGeometry([[0.24, 0.42], [0.18, 0.75], [0.135, 1.1], [0.118, 1.28]].map(p => new T.Vector2(...p)), 18, PI * 0.62, PI * 0.76);
      b.add(veil, WHITE); b.add(veil.clone().scale(0.97, 1, 0.97), 0xe2d9c8);
      crown(b, 1.28, 0.088, 8, h.main);
      b.limb([-0.13, 0.98, 0], [-0.2, 0.84, 0.06], 0.045, 0.045, h.main); b.limb([-0.2, 0.84, 0.06], [-0.06, 0.8, 0.155], 0.05, 0.034, h.second);
      b.ball(-0.04, 0.8, 0.165, 0.03, SKIN);
      b.part = 'arm';
      b.limb([0, 0, 0], [0.1, -0.1, 0.07], 0.045, 0.045, h.main); b.limb([0.1, -0.1, 0.07], [0.12, 0.02, 0.18], 0.05, 0.032, h.second);
      b.ball(0.12, 0.045, 0.19, 0.031, SKIN);
      b.limb([0.12, -0.12, 0.17], [0.12, 0.3, 0.22], 0.013, 0.013, GOLD, true);
      b.ball(0.12, 0.35, 0.226, 0.05, 0x6fd6e8, true); b.ring(0.12, 0.35, 0.226, 0.053, 0.009, GOLD, true); b.ring(0.12, 0.35, 0.226, 0.053, 0.009, GOLD, true, 0);
      return { pivot: [0.13, 0.98, 0], height: 1.52 };
    },
    // King: ermine mantle, beard, crown, orb and greatsword.
    6(b, h) {
      base(b, h, 0.38);
      for (const s of [-1, 1]) b.ball(s * 0.09, 0.15, 0.2, 0.06, LEATHER, false, 0.7, 1.5);
      b.lathe([[0.235, 0.15], [0.225, 0.35], [0.185, 0.62], [0.155, 0.75], [0.185, 0.95], [0.16, 1.07], [0.06, 1.12], [0, 1.12]], h.main, false, 28, 1, 0.88);
      b.box(0, 0.45, 0.185, 0.08, 0.6, 0.02, h.second, false, -0.12); b.ring(0, 0.17, 0, 0.233, 0.024, WHITE, false, PI / 2, PI * 2, 0, 0.88);
      b.ring(0, 0.75, 0, 0.16, 0.024, LEATHER, false, PI / 2, PI * 2, 0, 0.88); b.box(0, 0.75, 0.155, 0.07, 0.06, 0.02, GOLD, true);
      const cape = new T.LatheGeometry([[0.34, 0.13], [0.3, 0.4], [0.25, 0.8], [0.22, 1.02]].map(p => new T.Vector2(...p)), 24, PI * 0.5, PI);
      b.add(cape, h.dark); b.add(cape.clone().scale(0.97, 1, 0.97), h.second);
      const hem = new T.TorusGeometry(0.335, 0.026, 8, 24, PI); b.add(hem, WHITE, false, b.at(0, 0.145, 0, 1, 1, 1, -PI / 2, 0, 0));
      b.lathe([[0.245, 0.95], [0.255, 0.985], [0.2, 1.07], [0.11, 1.13], [0.06, 1.13]], WHITE, false, 28, 1, 0.92);
      for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; b.ball(Math.sin(a) * 0.235, 1.015 + (i % 2) * 0.03, Math.cos(a) * 0.212, 0.015, DARK, false, 1.7); }
      b.ball(0, 1.24, 0.01, 0.104, SKIN, false, 1.1); face(b, 1.25, 0.1, 0.012);
      const hair = h.charge === 'saltire' ? 0x8a8a92 : h.charge === 'bend' ? 0x6b3a1c : h.charge === 'chevron' ? 0xc9943a : 0xe7e2d8;
      b.ball(0, 1.25, -0.03, 0.114, hair, false, 1.1);
      b.ball(0, 1.165, 0.075, 0.072, hair, false, 1.3, 0.7); b.cyl(0, 1.02, 0.1, 0.012, 0.05, 0.12, hair);
      for (const s of [-1, 1]) b.ball(s * 0.034, 1.205, 0.112, 0.024, hair, false, 0.6, 0.7, 1.5);
      crown(b, 1.32, 0.112, 8, 0xa51f2b);
      b.ring(0, 1.36, 0, 0.11, 0.012, GOLD, true, 0, PI); b.push(0, 0, 0, 0, PI / 2).ring(0, 1.36, 0, 0.11, 0.012, GOLD, true, 0, PI).pop();
      b.ball(0, 1.485, 0, 0.026, GOLD, true); b.box(0, 1.54, 0, 0.018, 0.08, 0.018, GOLD, true); b.box(0, 1.545, 0, 0.055, 0.018, 0.018, GOLD, true);
      b.limb([-0.19, 0.99, 0], [-0.27, 0.82, 0.07], 0.062, 0.062, h.main); b.limb([-0.27, 0.82, 0.07], [-0.18, 0.84, 0.22], 0.062, 0.05, h.main);
      b.ball(-0.17, 0.85, 0.24, 0.04, SKIN); b.ball(-0.17, 0.92, 0.25, 0.058, GOLD, true); b.box(-0.17, 1.005, 0.25, 0.014, 0.06, 0.014, GOLD, true); b.box(-0.17, 1.01, 0.25, 0.045, 0.014, 0.014, GOLD, true);
      b.part = 'arm';
      b.limb([0, 0, 0], [0.09, -0.16, 0.06], 0.062, 0.062, h.main); b.limb([0.09, -0.16, 0.06], [0.07, -0.12, 0.22], 0.062, 0.048, h.main);
      b.ball(0.07, -0.11, 0.25, 0.042, LEATHER);
      b.limb([0.07, -0.18, 0.25], [0.07, -0.01, 0.25], 0.016, 0.016, LEATHER); b.ball(0.07, -0.2, 0.25, 0.03, GOLD, true);
      b.box(0.07, 0, 0.25, 0.2, 0.03, 0.035, GOLD, true); b.box(0.07, 0.29, 0.25, 0.052, 0.56, 0.016, STEEL, true);
      b.add(new T.ConeGeometry(0.037, 0.09, 4), STEEL, true, b.at(0.07, 0.615, 0.25, 1, 1, 0.3, 0, PI / 4, 0)); b.box(0.07, 0.27, 0.25, 0.012, 0.46, 0.022, 0x8d95a3, true);
      return { pivot: [0.19, 0.99, 0], height: 1.6 };
    }
  };

  const cache = {};
  function model(house, type) {
    const k = house * 8 + type;
    if (!cache[k]) {
      const b = new Builder(), info = MAKE[type](b, HOUSES[house]);
      cache[k] = { geo: b.build(), ...info };
    }
    return cache[k];
  }

  /* One matte and one metal material per house. When a house falls, stone spreads
   * outward from its king: uStone is the radius already petrified. */
  const materials = HOUSES.map(() => {
    const u = { uStone: { value: 0 }, uFrom: { value: new T.Vector3() } };
    const make = metal => {
      const m = new T.MeshStandardMaterial({ vertexColors: true, metalness: metal ? 0.85 : 0, roughness: metal ? 0.32 : 0.72, side: metal ? T.FrontSide : T.DoubleSide });
      m.onBeforeCompile = s => {
        Object.assign(s.uniforms, u);
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;')
          .replace('#include <project_vertex>', '#include <project_vertex>\nvW = (modelMatrix * vec4(transformed, 1.)).xyz;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform float uStone; uniform vec3 uFrom; float stoneK;')
          .replace('#include <color_fragment>', `#include <color_fragment>
            stoneK = smoothstep(0., .5, uStone - distance(vW, uFrom));
            float grey = dot(diffuseColor.rgb, vec3(.3, .55, .15));
            float grain = fract(sin(dot(floor(vW * 45.), vec3(12.9, 78.2, 37.7))) * 43758.5);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.27, .27, .26) + grey * .2 + grain * .06, stoneK);`)
          .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1. - stoneK;')
          .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .95, stoneK);');
      };
      return m;
    };
    return { matte: make(false), metal: make(true), u };
  });

  const FACING = [PI, PI / 2, 0, -PI / 2];

  function create(house, type) {
    const md = model(house, type), root = new T.Group(), body = new T.Group(), arm = new T.Group();
    const mesh = (key, parent) => {
      if (!md.geo[key]) return;
      const m = new T.Mesh(md.geo[key], materials[house][key.endsWith('Metal') ? 'metal' : 'matte']);
      m.castShadow = m.receiveShadow = true;
      parent.add(m);
    };
    mesh('bodyMatte', body); mesh('bodyMetal', body); mesh('armMatte', arm); mesh('armMetal', arm);
    arm.position.set(...md.pivot);
    body.add(arm); root.add(body);
    root.rotation.y = FACING[house];
    return { root, body, arm, house, type, height: md.height, flag: !!md.flag, phase: Math.random() * 6.3 };
  }

  return { HOUSES, FACING, create, materials };
})();
