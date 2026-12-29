/* The 3D tournament field: board, scenery, camera, highlights and animation. */
const World = (() => {
  'use strict';
  const T = THREE, PI = Math.PI, H = Pieces.HOUSES;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let renderer, scene, camera, canvas, sun, glow;
  const pieces = new Map();          // square -> piece
  const cb = { square() {}, hover() {} };
  let E = null, pace = 1, skipping = false, busy = Promise.resolve(), active = -1, now = 0;

  const pos = s => new T.Vector3(E.colOf(s) - 5.5, 0, 5.5 - E.rowOf(s));
  const lerp = (a, b, k) => a + (b - a) * k;
  const EASE = { io: k => k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) * (1 - k), out: k => 1 - (1 - k) ** 3, in: k => k * k * k, line: k => k };

  /* ---- tweens ---- */
  const tweens = new Set();
  function tween(ms, fn, ease = 'io') {
    if (skipping || ms <= 0) { fn(1); return Promise.resolve(); }
    return new Promise(done => tweens.add({ t: 0, ms: ms / pace, fn, ease: EASE[ease], done }));
  }
  const wait = ms => tween(ms, () => {});
  function runTweens(dt) {
    for (const w of [...tweens]) {
      w.t += dt;
      const k = Math.min(1, w.t / w.ms);
      w.fn(w.ease(k));
      if (k === 1) { tweens.delete(w); w.done(); }
    }
  }

  /* ---- textures ---- */
  function canvasTexture(w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
    return t;
  }
  const FRAME = 0.9, SPAN = 12 + FRAME * 2;
  function boardTexture() {
    return canvasTexture(2048, 2048, (g, W) => {
      const u = W / SPAN, f = FRAME * u;
      g.fillStyle = '#1c3578'; g.fillRect(0, 0, W, W);
      for (let side = 0; side < 4; side++) { // drawn from each player's own seat
        g.save(); g.translate(W / 2, W / 2); g.rotate(side * PI / 2); g.translate(-W / 2, -W / 2);
        const y = W - f, h = H[side];
        g.fillStyle = h.css; g.fillRect(f + 2 * u, y + f * 0.12, 8 * u, f * 0.76);
        g.strokeStyle = '#e2b13c'; g.lineWidth = 5; g.strokeRect(f + 2 * u, y + f * 0.12, 8 * u, f * 0.76);
        g.strokeStyle = '#e2b13c'; g.lineWidth = 4; // vine scroll
        for (const x0 of [f * 0.6, f + 10.15 * u]) {
          g.beginPath();
          for (let i = 0; i <= 60; i++) { const x = x0 + i / 60 * 2.0 * u, yy = y + f / 2 + Math.sin(i / 60 * PI * 4) * f * 0.2; i ? g.lineTo(x, yy) : g.moveTo(x, yy); }
          g.stroke(); g.fillStyle = '#e2b13c';
          for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(x0 + (i + 0.5) / 4 * 2 * u, y + f / 2, 9, 0, 7); g.fill(); }
        }
        g.fillStyle = side === 2 ? '#2b2110' : '#fff6dc'; g.font = `600 ${f * 0.5}px Grenze, Georgia, serif`;
        g.textAlign = 'center'; g.textBaseline = 'middle';
        for (let i = 2; i < 10; i++) {
          const label = side === 0 ? 'abcdefghijkl'[i] : side === 1 ? 12 - i : side === 2 ? 'abcdefghijkl'[11 - i] : i + 1;
          g.fillText(label, f + (i + 0.5) * u, y + f * 0.53);
        }
        g.restore();
      }
      g.fillStyle = '#e2b13c'; g.fillRect(f - 9, f - 9, 12 * u + 18, 12 * u + 18);
      let seed = 3; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
      for (let r = 0; r < 12; r++) for (let c = 0; c < 12; c++) {
        const light = (r + c) % 2 === 1, x = f + c * u, y = f + (11 - r) * u, j = (rnd() - 0.5) * 9;
        const b = light ? [222, 212, 190] : [122, 134, 128];
        g.save(); g.beginPath(); g.rect(x, y, u, u); g.clip();
        g.fillStyle = `rgb(${b.map(v => Math.round(v + j))})`; g.fillRect(x, y, u, u);
        for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(${rnd() > 0.5 ? '255,250,235' : '40,38,40'},${rnd() * 0.07})`; g.beginPath(); g.ellipse(x + rnd() * u, y + rnd() * u, rnd() * 16, rnd() * 7, rnd() * 3, 0, 7); g.fill(); }
        g.strokeStyle = light ? 'rgba(110,95,70,.16)' : 'rgba(225,235,225,.14)'; g.lineWidth = 1.6;
        g.beginPath(); let vx = x + rnd() * u, vy = y; g.moveTo(vx, vy);
        for (let i = 0; i < 7; i++) { vx += (rnd() - 0.5) * 60; vy += u / 6; g.lineTo(vx, vy); } g.stroke();
        g.strokeStyle = 'rgba(30,28,30,.3)'; g.lineWidth = 3; g.strokeRect(x, y, u, u);
        g.restore();
      }
    });
  }
  function meadowTexture() {
    const t = canvasTexture(1024, 1024, (g, W) => {
      g.fillStyle = '#6d9a45'; g.fillRect(0, 0, W, W);
      for (let i = 0; i < 9000; i++) { g.fillStyle = `hsla(${80 + Math.random() * 25},${35 + Math.random() * 20}%,${30 + Math.random() * 25}%,.35)`; g.fillRect(Math.random() * W, Math.random() * W, 2, 3 + Math.random() * 7); }
      for (let i = 0; i < 260; i++) { g.fillStyle = ['#f4efe2', '#e9c93c', '#d2483c', '#6d7fd6'][i % 4]; g.beginPath(); g.arc(Math.random() * W, Math.random() * W, 2.4, 0, 7); g.fill(); }
    });
    t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(14, 14);
    return t;
  }

  /* ---- scenery ---- */
  const pennants = [];
  function pennant(colour, w, h) {
    const g = new T.PlaneGeometry(w, h, 10, 1); g.translate(w / 2, 0, 0);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) * (1 - p.getX(i) / w * 0.9)); // taper to a point
    const m = new T.Mesh(g, new T.MeshLambertMaterial({ color: colour, side: T.DoubleSide }));
    pennants.push({ p, w, phase: Math.random() * 6 });
    return m;
  }
  const lam = c => new T.MeshLambertMaterial({ color: c });
  function mesh(geo, mat, x, y, z, parent = scene, shadow = false) {
    const m = new T.Mesh(geo, mat.isMaterial ? mat : lam(mat));
    m.position.set(x, y, z); m.castShadow = shadow; parent.add(m);
    return m;
  }
  function tent(house, x, z) {
    const g = new T.Group(), n = 16, h = H[house];
    const stripes = (r1, r2, y0, y1) => {
      const v = [], c = [], A = new T.Color(h.main), B = new T.Color(h.second);
      for (let i = 0; i < n; i++) {
        const a = i / n * PI * 2, b = (i + 1) / n * PI * 2, P = (r, y, t) => [Math.sin(t) * r, y, Math.cos(t) * r];
        v.push(...P(r1, y0, a), ...P(r1, y0, b), ...P(r2, y1, b), ...P(r1, y0, a), ...P(r2, y1, b), ...P(r2, y1, a));
        for (let k = 0; k < 6; k++) { const q = i % 2 ? A : B; c.push(q.r, q.g, q.b); }
      }
      const o = new T.BufferGeometry();
      o.setAttribute('position', new T.Float32BufferAttribute(v, 3)); o.setAttribute('color', new T.Float32BufferAttribute(c, 3)); o.computeVertexNormals();
      const m = new T.Mesh(o, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })); m.castShadow = true; g.add(m);
    };
    stripes(1.75, 1.6, 0, 1.5); stripes(1.85, 0.03, 1.45, 3.3);
    const val = new T.Mesh(new T.CylinderGeometry(1.87, 1.87, 0.2, 32, 1, true), new T.MeshLambertMaterial({ color: 0xe2b13c, side: T.DoubleSide })); val.position.y = 1.42; g.add(val);
    mesh(new T.CylinderGeometry(0.035, 0.035, 1.3, 6), 0x7a5230, 0, 3.8, 0, g);
    const f = pennant(h.main, 1.3, 0.45); f.position.set(0, 4.2, 0); g.add(f);
    g.position.set(x, -0.6, z); scene.add(g);
  }
  function castle(x, z, s) {
    const g = new T.Group(), wall = 0xf0eadc, roof = 0x35549f;
    const tower = (tx, tz, r, h) => {
      mesh(new T.CylinderGeometry(r, r * 1.08, h, 14), wall, tx, h / 2, tz, g);
      mesh(new T.CylinderGeometry(r * 1.2, r * 1.05, 0.9, 14), wall, tx, h + 0.3, tz, g);
      mesh(new T.ConeGeometry(r * 1.25, r * 2.7, 14), roof, tx, h + 0.75 + r * 1.35, tz, g);
      mesh(new T.SphereGeometry(0.2, 6, 6), 0xe2b13c, tx, h + 0.8 + r * 2.7, tz, g);
      for (let i = 0; i < 3; i++) mesh(new T.BoxGeometry(0.28, 0.8, 0.1), 0x4b4a55, tx, h * (0.35 + i * 0.2), tz + r * 1.05, g);
    };
    tower(-7, 2, 1.7, 8); tower(7, 2, 1.7, 8); tower(-3.2, 0, 1.6, 12); tower(3.4, -1, 2, 15); tower(0, 2.5, 1.2, 10); tower(-9.5, -3, 1.4, 7); tower(9.8, -3, 1.4, 9);
    mesh(new T.BoxGeometry(14, 5.5, 2), wall, 0, 2.75, 2, g); mesh(new T.BoxGeometry(8, 9, 5), wall, 0, 4.5, -1.5, g);
    for (let i = 0; i < 12; i++) mesh(new T.BoxGeometry(0.6, 0.7, 2.1), wall, -6 + i * 1.1, 5.8, 2, g);
    mesh(new T.BoxGeometry(2, 3, 0.2), 0x4b3626, 0, 1.5, 3.05, g);
    g.position.set(x, 1.5, z); g.scale.setScalar(s); g.lookAt(0, 1.5, 0); scene.add(g);
  }
  function scenery() {
    const sky = new T.Mesh(new T.SphereGeometry(180, 32, 20), new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec3 d;
        void main(){ vec3 n = normalize(d); float h = clamp(n.y, 0., 1.);
          vec3 c = mix(vec3(.80,.89,.95), vec3(.30,.52,.86), smoothstep(0., .22, h));
          c = mix(c, vec3(.07,.16,.50), smoothstep(.15, .62, h));
          vec2 p = vec2(atan(n.z, n.x) * 9., n.y * 16.); vec2 q = fract(p) - .5; float id = fract(sin(dot(floor(p), vec2(12.98, 78.23))) * 43758.5);
          float a = atan(q.y, q.x); float r = length(q) * (1.6 + .7 * cos(a * 5.));
          c = mix(c, vec3(.95,.76,.28), step(.45, id) * smoothstep(.17, .13, r) * smoothstep(.3, .5, h));
          gl_FragColor = vec4(c, 1.); }` }));
    scene.add(sky);
    const ground = mesh(new T.CircleGeometry(170, 48), new T.MeshLambertMaterial({ map: meadowTexture() }), 0, -0.6, 0);
    ground.rotation.x = -PI / 2; ground.receiveShadow = true;
    // trodden lists around the dais
    const path = mesh(new T.RingGeometry(6, 10.6, 64), new T.MeshLambertMaterial({ color: 0xc9b182 }), 0, -0.585, 0); path.rotation.x = -PI / 2; path.receiveShadow = true;
    // dais
    const stone = new T.MeshLambertMaterial({ color: 0xcfc6b2 }), trim = new T.MeshStandardMaterial({ color: 0xe2b13c, metalness: 0.7, roughness: 0.35 });
    const slab = (w, y, h, m) => { const b = mesh(new T.BoxGeometry(w, h, w), m, 0, y, 0, scene, true); b.receiveShadow = true; };
    slab(SPAN + 1.3, -0.5, 0.2, stone); slab(SPAN + 0.6, -0.32, 0.2, stone); slab(SPAN + 0.1, -0.17, 0.12, trim); slab(SPAN, -0.12, 0.2, lam(0x1c3578));
    const top = mesh(new T.PlaneGeometry(SPAN, SPAN), new T.MeshStandardMaterial({ map: boardTexture(), roughness: 0.62, metalness: 0 }), 0, 0, 0);
    top.rotation.x = -PI / 2; top.receiveShadow = true;
    [[0, 1, 1], [1, -1, 1], [2, -1, -1], [3, 1, -1]].forEach(([p, x, z]) => tent(p, x * 11.2, z * 11.2));
    for (let i = 0; i < 26; i++) { // far hills
      const a = i / 26 * PI * 2 + Math.random() * 0.2, r = 85 + Math.random() * 45;
      const m = mesh(new T.SphereGeometry(1, 20, 10), new T.Color().setHSL(0.25 + Math.random() * 0.06, 0.34, 0.4 + Math.random() * 0.1), Math.cos(a) * r, -3, Math.sin(a) * r);
      m.scale.set(24 + Math.random() * 16, 7 + Math.random() * 11, 24);
    }
    castle(-16, -62, 1.25); castle(64, 14, 0.85); castle(-22, 66, 0.9); castle(-66, 6, 0.8);
    // trees
    const spots = [];
    while (spots.length < 170) { const a = Math.random() * PI * 2, r = 19 + Math.random() ** 0.8 * 50; if (Math.random() < 0.9) spots.push([Math.cos(a) * r, Math.sin(a) * r, 0.8 + Math.random() * 0.9]); }
    const o = new T.Object3D(), inst = (geo, list, y, col) => {
      const im = new T.InstancedMesh(geo, new T.MeshLambertMaterial(), list.length);
      list.forEach(([x, z, s], i) => { o.position.set(x, -0.6 + y * s, z); o.scale.setScalar(s); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, col()); });
      scene.add(im);
    };
    const round = spots.filter((_, i) => i % 5 < 3), tall = spots.filter((_, i) => i % 5 >= 3);
    inst(new T.CylinderGeometry(0.12, 0.17, 1.4, 6), spots, 0.7, () => new T.Color(0x6b4a2c));
    inst(new T.IcosahedronGeometry(1.05, 1), round, 1.9, () => new T.Color().setHSL(0.24 + Math.random() * 0.08, 0.42, 0.3 + Math.random() * 0.1));
    inst(new T.ConeGeometry(0.62, 3.6, 8), tall, 2.3, () => new T.Color().setHSL(0.33, 0.34, 0.24 + Math.random() * 0.05));
  }

  /* ---- shards and dust ---- */
  const MAX = 420, bits = []; let shards, cursor = 0; const dummy = new T.Object3D();
  function burst(at, colours, n, power = 1, up = 1, size = 1) {
    if (skipping || calm) return;
    for (let i = 0; i < n; i++) {
      const b = bits[cursor], a = Math.random() * PI * 2, s = Math.random() * 1.9 * power;
      b.life = b.full = 0.7 + Math.random() * 0.7; b.size = (0.03 + Math.random() * 0.06) * size;
      b.p.set(at.x + (Math.random() - 0.5) * 0.3, (at.y || 0) + 0.1 + Math.random() * 0.8 * up, at.z + (Math.random() - 0.5) * 0.3);
      b.v.set(Math.cos(a) * s, (1 + Math.random() * 2.6) * up, Math.sin(a) * s); b.spin = Math.random() * 12;
      shards.setColorAt(cursor, new T.Color(colours[i % colours.length]));
      cursor = (cursor + 1) % MAX;
    }
    shards.instanceColor.needsUpdate = true;
  }
  function stepShards(dt) {
    for (let i = 0; i < MAX; i++) {
      const b = bits[i];
      if (b.life > 0) {
        b.life -= dt; b.v.y -= 7 * dt; b.p.addScaledVector(b.v, dt);
        if (b.p.y < 0.03) { b.p.y = 0.03; b.v.y *= -0.35; b.v.x *= 0.7; b.v.z *= 0.7; }
        dummy.position.copy(b.p); dummy.rotation.set(b.life * b.spin, b.life * b.spin * 0.7, 0);
        dummy.scale.setScalar(Math.max(0, b.size * Math.min(1, b.life / b.full * 2)));
      } else dummy.scale.setScalar(0);
      dummy.updateMatrix(); shards.setMatrixAt(i, dummy.matrix);
    }
    shards.instanceMatrix.needsUpdate = true;
  }

  /* ---- highlights ---- */
  const marks = {};
  function flat(geo, color, opacity, y, add) {
    geo.rotateX(-PI / 2);
    const m = new T.Mesh(geo, new T.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, blending: add ? T.AdditiveBlending : T.NormalBlending }));
    m.position.y = y; m.visible = false; m.renderOrder = 2; scene.add(m);
    return m;
  }
  function makeMarks() {
    marks.dots = Array.from({ length: 70 }, () => flat(new T.CircleGeometry(0.17, 24), 0x123c9c, 0.8, 0.012));
    marks.takes = Array.from({ length: 24 }, () => flat(new T.RingGeometry(0.4, 0.49, 32), 0xd3201a, 0.95, 0.014));
    marks.last = [0, 1].map(() => flat(new T.PlaneGeometry(0.98, 0.98), 0xf0b429, 0.42, 0.006));
    marks.select = flat(new T.RingGeometry(0.4, 0.49, 40), 0xffd34d, 1, 0.015);
    marks.hover = flat(new T.RingGeometry(0.62, 0.69, 4, 1, PI / 4), 0xffffff, 0.9, 0.018);
    marks.check = [0, 1, 2, 3].map(() => flat(new T.CircleGeometry(0.5, 32), 0xe8140c, 0.6, 0.009));
  }
  const put = (m, s) => { m.visible = !!s; if (s) { const p = pos(s); m.position.x = p.x; m.position.z = p.z; } };
  function showMoves(from, quiet = [], takes = []) {
    put(marks.select, from);
    marks.dots.forEach((m, i) => put(m, quiet[i])); marks.takes.forEach((m, i) => put(m, takes[i]));
  }
  const showLast = (a, z) => { put(marks.last[0], a); put(marks.last[1], z); };
  const showChecks = list => marks.check.forEach((m, i) => put(m, list[i]));
  const showCursor = s => put(marks.hover, s);

  /* ---- pieces ---- */
  function addPiece(s, x) {
    const p = Pieces.create(x >> 3, x & 7);
    p.root.position.copy(pos(s)); scene.add(p.root); pieces.set(s, p);
    return p;
  }
  function setPosition(game) {
    for (const p of pieces.values()) scene.remove(p.root);
    pieces.clear();
    for (let s = 0; s < 256; s++) if (game.board[s] && game.board[s] !== E.OFF) addPiece(s, game.board[s]);
    game.alive.forEach((a, i) => Pieces.materials[i].u.uStone.value = a ? 0 : 99);
  }
  async function muster() { // opening: ranks drop into place around the board
    if (calm) return;
    const jobs = [];
    for (const [, p] of pieces) {
      const d = p.house * 160 + (p.type === 1 ? 260 : 0) + Math.random() * 160;
      p.root.scale.setScalar(0.001);
      jobs.push(wait(d).then(() => tween(480, k => { p.root.scale.setScalar(Math.max(0.001, k)); p.root.position.y = (1 - k) * 2.2; }, 'out')));
    }
    await Promise.all(jobs);
    for (const [, p] of pieces) { p.root.scale.setScalar(1); p.root.position.y = 0; }
  }

  const UP = new T.Vector3(0, 1, 0);
  function turnTo(p, angle, ms) {
    const a = p.root.rotation.y; let d = (angle - a) % (PI * 2);
    if (d > PI) d -= PI * 2; if (d < -PI) d += PI * 2;
    return Math.abs(d) < 0.01 || p.type === 4 ? Promise.resolve() : tween(ms, k => p.root.rotation.y = a + d * k);
  }
  async function travel(p, to) { // each rank has its own gait
    const a = p.root.position.clone(), d = a.distanceTo(to), t = p.type;
    if (d < 0.01) return;
    const go = (ms, extra, ease) => tween(ms, k => { p.root.position.lerpVectors(a, to, k); extra(k); }, ease);
    if (t === 2) {
      Sound.play('hoof');
      const h = Math.min(1.75, d * 0.75);
      await go(260 + d * 170, k => { p.root.position.y = Math.sin(k * PI) * h; p.body.rotation.x = -Math.cos(k * PI) * 0.35 * Math.min(1, k * 8, (1 - k) * 8); });
      Sound.play('step'); if (h > 0.9) burst(to, [0xd8c9a4, 0xb8a988], 10, 0.8, 0.25);
    } else if (t === 4) {
      Sound.play('grind');
      await go(320 + d * 130, k => { p.body.rotation.z = Math.sin(k * d * 14) * 0.02; if (Math.random() < 0.3) burst(p.root.position, [0xd8c9a4], 1, 0.6, 0.15); });
    } else if (t === 3 || t === 5) {
      Sound.play('step');
      await go(300 + d * 120, k => { p.root.position.y = Math.sin(k * PI) * 0.1; p.body.rotation.x = Math.sin(k * PI) * 0.14; });
    } else {
      const steps = Math.max(2, Math.round(d * 2)); let last = -1;
      await go(200 + d * 260, k => {
        const s = k * steps; p.root.position.y = Math.abs(Math.sin(s * PI)) * 0.09; p.body.rotation.z = Math.sin(s * PI) * 0.08;
        if (Math.floor(s) !== last && k < 1) { last = Math.floor(s); Sound.play('step'); }
      }, 'line');
    }
    p.root.position.copy(to); p.body.rotation.set(0, 0, 0);
  }

  const colours = p => stoneHouse(p.house) ? [0x8b8880, 0x6d6b66, 0xa5a29a] : [H[p.house].main, H[p.house].second, H[p.house].dark, 0xc4cad4];
  const stoneHouse = i => Pieces.materials[i].u.uStone.value > 0;
  async function die(p, dir, how) {
    p.busy = true;
    const q0 = p.root.quaternion.clone(), at = p.root.position.clone(), axis = new T.Vector3().crossVectors(UP, dir).normalize(), q = new T.Quaternion();
    Sound.play('fall');
    if (how === 'lift') await tween(520, k => { p.root.position.y = k * 0.8; p.root.rotation.y += 0.25 * k; });
    if (how === 'lift' || how === 'crush' || stoneHouse(p.house)) {
      burst(p.root.position, colours(p), 46, how === 'crush' ? 1.5 : 1.1);
      await tween(160, k => p.root.scale.set(1 + k * 0.2, Math.max(0.02, 1 - k), 1 + k * 0.2), 'in');
    } else {
      burst(at, colours(p), 16, 0.8);
      await tween(420, k => {
        q.setFromAxisAngle(axis, k * PI / 2); p.root.quaternion.multiplyQuaternions(q, q0);
        p.root.position.set(at.x + dir.x * k * 0.35, Math.sin(k * PI) * 0.15 + k * 0.12, at.z + dir.z * k * 0.35);
      }, 'in');
      burst(p.root.position, [...colours(p), 0xd8c9a4], 26, 1, 0.35);
      await tween(260, k => { p.root.scale.setScalar(Math.max(0.01, 1 - k)); });
    }
    scene.remove(p.root);
  }
  async function bolt(from, to, colour, ms, arc) {
    glow.material.color.set(colour); glow.visible = true;
    await tween(ms, k => { glow.position.lerpVectors(from, to, k); glow.position.y += Math.sin(k * PI) * arc; if (arc < 1 && Math.random() < 0.6) burst(glow.position, [colour], 1, 0.3, 0.1, 0.8); }, arc < 1 ? 'in' : 'line');
    glow.visible = false;
  }
  async function pillar(at, colour) {
    const m = new T.Mesh(new T.CylinderGeometry(0.42, 0.42, 9, 24, 1, true), new T.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending }));
    m.position.set(at.x, 4.5, at.z); scene.add(m);
    await tween(620, k => { m.material.opacity = Math.sin(k * PI) * 0.55; m.scale.x = m.scale.z = 1.2 - k * 0.7; });
    scene.remove(m); m.geometry.dispose(); m.material.dispose();
  }

  async function attack(p, victim, target) {
    const v = victim.root.position.clone(), from = p.root.position.clone();
    const dir = v.clone().sub(from).setY(0).normalize(), t = p.type, arm = p.arm, z0 = arm.position.z;
    p.busy = true;
    const tip = () => { const w = new T.Vector3(); arm.getWorldPosition(w); w.y += 0.45; return w; };
    if (t === 3) { // the caster calls down a pillar of magic
      Sound.play('spell');
      await tween(320, k => { arm.rotation.x = -0.5 * k; p.body.rotation.x = -0.08 * k; });
      await bolt(tip(), v.clone().setY(1), H[p.house].magic, 240, 0.4);
      await Promise.all([pillar(v, H[p.house].magic), wait(230).then(() => die(victim, dir, 'crush'))]);
      await tween(180, k => { arm.rotation.x = -0.5 * (1 - k); p.body.rotation.x = -0.08 * (1 - k); });
    } else if (t === 5) { // the queen's sceptre lifts and shatters
      Sound.play('spell');
      await tween(280, k => { arm.rotation.x = -0.7 * k; });
      await bolt(tip(), v.clone().setY(0.8), H[p.house].magic, 260, 0.3);
      await die(victim, dir, 'lift');
      await tween(180, k => { arm.rotation.x = -0.7 * (1 - k); });
    } else if (t === 4) { // the tower hurls a stone
      await tween(200, k => { p.body.rotation.x = -0.1 * k; });
      glow.scale.setScalar(1.3); p.body.rotation.x = 0;
      await bolt(from.clone().setY(1.5), v.clone().setY(0.4), 0x4a463f, 380 + from.distanceTo(v) * 25, 1.4 + from.distanceTo(v) * 0.12);
      glow.scale.setScalar(1); Sound.play('boom'); shake = 0.12;
      await die(victim, dir, 'crush');
    } else {
      const stop = v.clone().addScaledVector(dir, t === 2 ? -0.95 : -0.72);
      if (t === 2) {
        await tween(220, k => { p.body.rotation.x = -0.3 * k; });
        Sound.play('hoof');
        const a = p.root.position.clone(), d = a.distanceTo(stop);
        await tween(280 + d * 110, k => { p.root.position.lerpVectors(a, stop, k); p.root.position.y = Math.sin(k * PI) * Math.min(1.5, d * 0.6); p.body.rotation.x = lerp(-0.3, 0.22, k); arm.rotation.x = 0.35 * k; }, 'in');
        Sound.play('clang'); shake = 0.06;
        const done = die(victim, dir);
        await tween(160, k => { p.body.rotation.x = 0.22 * (1 - k); arm.rotation.x = 0.35 * (1 - k); });
        await done;
      } else if (t === 1) {
        await travel(p, stop);
        await tween(170, k => { arm.rotation.x = 1.15 * k; arm.position.z = z0 - 0.16 * k; });
        const hit = tween(110, k => { arm.position.z = z0 - 0.16 + 0.42 * k; p.body.rotation.x = 0.16 * k; }, 'in');
        await hit; Sound.play('clang');
        const done = die(victim, dir);
        await tween(260, k => { arm.position.z = z0 + 0.26 * (1 - k); arm.rotation.x = 1.15 * (1 - k); p.body.rotation.x = 0.16 * (1 - k); });
        await done;
      } else {
        await travel(p, stop);
        await tween(300, k => { arm.rotation.x = -1.9 * k; p.body.rotation.x = -0.12 * k; });
        await tween(130, k => { arm.rotation.x = lerp(-1.9, 1.0, k); p.body.rotation.x = lerp(-0.12, 0.2, k); }, 'in');
        Sound.play('clang'); shake = 0.05;
        const done = die(victim, dir);
        await tween(300, k => { arm.rotation.x = 1.0 * (1 - k); p.body.rotation.x = 0.2 * (1 - k); });
        await done;
      }
    }
    await travel(p, target);
    p.busy = false;
  }

  /* Plays one move. info = { from, to, victim, promo, rook: [from, to] } */
  function playMove(info) {
    return busy = (async () => {
      const p = pieces.get(info.from), to = pos(info.to), v = info.victim && pieces.get(info.victim);
      pieces.delete(info.from); if (v) pieces.delete(info.victim);
      pieces.set(info.to, p);
      const aim = v ? v.root.position : to, d = aim.clone().sub(p.root.position);
      await turnTo(p, Math.atan2(d.x, d.z), 170);
      if (v) await attack(p, v, to); else await travel(p, to);
      await turnTo(p, Pieces.FACING[p.house], 170);
      if (info.rook) {
        const r = pieces.get(info.rook[0]);
        pieces.delete(info.rook[0]); pieces.set(info.rook[1], r);
        const a = r.root.position.clone(), z = pos(info.rook[1]);
        Sound.play('grind');
        await tween(520, k => { r.root.position.lerpVectors(a, z, k); r.root.position.y = Math.sin(k * PI) * 1.9; });
        burst(z, [0xd8c9a4], 14, 0.9, 0.2); shake = 0.05;
      }
      if (info.promo) {
        Sound.play('spell');
        const light = pillar(to, 0xffd76a);
        await wait(260);
        scene.remove(p.root);
        const n = addPiece(info.to, p.house << 3 | info.promo);
        await Promise.all([light, tween(380, k => n.root.scale.setScalar(Math.max(0.01, k)), 'out')]);
      }
    })();
  }
  function petrify(house, kingSquare) {
    return busy = (async () => {
      const u = Pieces.materials[house].u; Sound.play('stone');
      u.uFrom.value.copy(kingSquare ? pos(kingSquare) : new T.Vector3());
      const k = pieces.get(kingSquare);
      if (k && k.house === house && k.type === 6) { k.busy = true; await tween(420, t => { k.body.rotation.x = 0.28 * t; k.arm.rotation.x = 0.9 * t; }); }
      await tween(calm ? 1 : 1500, t => u.uStone.value = 0.01 + t * 17, 'line');
      u.uStone.value = 99;
    })();
  }
  async function flush() { // jump to the end of whatever is playing
    skipping = true;
    for (const w of [...tweens]) { tweens.delete(w); w.fn(1); w.done(); }
    try { await busy; } finally { skipping = false; }
    glow.visible = false;
  }
  let party = -1;
  function celebrate(house) { party = house; if (house >= 0) Sound.play('fanfare'); }

  /* ---- camera ---- */
  const view = { az: 0, pol: 0.72, zoom: 1, goalAz: 0, goalPol: 0.72, goalZoom: 1 }; let shake = 0;
  const seatAngle = p => [0, -PI / 2, PI, PI / 2][p];
  function lookFrom(p, instant) {
    let d = (seatAngle(p) - view.goalAz) % (PI * 2); if (d > PI) d -= PI * 2; if (d < -PI) d += PI * 2;
    view.goalAz += d;
    if (instant || calm) view.az = view.goalAz;
  }
  const rotateQuarter = () => { view.goalAz -= PI / 2; view.goalAz = Math.round(view.goalAz / (PI / 2)) * (PI / 2); };
  function overhead(on) { view.goalPol = on ? 0.06 : 0.72; }
  function placeCamera(dt) {
    const k = 1 - Math.exp(-dt * 6);
    if (party >= 0 && !calm) view.goalAz += dt * 0.15;
    view.az = lerp(view.az, view.goalAz, k); view.pol = lerp(view.pol, view.goalPol, k); view.zoom = lerp(view.zoom, view.goalZoom, k);
    const asp = camera.aspect, dist = Math.max(25, 24 / Math.min(asp, 1.25)) * view.zoom;
    const s = Math.sin(view.pol), j = shake > 0.002 && !calm ? shake : 0; shake *= Math.exp(-dt * 9);
    camera.position.set(Math.sin(view.az) * s * dist + (Math.random() - 0.5) * j, Math.cos(view.pol) * dist + (Math.random() - 0.5) * j, Math.cos(view.az) * s * dist);
    camera.lookAt(Math.sin(view.az) * 0.6 * s, 0.2, Math.cos(view.az) * 0.6 * s); // nudged so the controls clear the near edge
  }

  /* ---- pointer ---- */
  const ray = new T.Raycaster(), plane = new T.Plane(UP, 0), box = new T.Box3(), hit = new T.Vector3();
  let targets = new Set();
  function pick(x, y) {
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new T.Vector2((x - r.left) / r.width * 2 - 1, 1 - (y - r.top) / r.height * 2), camera);
    let floor = 0, best = 0, near = Infinity;
    if (ray.ray.intersectPlane(plane, hit)) {
      const c = Math.floor(hit.x + 6), w = Math.floor(6 - hit.z);
      if (c >= 0 && c < 12 && w >= 0 && w < 12) floor = E.sqOf(w, c);
    }
    for (const [s, p] of pieces) {
      const q = p.root.position; box.min.set(q.x - 0.5, 0, q.z - 0.5); box.max.set(q.x + 0.5, p.height + 0.2, q.z + 0.5);
      if (!ray.ray.intersectsBox(box)) continue;
      const h = ray.intersectObject(p.root, true)[0]; // the figure's real outline
      if (h && h.distance < near) { near = h.distance; best = s; }
    }
    // A figure that can be taken wins, then a marked square, then whatever is under the pointer.
    if (best && targets.has(best)) return best;
    if (floor && targets.has(floor)) return floor;
    return best || floor;
  }
  function bindPointer() {
    const pts = new Map(); let moved = 0, pinch = 0;
    canvas.addEventListener('pointerdown', e => { pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 1) moved = 0; try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* synthetic pointer */ } pinch = 0; });
    canvas.addEventListener('pointermove', e => {
      const o = pts.get(e.pointerId);
      if (!o) { if (e.pointerType === 'mouse') cb.hover(pick(e.clientX, e.clientY)); return; }
      const dx = e.clientX - o[0], dy = e.clientY - o[1];
      pts.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.abs(dx) + Math.abs(dy);
      if (pts.size === 2) {
        const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (pinch) setZoom(view.goalZoom * pinch / d);
        pinch = d; moved = 99;
      } else if (moved > 8) {
        view.goalAz -= dx * 0.006; view.goalPol = Math.min(1.36, Math.max(0.06, view.goalPol - dy * 0.005));
      }
    });
    const up = e => { const tap = pts.has(e.pointerId) && moved <= 8 && e.type === 'pointerup'; pts.delete(e.pointerId); pinch = 0; if (tap && e.button === 0) cb.square(pick(e.clientX, e.clientY)); };
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('pointerleave', () => cb.hover(0));
    canvas.addEventListener('wheel', e => { e.preventDefault(); setZoom(view.goalZoom * Math.exp(e.deltaY * 0.001)); }, { passive: false });
  }
  const setZoom = z => view.goalZoom = Math.min(1.7, Math.max(0.35, z));

  /* ---- start and loop ---- */
  function init(canvasEl, engine) {
    E = engine; canvas = canvasEl;
    renderer = new T.WebGLRenderer({ canvas, antialias: true });
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
    scene = new T.Scene(); scene.fog = new T.Fog(0xcfe3f1, 60, 170);
    camera = new T.PerspectiveCamera(34, 1, 0.5, 400);
    scene.add(new T.HemisphereLight(0xdbe9ff, 0x9a8c62, 1.5));
    sun = new T.DirectionalLight(0xfff0d2, 2.7); sun.position.set(-11, 19, 7); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 50 });
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.025; sun.shadow.radius = 3; scene.add(sun);
    // reflections for armour and gold
    const env = new T.Scene(), dome = new T.Mesh(new T.SphereGeometry(10, 16, 12), new T.ShaderMaterial({ side: T.BackSide,
      vertexShader: 'varying float h; void main(){ h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'varying float h; void main(){ vec3 c = h > 0. ? mix(vec3(1.5), vec3(.35,.5,.9), smoothstep(0., .7, h)) : mix(vec3(.75,.7,.55), vec3(.25,.27,.15), smoothstep(0., .5, -h)); gl_FragColor = vec4(c, 1.); }' }));
    env.add(dome);
    const pm = new T.PMREMGenerator(renderer), tex = pm.fromScene(env, 0.03).texture; pm.dispose();
    for (const m of Pieces.materials) { m.metal.envMap = tex; m.metal.envMapIntensity = 1.1; m.matte.envMap = tex; m.matte.envMapIntensity = 0.15; }
    scenery(); makeMarks();
    shards = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshLambertMaterial(), MAX); shards.frustumCulled = false; shards.castShadow = true;
    for (let i = 0; i < MAX; i++) { bits.push({ life: 0, full: 1, size: 0, spin: 0, p: new T.Vector3(), v: new T.Vector3() }); shards.setColorAt(i, new T.Color(1, 1, 1)); }
    scene.add(shards);
    glow = new T.Mesh(new T.SphereGeometry(0.13, 14, 10), new T.MeshBasicMaterial({ color: 0xffffff })); glow.visible = false; scene.add(glow);
    bindPointer();
    let ratio = Math.min(devicePixelRatio || 1, 2);
    const resize = () => {
      const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
      renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    };
    new ResizeObserver(resize).observe(canvas); resize();
    let last = performance.now(), slow = 0;
    renderer.setAnimationLoop(t => {
      const raw = (t - last) / 1000, dt = Math.min(0.05, Math.max(0, raw)); last = t; now += dt;
      if (raw > 0.045 && raw < 0.5) slow++; else slow = Math.max(0, slow - 1);
      if (slow > 45 && ratio > 0.8) { ratio = Math.max(0.75, ratio * 0.75); slow = 0; resize(); } // ease off on slow machines
      runTweens(Math.min(100, Math.max(0, raw * 1000)));
      for (const p of pieces.values()) {
        if (p.busy || calm || stoneHouse(p.house)) continue;
        if (p.flag) p.arm.rotation.y = Math.sin(now * 1.7 + p.phase) * 0.35 + 0.5;
        else p.arm.rotation.z = Math.sin(now * 1.4 + p.phase) * 0.025;
        const lively = p.house === active || p.house === party;
        p.body.scale.y = 1 + Math.sin(now * (lively ? 3 : 1.5) + p.phase) * (lively ? 0.012 : 0.005);
        if (p.house === party) p.body.position.y = Math.max(0, Math.sin(now * 5 + p.phase)) * 0.22; else p.body.position.y = 0;
      }
      if (!calm) for (const f of pennants) {
        for (let i = 0; i < f.p.count; i++) { const x = f.p.getX(i); f.p.setZ(i, Math.sin(x * 5 - now * 6 + f.phase) * 0.13 * x / f.w); }
        f.p.needsUpdate = true;
      }
      if (party >= 0 && Math.random() < 0.25) burst(new T.Vector3((Math.random() - 0.5) * 12, 2.5, (Math.random() - 0.5) * 12), [H[party].main, H[party].second, 0xe8b53a], 4, 0.7, 1, 1.3);
      const pulse = 0.45 + Math.sin(now * 5) * 0.22;
      for (const m of marks.check) m.material.opacity = pulse;
      stepShards(dt); placeCamera(dt); renderer.render(scene, camera);
    });
  }

  return {
    init, setPosition, muster, playMove, petrify, flush, celebrate, showMoves, showLast, showChecks, showCursor,
    lookFrom, rotateQuarter, overhead, setZoom,
    setTargets: list => targets = new Set(list), setActive: p => active = p,
    set pace(v) { pace = v; }, on(k, f) { cb[k] = f; }, get azimuth() { return view.goalAz; },
    screenOf(s, y = 0) { const p = pos(s); p.y = y; p.project(camera); const r = canvas.getBoundingClientRect(); return [r.left + (p.x + 1) / 2 * r.width, r.top + (1 - p.y) / 2 * r.height]; },
    get calls() { return renderer.info.render.calls; }
  };
})();
