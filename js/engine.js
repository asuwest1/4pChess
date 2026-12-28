/* Rules and computer player for four-player chess on a full 12x12 board.
 *
 * Everything lives inside one self-contained function so the page can turn its
 * source into a Web Worker (blob URL) without a server or a build step.
 *
 * Squares: a 16x16 padded mailbox. sq = (row + 2) * 16 + (col + 2).
 * Row 0 / col 0 is the south-west corner (a1).
 * Pieces:  type | colour << 3   (type 1..6). 0 = empty, 255 = off the board.
 * Moves:   from | to << 8 | flag << 16 | promotionType << 20
 */
function createChessEngine() {
  'use strict';
  const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6, OFF = 255;
  const DOUBLE = 1, EP = 2, CASTLE_K = 3, CASTLE_Q = 4;
  // South, West, North, East: the turn order is clockwise.
  const FWD = [16, 1, -16, -1];
  const ROOK = [16, 1, -16, -1];
  const BISHOP = [17, 15, -17, -15];
  const ROYAL = ROOK.concat(BISHOP);
  const JUMP = [33, 31, 18, 14, -33, -31, -18, -14];
  const BACK = [R, N, B, Q, K, B, N, R]; // left to right as each player sees it
  const VALUE = [0, 100, 300, 330, 500, 950, 0];
  const LETTER = ['', '', 'N', 'B', 'R', 'Q', 'K'];
  const PROMOTIONS = [Q, N, R, B];

  const sqOf = (r, c) => (r + 2) * 16 + c + 2;
  const rowOf = s => (s >> 4) - 2;
  const colOf = s => (s & 15) - 2;
  const nameOf = s => 'abcdefghijkl'[colOf(s)] + (rowOf(s) + 1);
  const fromOf = m => m & 255, toOf = m => (m >> 8) & 255;
  const flagOf = m => (m >> 16) & 15, promoOf = m => (m >> 20) & 7;

  // Square i (0 = far left) on rank d (0 = home rank) from a player's own seat.
  function seat(p, i, d) {
    if (p === 0) return sqOf(d, 2 + i);
    if (p === 1) return sqOf(9 - i, d);
    if (p === 2) return sqOf(11 - d, 9 - i);
    return sqOf(2 + i, 11 - d);
  }
  function rankFor(p, s) {
    return p === 0 ? rowOf(s) : p === 1 ? colOf(s) : p === 2 ? 11 - rowOf(s) : 11 - colOf(s);
  }

  // Positional value of each piece on each square, including its material.
  const PST = [];
  for (let p = 0; p < 4; p++) for (let t = 0; t < 8; t++) {
    const a = PST[p << 3 | t] = new Int16Array(256);
    if (t < P || t > K) continue;
    for (let r = 0; r < 12; r++) for (let c = 0; c < 12; c++) {
      const s = sqOf(r, c), d = rankFor(p, s);
      const centre = 11 - Math.abs(r - 5.5) - Math.abs(c - 5.5);
      let v = VALUE[t];
      if (t === P) v += (d - 1) * 4 + centre * 1.5 + (d > 7 ? (d - 7) * 35 : 0);
      else if (t === N) v += centre * 6 - (d === 0 ? 15 : 0);
      else if (t === B) v += centre * 3 - (d === 0 ? 14 : 0);
      else if (t === R) v += centre;
      else if (t === Q) v += centre * 1.5;
      else v -= d * 14;
      a[s] = Math.round(v);
    }
  }

  class Game {
    constructor() {
      this.board = new Uint8Array(256).fill(OFF);
      for (let r = 0; r < 12; r++) for (let c = 0; c < 12; c++) this.board[sqOf(r, c)] = 0;
      this.alive = [true, true, true, true];
      this.kings = [0, 0, 0, 0];
      this.ep = [0, 0, 0, 0];    // square each player's pawn just jumped over
      this.castle = 255;         // two bits per player: 1 = king side, 2 = queen side
      this.score = [0, 0, 0, 0];
      this.turn = 0;
      this.ply = 0;
      this.quiet = 0;            // plies since a capture or pawn move
      this.stack = [];
      for (let p = 0; p < 4; p++) for (let i = 0; i < 8; i++) {
        this.board[seat(p, i, 0)] = p << 3 | BACK[i];
        this.board[seat(p, i, 1)] = p << 3 | P;
        if (BACK[i] === K) this.kings[p] = seat(p, i, 0);
      }
      this.rescore();
    }
    rescore() {
      this.score = [0, 0, 0, 0];
      for (let s = 0; s < 256; s++) {
        const x = this.board[s];
        if (x && x !== OFF) this.score[x >> 3] += PST[x][s];
      }
    }
    toJSON() {
      return { board: Array.from(this.board), alive: this.alive.slice(), kings: this.kings.slice(),
        ep: this.ep.slice(), castle: this.castle, turn: this.turn, ply: this.ply, quiet: this.quiet };
    }
    static from(o) {
      const g = new Game();
      g.board = Uint8Array.from(o.board);
      g.alive = o.alive.slice(); g.kings = o.kings.slice(); g.ep = o.ep.slice();
      g.castle = o.castle; g.turn = o.turn; g.ply = o.ply; g.quiet = o.quiet;
      g.rescore();
      return g;
    }
    key() {
      return String.fromCharCode.apply(null, this.board) + this.turn + '|' + this.castle + '|' + this.ep + '|' + this.alive;
    }
    living() { return this.alive.filter(Boolean).length; }
    // The first round is a truce: neighbouring flank pawns start in contact.
    get truce() { return this.ply < 4; }

    // Is square s attacked by any living player other than p?
    attacked(s, p) {
      const b = this.board, al = this.alive;
      const foe = x => x && x !== OFF && (x >> 3) !== p && al[x >> 3];
      for (let i = 0; i < 8; i++) {
        const x = b[s + JUMP[i]];
        if ((x & 7) === N && foe(x)) return true;
      }
      for (let i = 0; i < 8; i++) {
        const d = ROYAL[i], straight = i < 4;
        let t = s + d, x = b[t], near = true;
        while (x === 0) { t += d; x = b[t]; near = false; }
        if (!foe(x)) continue;
        const k = x & 7;
        if (k === Q || k === (straight ? R : B)) return true;
        if (near) {
          if (k === K) return true;
          if (k === P && !straight) {
            const f = FWD[x >> 3], side = f === 16 || f === -16 ? 1 : 16;
            if (t + f + side === s || t + f - side === s) return true;
          }
        }
      }
      return false;
    }
    inCheck(p) { return this.alive[p] && this.attacked(this.kings[p], p); }

    // Moves ignoring whether they expose the mover's own king.
    pseudo(capturesOnly) {
      const out = [], b = this.board, p = this.turn, truce = this.truce;
      const f = FWD[p], side = f === 16 || f === -16 ? 1 : 16;
      const pawn = (a, z, flag) => {
        if (rankFor(p, z) === 11) for (const t of PROMOTIONS) out.push(a | z << 8 | flag << 16 | t << 20);
        else out.push(a | z << 8 | flag << 16);
      };
      for (let r = 2; r < 14; r++) for (let a = r * 16 + 2, end = a + 12; a < end; a++) {
        const x = b[a];
        if (!x || (x >> 3) !== p) continue;
        const t = x & 7;
        if (t === P) {
          if (b[a + f] === 0) {
            if (!capturesOnly || rankFor(p, a) === 10) pawn(a, a + f, 0);
            if (!capturesOnly && rankFor(p, a) === 1 && b[a + 2 * f] === 0) out.push(a | (a + 2 * f) << 8 | DOUBLE << 16);
          }
          if (truce) continue;
          for (const z of [a + f + side, a + f - side]) {
            const y = b[z];
            if (y === OFF) continue;
            if (y) { if ((y >> 3) !== p) pawn(a, z, 0); }
            else for (let q = 0; q < 4; q++)
              if (q !== p && this.ep[q] === z && this.alive[q] && b[z + FWD[q]] === (q << 3 | P)) { pawn(a, z, EP); break; }
          }
        } else if (t === N || t === K) {
          for (const d of t === N ? JUMP : ROYAL) {
            const y = b[a + d];
            if (y === 0 ? !capturesOnly : y !== OFF && (y >> 3) !== p && !truce) out.push(a | (a + d) << 8);
          }
          if (t === K && !capturesOnly) this.castling(out, p, a);
        } else {
          for (const d of t === R ? ROOK : t === B ? BISHOP : ROYAL) {
            let z = a + d;
            while (b[z] === 0) { if (!capturesOnly) out.push(a | z << 8); z += d; }
            const y = b[z];
            if (y !== OFF && (y >> 3) !== p && !truce) out.push(a | z << 8);
          }
        }
      }
      return out;
    }
    castling(out, p, a) {
      const rights = this.castle >> (p * 2) & 3;
      if (!rights || a !== seat(p, 4, 0)) return;
      const b = this.board, at = i => seat(p, i, 0), rook = p << 3 | R;
      const safe = i => !this.attacked(at(i), p);
      if (rights & 1 && b[at(7)] === rook && !b[at(5)] && !b[at(6)] && safe(4) && safe(5) && safe(6))
        out.push(a | at(6) << 8 | CASTLE_K << 16);
      if (rights & 2 && b[at(0)] === rook && !b[at(1)] && !b[at(2)] && !b[at(3)] && safe(4) && safe(3) && safe(2))
        out.push(a | at(2) << 8 | CASTLE_Q << 16);
    }
    legal() {
      const p = this.turn;
      if (!this.alive[p]) return [];
      return this.pseudo(false).filter(m => {
        this.make(m);
        const ok = !this.attacked(this.kings[p], p);
        this.unmake();
        return ok;
      });
    }
    // Which square loses a piece when m is played (0 if none).
    victimSquare(m) {
      const z = toOf(m);
      if (flagOf(m) === EP) {
        for (let q = 0; q < 4; q++)
          if (q !== this.turn && this.ep[q] === z && this.alive[q] && this.board[z + FWD[q]] === (q << 3 | P)) return z + FWD[q];
      }
      return this.board[z] ? z : 0;
    }
    advance() {
      let t = this.turn;
      do t = (t + 1) & 3; while (!this.alive[t] && t !== this.turn);
      this.turn = t;
    }
    make(m) {
      const b = this.board, a = fromOf(m), z = toOf(m), fl = flagOf(m), p = this.turn, x = b[a];
      const vs = this.victimSquare(m), v = vs ? b[vs] : 0;
      this.stack.push([m, x, vs, v, this.castle, this.ep[p], this.quiet, p, v && (v & 7) === K ? this.alive[v >> 3] : false]);
      this.ep[p] = 0;
      if (vs) { b[vs] = 0; this.score[v >> 3] -= PST[v][vs]; }
      const y = promoOf(m) ? p << 3 | promoOf(m) : x;
      b[a] = 0; b[z] = y;
      this.score[p] += PST[y][z] - PST[x][a];
      const t = x & 7;
      if (t === K) { this.kings[p] = z; this.castle &= ~(3 << p * 2); }
      if (t === R) {
        if (a === seat(p, 7, 0)) this.castle &= ~(1 << p * 2);
        if (a === seat(p, 0, 0)) this.castle &= ~(2 << p * 2);
      }
      if (v) {
        const q = v >> 3;
        if ((v & 7) === K) this.alive[q] = false;
        if ((v & 7) === R) {
          if (vs === seat(q, 7, 0)) this.castle &= ~(1 << q * 2);
          if (vs === seat(q, 0, 0)) this.castle &= ~(2 << q * 2);
        }
      }
      if (fl === DOUBLE) this.ep[p] = a + FWD[p];
      if (fl === CASTLE_K || fl === CASTLE_Q) {
        const [ra, rz] = this.rookHop(p, fl);
        const rk = b[ra]; b[ra] = 0; b[rz] = rk;
        this.score[p] += PST[rk][rz] - PST[rk][ra];
      }
      this.quiet = v || t === P ? 0 : this.quiet + 1;
      this.ply++;
      this.advance();
    }
    rookHop(p, fl) {
      return fl === CASTLE_K ? [seat(p, 7, 0), seat(p, 5, 0)] : [seat(p, 0, 0), seat(p, 3, 0)];
    }
    unmake() {
      const b = this.board, [m, x, vs, v, castle, ep, quiet, p, wasAlive] = this.stack.pop();
      const a = fromOf(m), z = toOf(m), fl = flagOf(m), y = b[z];
      this.turn = p; this.ply--; this.quiet = quiet; this.castle = castle; this.ep[p] = ep;
      if (fl === CASTLE_K || fl === CASTLE_Q) {
        const [ra, rz] = this.rookHop(p, fl);
        const rk = b[rz]; b[rz] = 0; b[ra] = rk;
        this.score[p] -= PST[rk][rz] - PST[rk][ra];
      }
      this.score[p] -= PST[y][z] - PST[x][a];
      b[z] = 0; b[a] = x;
      if (vs) {
        b[vs] = v; this.score[v >> 3] += PST[v][vs];
        if ((v & 7) === K) this.alive[v >> 3] = wasAlive;
      }
      if ((x & 7) === K) this.kings[p] = a;
    }

    /* Called once per real turn. Removes players who cannot move and reports
     * how the game stands: { fallen: [{player, how}], over, winner, reason }. */
    settle() {
      const res = { fallen: [], over: false, winner: -1, reason: '' };
      for (;;) {
        if (this.living() === 1) {
          res.over = true; res.winner = this.alive.indexOf(true); res.reason = 'last';
          return res;
        }
        if (this.legal().length) break;
        const p = this.turn, check = this.inCheck(p);
        if (!check && this.living() === 2) { res.over = true; res.reason = 'stalemate'; return res; }
        this.alive[p] = false; this.ep[p] = 0;
        res.fallen.push({ player: p, how: check ? 'checkmate' : 'stalemate' });
        this.advance();
      }
      let men = 0;
      for (let s = 0; s < 256; s++) {
        const x = this.board[s];
        if (x && x !== OFF && this.alive[x >> 3] && (x & 7) !== K) men++;
      }
      if (!men) { res.over = true; res.reason = 'bare'; }
      else if (this.quiet >= 50 * this.living()) { res.over = true; res.reason = 'fifty'; }
      return res;
    }
    notation(m) {
      const fl = flagOf(m);
      if (fl === CASTLE_K) return 'O-O';
      if (fl === CASTLE_Q) return 'O-O-O';
      const t = this.board[fromOf(m)] & 7, take = this.victimSquare(m);
      let from = '';
      if (t === P) { if (take) from = nameOf(fromOf(m)); }
      else if (this.legal().some(o => o !== m && toOf(o) === toOf(m) && fromOf(o) !== fromOf(m) && this.board[fromOf(o)] === this.board[fromOf(m)]))
        from = nameOf(fromOf(m));
      return LETTER[t] + from + (take ? '×' : '') + nameOf(toOf(m)) + (promoOf(m) ? '=' + LETTER[promoOf(m)] : '');
    }
  }

  /* Computer player: alpha-beta "best reply" search. The searcher maximises its
   * own standing against the most damaging reply that any one rival has. */
  const LEVELS = {
    squire: { ms: 250, depth: 1, quiet: 1, noise: 90 },
    knight: { ms: 600, depth: 2, quiet: 3, noise: 14 },
    warlord: { ms: 1800, depth: 12, quiet: 5, noise: 4 }
  };
  const WIN = 100000, TIMEOUT = {};

  function think(g, level, seen, clock) {
    const L = LEVELS[level] || LEVELS.knight, me = g.turn;
    const now = clock || (() => Date.now()), stop = now() + L.ms;
    const rivals = g.living() - 1, w = [0, 1, 0.65, 0.5][rivals];
    let nodes = 0;
    const evaluate = () => {
      let v = g.score[me];
      let foe = -1, n = 0;
      for (let q = 0; q < 4; q++) if (q !== me && g.alive[q]) { v -= (g.score[q] + 400) * w; foe = q; n++; }
      if (!n) return WIN / 2;
      if (n === 1 && g.score[foe] < 400) { // drive a lone king to the edge and approach it
        const k = g.kings[foe], o = g.kings[me];
        const kr = rowOf(k), kc = colOf(k);
        v += (Math.max(Math.abs(kr - 5.5), Math.abs(kc - 5.5)) * 2 + Math.abs(kr - 5.5) + Math.abs(kc - 5.5)) * 9;
        v -= Math.max(Math.abs(kr - rowOf(o)), Math.abs(kc - colOf(o))) * 12;
        v += g.score[me] < 0 ? 0 : (rankFor(me, o)) * 14; // cancel the stay-home term
      }
      return v;
    };
    const rate = m => {
      const v = g.board[toOf(m)];
      let s = promoOf(m) ? VALUE[promoOf(m)] : 0;
      if (v) s += g.alive[v >> 3] ? ((v & 7) === K ? 50000 : 1000 + VALUE[v & 7] * 10 - VALUE[g.board[fromOf(m)] & 7]) : 5;
      return s;
    };
    const order = ms => ms.map(m => [rate(m), m]).sort((a, b) => b[0] - a[0]);
    const tick = () => { if ((++nodes & 255) === 0 && now() > stop) throw TIMEOUT; };

    // Rivals to consider at a reply node. With several left, only the single most
    // damaging reply from any of them is searched, so plans can look further ahead.
    const movers = () => {
      const out = [];
      if (g.turn === me) return [me];
      for (let i = 1; i < 4; i++) if (g.alive[(me + i) & 3]) out.push((me + i) & 3);
      return out;
    };
    const first = () => { let q = me; do q = (q + 1) & 3; while (!g.alive[q] && q !== me); return q; };
    function gather(capturesOnly) {
      const turn = g.turn, out = [];
      for (const p of movers()) {
        g.turn = p;
        for (const m of g.pseudo(capturesOnly)) out.push([rate(m), m, p]);
      }
      g.turn = turn;
      return out.sort((a, b) => b[0] - a[0]);
    }

    // Sides alternate between taking something and standing pat.
    function quiesce(n, alpha, beta, ply) {
      tick();
      if (!g.alive[me]) return -WIN + ply;
      if (g.living() === 1) return WIN - ply;
      const turn = g.turn, mine = turn === me;
      let best = evaluate();
      if (n === 0) return best;
      if (mine) alpha = Math.max(alpha, best); else beta = Math.min(beta, best);
      if (alpha >= beta) return best;
      for (const [r, m, p] of gather(true)) {
        if (r < 1000) break;
        if (n === 1) {
          const v = g.board[toOf(m)] & 7;
          if (v !== K && VALUE[v] < VALUE[g.board[fromOf(m)] & 7]) continue;
        }
        g.turn = p;
        g.make(m);
        g.turn = mine ? first() : me;
        const s = quiesce(n - 1, alpha, beta, ply + 1);
        g.unmake();
        g.turn = turn;
        if (mine) { if (s > best) best = s; if (s > alpha) alpha = s; }
        else { if (s < best) best = s; if (s < beta) beta = s; }
        if (alpha >= beta) break;
      }
      return best;
    }
    function search(d, alpha, beta, ply) {
      tick();
      if (!g.alive[me]) return -WIN + ply;
      if (g.living() === 1) return WIN - ply;
      if (d === 0) return quiesce(L.quiet, alpha, beta, ply);
      const turn = g.turn, mine = turn === me;
      const ms = gather(false);
      if (!ms.length) return evaluate();
      let best = mine ? -Infinity : Infinity;
      for (const [, m, p] of ms) {
        g.turn = p;
        g.make(m);
        g.turn = mine ? first() : me;
        const s = search(d - 1, alpha, beta, ply + 1);
        g.unmake();
        g.turn = turn;
        if (mine) { if (s > best) best = s; if (s > alpha) alpha = s; }
        else { if (s < best) best = s; if (s < beta) beta = s; }
        if (alpha >= beta) break;
      }
      // Being mated and having no move at all look alike here; only the first loses.
      if (g.living() === 2 && Math.abs(best) > WIN / 2 && !g.inCheck(turn) && !g.legal().length) return 0;
      return best;
    }

    let roots = g.legal().map(m => {
      g.make(m);
      const again = seen ? seen[g.key()] || 0 : 0;
      const mate = again ? 0 : replyless(g, me);
      g.unmake();
      return { m, bias: (Math.random() - 0.5) * 2 * L.noise - again * 60 + mate, order: rate(m), s: 0 };
    });
    if (!roots.length) return 0;
    roots.sort((a, b) => b.order - a.order);
    let done = 0;
    const depthAtStart = g.stack.length, turn = g.turn;
    for (let d = 1; d <= L.depth; d++) {
      try {
        let alpha = -Infinity;
        for (const r of roots) {
          g.make(r.m);
          r.next = search(d - 1, alpha - r.bias, Infinity, 1) + r.bias;
          g.unmake();
          alpha = Math.max(alpha, r.next);
        }
      } catch (e) {
        if (e !== TIMEOUT) throw e;
        while (g.stack.length > depthAtStart) g.unmake();
        g.turn = turn;
        break;
      }
      for (const r of roots) r.s = r.next;
      roots.sort((a, b) => b.s - a.s);
      done = d;
      if (roots[0].s > WIN / 2 - 1000) break;
    }
    think.info = { depth: done, nodes, score: roots[0].s };
    return roots[0].m;
  }
  // Immediate reward for mating the next rival; a stalemate throws away a won duel.
  function replyless(g, me) {
    if (g.turn === me || g.legal().length) return 0;
    if (g.inCheck(g.turn)) return g.living() === 2 ? WIN : 900;
    return g.living() === 2 ? -3000 : 500;
  }

  return { Game, think, LEVELS, P, N, B, R, Q, K, OFF, DOUBLE, EP, CASTLE_K, CASTLE_Q, FWD,
    sqOf, rowOf, colOf, nameOf, fromOf, toOf, flagOf, promoOf, seat, rankFor };
}

if (typeof module !== 'undefined') module.exports = createChessEngine;
