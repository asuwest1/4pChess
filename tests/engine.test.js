// Run with: node --test tests/
const test = require('node:test');
const assert = require('node:assert');
const E = require('../js/engine.js')();
const { Game, sqOf, fromOf, toOf, flagOf, P, N, B, R, Q, K } = E;

const sq = n => sqOf(+n.slice(1) - 1, 'abcdefghijkl'.indexOf(n[0]));
// Position from a list such as { 0: 'Kg1 Qd4', 1: 'Ka6' }; absent players are out.
function setup(men, turn = 0) {
  const g = new Game();
  for (let s = 0; s < 256; s++) if (g.board[s] !== 255) g.board[s] = 0;
  g.alive = [0, 1, 2, 3].map(p => !!men[p]);
  g.castle = 0; g.ply = 40; g.turn = turn;
  for (const p in men) for (const w of men[p].split(' ')) {
    const t = { P, N, B, R, Q, K }[w[0]], s = sq(w.slice(1));
    g.board[s] = p << 3 | t;
    if (t === K) g.kings[p] = s;
  }
  g.rescore();
  return g;
}
const moves = (g, from) => g.legal().filter(m => fromOf(m) === sq(from)).map(m => E.nameOf(toOf(m))).sort();
const play = (g, a, z, promo) => {
  const m = g.legal().find(m => fromOf(m) === sq(a) && toOf(m) === sq(z) && (!promo || E.promoOf(m) === promo));
  assert.ok(m, `${a}-${z} should be legal`);
  g.make(m);
  return m;
};

test('starts with 16 pieces a side, corners empty, 20 moves each', () => {
  const g = new Game(), count = [0, 0, 0, 0];
  for (const x of g.board) if (x && x !== 255) count[x >> 3]++;
  assert.deepEqual(count, [16, 16, 16, 16]);
  for (const c of ['a1', 'b2', 'l1', 'k2', 'a12', 'b11', 'l12', 'k11']) assert.equal(g.board[sq(c)], 0);
  for (let p = 0; p < 4; p++) { assert.equal(g.turn, p); assert.ok(g.legal().length >= 20); g.make(g.legal()[0]); }
});

test('no captures in the opening round, captures after it', () => {
  const g = new Game();
  assert.ok(!moves(g, 'c2').includes('b3'));
  play(g, 'j2', 'j3'); play(g, 'b9', 'c9'); play(g, 'f11', 'f10'); play(g, 'k6', 'j6');
  assert.ok(moves(g, 'c2').includes('b3'));
});

test('make and unmake restore the position exactly', () => {
  const g = new Game();
  let seed = 7;
  const rnd = n => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n;
  for (let i = 0; i < 400; i++) {
    const r = g.settle();
    if (r.over) break;
    const before = JSON.stringify(g), score = g.score.slice(), ms = g.legal();
    for (const m of ms) {
      g.make(m); g.unmake();
      assert.equal(JSON.stringify(g), before);
      assert.deepEqual(g.score, score);
    }
    g.make(ms[rnd(ms.length)]);
    const inc = g.score.slice(); g.rescore();
    assert.deepEqual(inc, g.score);
  }
});

test('pawns advance and capture along their own direction', () => {
  const g = setup({ 0: 'Kg1', 1: 'Ka7 Pe5', 2: 'Kf12 Nf6 Nd6', 3: 'Kl6' }, 1);
  assert.deepEqual(moves(g, 'e5'), ['f5', 'f6']);
});

test('en passant works between perpendicular armies', () => {
  const g = setup({ 0: 'Kg1 Pd6', 1: 'Ka7 Pb7', 2: 'Kf12', 3: 'Kl6' }, 1);
  g.kings[1] = sq('a9'); g.board[sq('a7')] = 0; g.board[sq('a9')] = 1 << 3 | K;
  play(g, 'b7', 'd7');
  play(g, 'f12', 'g12'); play(g, 'l6', 'l5');
  const m = play(g, 'd6', 'c7');
  assert.equal(flagOf(m), E.EP);
  assert.equal(g.board[sq('d7')], 0);
});

test('castling both ways, and not through an attacked square', () => {
  for (let p = 0; p < 4; p++) {
    const g = new Game();
    g.ply = 40; g.turn = p;
    for (const i of [1, 2, 3, 5, 6]) g.board[E.seat(p, i, 0)] = 0;
    const flags = g.legal().map(flagOf);
    assert.ok(flags.includes(E.CASTLE_K) && flags.includes(E.CASTLE_Q), 'player ' + p);
    g.make(g.legal().find(m => flagOf(m) === E.CASTLE_Q));
    assert.equal(g.board[E.seat(p, 2, 0)], p << 3 | K);
    assert.equal(g.board[E.seat(p, 3, 0)], p << 3 | R);
  }
  const g = setup({ 0: 'Kg1 Rj1', 2: 'Kc12 Rh9' });
  g.castle = 1;
  assert.ok(!g.legal().some(m => flagOf(m) === E.CASTLE_K));
});

test('promotion on the far edge', () => {
  const g = setup({ 0: 'Ka1 Pf11', 2: 'Kl9' });
  play(g, 'f11', 'f12', N);
  assert.equal(g.board[sq('f12')], N);
});

test('checkmate removes a player and the rest play on', () => {
  const g = setup({ 0: 'Ka1', 1: 'Kl12 Re2 Rf3', 2: 'Kf12 Pk9', 3: 'Kl6' });
  g.board[sq('e2')] = 0; g.board[sq('e1')] = 1 << 3 | R;
  g.board[sq('f3')] = 0; g.board[sq('f2')] = 1 << 3 | R;
  const r = g.settle();
  assert.deepEqual(r.fallen, [{ player: 0, how: 'checkmate' }]);
  assert.equal(r.over, false);
  assert.equal(g.turn, 1);
});

test('last player standing wins; two-player stalemate is a draw', () => {
  let r = setup({ 0: 'Ka1', 2: 'Kc3 Qb2' }).settle();
  assert.equal(r.over, true); assert.equal(r.winner, 2);
  r = setup({ 0: 'Ka1', 2: 'Kd4 Qb3' }).settle();
  assert.equal(r.over, true); assert.equal(r.winner, -1); assert.equal(r.reason, 'stalemate');
});

test('fallen players give no check and can be captured', () => {
  const g = setup({ 0: 'Ka1', 1: 'Kf6 Ra9', 2: 'Kl12' });
  assert.ok(g.inCheck(0));
  g.alive[1] = false;
  assert.ok(!g.inCheck(0));
  g.board[sq('a2')] = 1 << 3 | P;
  assert.ok(moves(g, 'a1').includes('a2'));
});

test('computer takes a mate in one and never plays an illegal move', () => {
  let g = setup({ 0: 'Kc3 Qh2', 2: 'Ka1' });
  g.make(E.think(g, 'knight'));
  assert.equal(g.settle().winner, 0);
  g = new Game();
  for (let i = 0; i < 40 && !g.settle().over; i++) {
    const legal = g.legal(), before = JSON.stringify(g), m = E.think(g, i % 4 ? 'squire' : 'knight');
    assert.ok(legal.includes(m));
    assert.equal(JSON.stringify(g), before);
    g.make(m);
  }
});
