/* Turn flow, players, saved games and the page around the board. */
(() => {
  'use strict';
  const E = createChessEngine(), H = Pieces.HOUSES, $ = id => document.getElementById(id);
  const SAVE = 'four-crowns-game', PREFS = 'four-crowns-prefs';
  const TITLES = { human: 'Person', squire: 'Squire', knight: 'Knight', warlord: 'Warlord' };
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
    drop(k) { try { localStorage.removeItem(k); } catch (e) { /* private mode */ } }
  };
  const prefs = Object.assign({ sound: true, fast: false, follow: true, seats: ['human', 'knight', 'knight', 'knight'] }, store.get(PREFS));

  let game = null, seats = prefs.seats.slice(), history = [], result = null;
  let run = 0;                 // increases whenever the current turn loop must stop
  let selected = 0, legal = [], answer = null, cursor = 0, top = false;

  /* ---- computer players run in a worker built from the engine's own source ---- */
  let worker = null, jobs = new Map(), jobId = 0;
  try {
    const src = `const E=(${createChessEngine})();onmessage=e=>{const d=e.data;postMessage({id:d.id,move:E.think(E.Game.from(d.state),d.level,d.seen)})}`;
    worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    worker.onmessage = e => { const f = jobs.get(e.data.id); jobs.delete(e.data.id); if (f) f(e.data.move); };
    worker.onerror = () => { worker = null; for (const f of jobs.values()) f(0); jobs.clear(); };
  } catch (e) { worker = null; }
  function seenCounts() {
    const seen = {};
    for (const h of history) seen[h.key] = (seen[h.key] || 0) + 1;
    return seen;
  }
  function askComputer(level) {
    const local = () => E.think(E.Game.from(game.toJSON()), level, seenCounts());
    if (!worker) return new Promise(r => setTimeout(() => r(local()), 60));
    return new Promise(r => { jobs.set(++jobId, m => r(m || local())); worker.postMessage({ id: jobId, state: game.toJSON(), level, seen: seenCounts() }); });
  }

  /* ---- heraldic shields for the page ---- */
  function shieldSVG(i) {
    const h = H[i], c = h.css2, d = 'M4 3H44V26C44 40 34 50 24 55C14 50 4 40 4 26Z';
    const charge = { ember: '<path d="M24 9c2 9 12 12 11 23a11 11 0 0 1-22 0c0-6 4-8 5-13 3 2 4 5 4 8 3-5 4-11 2-18z"/>', tide: '<path d="M2 26q5.500-9 11 0t11 0 11 0 11 0v6q-5.500 9-11 0t-11 0-11 0-11 0zM2 39q5.500-9 11 0t11 0 11 0 11 0v6q-5.500 9-11 0t-11 0-11 0-11 0z"/><circle cx="24" cy="14" r="5"/>', hive: '<path d="M24 9l8 4.600v9.200l-8 4.600-8-4.600v-9.200zM15 28l8 4.600v9.200l-8 4.600-8-4.600v-9.200zM33 28l8 4.600v9.200l-8 4.600-8-4.600v-9.200z"/>', spore: '<path d="M8 29C8 7 40 7 40 29zM19 32h10l3 14H16z"/>' }[h.kind];
    return `<svg viewBox="0 0 48 58" aria-hidden="true"><clipPath id="s${i}"><path d="${d}"/></clipPath><path d="${d}" fill="${h.css}"/><g clip-path="url(#s${i})" fill="${c}">${charge}</g><path d="${d}" fill="none" stroke="#e2b13c" stroke-width="3"/></svg>`;
  }
  $('houses').innerHTML = H.map((h, i) => `<li id="house${i}" style="--main:${h.css};--second:${h.css2};--on:${i === 2 ? '#2a1d04' : '#fff'}"><strong>${h.name}</strong><span class="who"></span><span class="state"></span></li>`).join('');
  $('seats').innerHTML = H.map((h, i) => `<div class="seat">${shieldSVG(i)}<label for="seat${i}"><b>${h.name}</b> <span>${h.colour}, ${['south', 'west', 'north', 'east'][i]}</span></label>
    <select id="seat${i}">${Object.entries({ human: 'Person', squire: 'Computer: Squire (easy)', knight: 'Computer: Knight (medium)', warlord: 'Computer: Warlord (hard)' }).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></div>`).join('');

  function manCount(p) { let n = 0; for (const x of game.board) if (x && x !== E.OFF && x >> 3 === p) n++; return n; }
  const isHuman = p => seats[p] === 'human';
  const you = () => seats.filter(s => s === 'human').length === 1;

  function refresh(note) {
    const t = game.turn, over = !!result;
    H.forEach((h, i) => {
      const el = $('house' + i), alive = game.alive[i], turn = i === t && !over;
      el.className = (turn ? 'turn ' : '') + (alive ? '' : 'fallen');
      if (turn) el.setAttribute('aria-current', 'true'); else el.removeAttribute('aria-current');
      el.querySelector('.who').textContent = isHuman(i) ? (you() ? 'You' : 'Person') : `Computer (${TITLES[seats[i]]})`;
      el.querySelector('.state').textContent = !alive ? 'Fallen' : over && result.winner === i ? 'Victor' : game.inCheck(i) ? 'In check' : turn && !isHuman(i) ? 'Thinking' : turn ? 'To move' : manCount(i) + (manCount(i) === 1 ? ' piece' : ' pieces');
    });
    World.showChecks([0, 1, 2, 3].map(i => game.inCheck(i) ? game.kings[i] : 0));
    World.setActive(over ? -1 : t);
    if (note !== undefined) $('status').textContent = note;
    $('undo').disabled = !history.length;
    drawMoves();
  }
  function drawMoves() {
    const rows = []; let last = 9;
    history.forEach(h => {
      if (h.house <= last) rows.push(['', '', '', '']); // the turn has come round again
      last = h.house;
      const r = rows.length - 1;
      rows[r][h.house] = h.text;
      for (const f of h.fallen || []) rows[r].note = (rows[r].note ? rows[r].note + ' ' : '') + fallText(f);
    });
    $('movelist').innerHTML = rows.map((r, i) => `<tr><th scope="row">${i + 1}</th>${r.slice(0, 4).map((m, p) => `<td class="h${p}">${m}</td>`).join('')}</tr>${r.note ? `<tr class="note"><td colspan="5">${r.note}</td></tr>` : ''}`).join('');
    $('nomoves').hidden = history.length > 0;
    const box = $('movescroll'); box.scrollTop = box.scrollHeight;
  }
  const fallText = f => f.how === 'checkmate' ? `${H[f.player].name} is checkmated.` : f.how === 'captured' ? `${H[f.player].name}’s king is taken.` : `${H[f.player].name} has no move left and falls.`;

  /* ---- turn loop ---- */
  async function loop() {
    const id = ++run;
    for (;;) {
      const kings = game.kings.slice();
      const r = game.settle();
      const last = history[history.length - 1];
      if (r.fallen.length && last) last.fallen = (last.fallen || []).concat(r.fallen);
      for (const f of r.fallen) {
        refresh(fallText(f) + ' The whole army turns to stone.');
        await World.petrify(f.player, kings[f.player]);
        if (id !== run) return;
      }
      const key = game.key();
      if (!r.over && history.filter(h => h.key === key).length >= 2) { r.over = true; r.reason = 'repeat'; }
      if (r.over) return finish(r);
      save();
      const p = game.turn, check = game.inCheck(p);
      if (check) Sound.play('check');
      if (prefs.follow && isHuman(p) && !you()) World.lookFrom(p);
      legal = isHuman(p) ? game.legal() : [];
      refresh(isHuman(p)
        ? `${you() ? 'Your move' : H[p].name + ' to move'}${check ? '. Your king is in check' : game.truce ? '. No captures until everyone has moved once' : ''}`
        : `${H[p].name} is thinking${check ? ' its way out of check' : ''}`);
      const move = isHuman(p) ? await new Promise(res => answer = res) : await askComputer(seats[p]);
      if (id !== run) return;
      answer = null; legal = [];
      await perform(move, key);
      if (id !== run) return;
    }
  }
  async function perform(m, key) {
    const p = game.turn, from = E.fromOf(m), to = E.toOf(m), victim = game.victimSquare(m), fl = E.flagOf(m);
    const taken = victim ? game.board[victim] : 0, text = game.notation(m);
    const rook = fl === E.CASTLE_K || fl === E.CASTLE_Q ? game.rookHop(p, fl) : null;
    const lostKing = taken && (taken & 7) === E.K && game.alive[taken >> 3] ? taken >> 3 : -1;
    const entry = { m, house: p, ply: game.ply, text, key, before: game.toJSON() };
    history.push(entry);
    game.make(m); game.stack.length = 0;
    clearSelection(); World.showCursor(0);
    World.showLast(from, to);
    refresh(`${H[p].name}: ${text}`);
    await World.playMove({ from, to, victim, promo: E.promoOf(m), rook });
    if (lostKing >= 0) {
      entry.fallen = [{ player: lostKing, how: 'captured' }];
      refresh(fallText(entry.fallen[0]) + ' The whole army turns to stone.');
      await World.petrify(lostKing, to);
    }
  }
  function finish(r) {
    result = r; store.drop(SAVE);
    const w = r.winner, line = w >= 0 ? `${H[w].name} wins the field` : 'The field is drawn';
    refresh(line);
    World.celebrate(w);
    $('endtitle').textContent = line;
    $('endtext').textContent = w >= 0 ? `The last king standing, after ${history.length} moves.`
      : { stalemate: `${H[game.turn].name} has no legal move and is not in check.`, bare: 'Only kings remain.', fifty: 'Fifty rounds have passed without a capture or a pawn move.', repeat: 'The same position has come up three times.' }[r.reason];
    $('endshield').innerHTML = w >= 0 ? shieldSVG(w).replaceAll('"s', '"e').replace('#s', '#e') : '';
    setTimeout(() => { if (result === r) $('end').showModal(); }, 1400);
  }
  function save() { store.set(SAVE, { v: 1, seats, moves: history.map(h => h.m) }); }

  async function start(newSeats, moves) {
    run++; await World.flush();
    answer = null;
    seats = newSeats.slice(); history = []; result = null; legal = []; selected = 0;
    World.celebrate(-1); clearSelection(); World.showLast(0, 0);
    game = new E.Game();
    for (const m of moves || []) { // rebuild a saved game
      const r = game.settle();
      if (r.fallen.length && history.length) history[history.length - 1].fallen = r.fallen;
      if (r.over || !game.legal().includes(m)) break;
      const taken = game.victimSquare(m) ? game.board[game.victimSquare(m)] : 0;
      const h = { m, house: game.turn, ply: game.ply, text: game.notation(m), key: game.key(), before: game.toJSON() };
      if ((taken & 7) === E.K && game.alive[taken >> 3]) h.fallen = [{ player: taken >> 3, how: 'captured' }];
      history.push(h); game.make(m); game.stack.length = 0;
    }
    const lastMove = history[history.length - 1];
    if (lastMove) World.showLast(E.fromOf(lastMove.m), E.toOf(lastMove.m));
    World.setPosition(game);
    document.body.classList.add('playing');
    const seat = seats.indexOf('human');
    World.lookFrom(seat < 0 ? 0 : seat);
    refresh(moves ? 'Game resumed' : 'The four peoples take the field');
    const id = ++run;
    if (!moves) await World.muster();
    if (id === run) loop();
  }
  async function undo() {
    if (!history.length) return;
    run++; answer = null;
    if ($('end').open) $('end').close();
    if ($('promote').open) $('promote').close();
    await World.flush();
    let h;
    do h = history.pop(); while (history.length && seats.includes('human') && !isHuman(h.house));
    result = null; World.celebrate(-1);
    game = E.Game.from(h.before); clearSelection();
    const l = history[history.length - 1];
    if (l) { World.showLast(E.fromOf(l.m), E.toOf(l.m)); } else World.showLast(0, 0);
    World.setPosition(game); refresh('Move taken back');
    loop();
  }

  /* ---- choosing a move ---- */
  function clearSelection() { selected = 0; World.showMoves(0); World.setTargets([]); }
  function select(s) {
    const mine = legal.filter(m => E.fromOf(m) === s);
    selected = s;
    const takes = [], quiet = [];
    for (const z of new Set(mine.map(E.toOf))) (game.victimSquare(mine.find(m => E.toOf(m) === z)) ? takes : quiet).push(z);
    World.showMoves(s, quiet, takes); World.setTargets(quiet.concat(takes));
    const name = ['', 'Pawn', 'Knight', 'Bishop', 'Rook', 'Queen', 'King'][game.board[s] & 7], n = quiet.length + takes.length;
    $('status').textContent = n ? `${name} on ${E.nameOf(s)}: ${n} ${n === 1 ? 'square' : 'squares'} to choose from` : `${name} on ${E.nameOf(s)} cannot move${game.inCheck(game.turn) ? ' while your king is in check' : ''}`;
  }
  async function onSquare(s) {
    if (!answer || !s) return s || clearSelection();
    if (selected) {
      const ms = legal.filter(m => E.fromOf(m) === selected && E.toOf(m) === s);
      if (ms.length) {
        const reply = answer, id = run;
        let m = ms[0];
        if (ms.length > 1) { const t = await askPromotion(); if (!t || id !== run) return; m = ms.find(x => E.promoOf(x) === t); }
        reply(m);
        return;
      }
    }
    const x = game.board[s];
    if (s !== selected && x && x >> 3 === game.turn) select(s); else clearSelection();
  }
  function askPromotion() {
    const d = $('promote'); d.returnValue = ''; d.showModal();
    return new Promise(r => d.addEventListener('close', () => r(+d.returnValue || 0), { once: true }));
  }
  World.on('square', s => { Sound.unlock(); cursor = 0; onSquare(s); });
  World.on('hover', s => {
    if (cursor) return;
    const x = s && answer ? game.board[s] : 0;
    const can = s && answer && (x && x >> 3 === game.turn || selected && legal.some(m => E.fromOf(m) === selected && E.toOf(m) === s));
    World.showCursor(can ? s : 0); $('board').style.cursor = can ? 'pointer' : '';
  });
  $('board').addEventListener('keydown', e => {
    const step = { ArrowUp: [1, 0], ArrowDown: [-1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
    if (step && game) {
      e.preventDefault();
      if (!cursor) cursor = E.seat(game.turn, 4, 1);
      else {
        let [r, c] = step; // turn the arrow keys with the camera
        for (let i = ((Math.round(World.azimuth / (Math.PI / 2)) % 4) + 4) % 4; i > 0; i--) [r, c] = [c, -r];
        const nr = E.rowOf(cursor) + r, nc = E.colOf(cursor) + c;
        if (nr >= 0 && nr < 12 && nc >= 0 && nc < 12) cursor = E.sqOf(nr, nc);
      }
      World.showCursor(cursor);
      const x = game.board[cursor];
      $('status').textContent = E.nameOf(cursor) + (x ? `: ${H[x >> 3].name} ${['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king'][x & 7]}` : ': empty');
    } else if ((e.key === 'Enter' || e.key === ' ') && cursor) { e.preventDefault(); onSquare(cursor); }
    else if (e.key === 'Escape') { clearSelection(); cursor = 0; World.showCursor(0); }
  });

  /* ---- page controls ---- */
  const savePrefs = () => { store.set(PREFS, prefs); Sound.on = prefs.sound; World.pace = prefs.fast ? 2.2 : 1; };
  function openSetup() {
    prefs.seats.forEach((v, i) => $('seat' + i).value = v);
    $('resume').hidden = document.body.classList.contains('playing') || !(store.get(SAVE) || {}).moves?.length;
    $('cancel').hidden = !document.body.classList.contains('playing');
    if (!$('setup').open) $('setup').showModal();
  }
  $('setup').addEventListener('cancel', e => { if (!document.body.classList.contains('playing')) e.preventDefault(); });
  $('setupform').addEventListener('submit', e => {
    e.preventDefault(); Sound.unlock();
    prefs.seats = [0, 1, 2, 3].map(i => $('seat' + i).value); savePrefs();
    $('setup').close(); start(prefs.seats);
  });
  $('resume').onclick = () => { const s = store.get(SAVE); Sound.unlock(); $('setup').close(); start(s.seats, s.moves); };
  $('cancel').onclick = () => $('setup').close();
  $('new').onclick = openSetup;
  $('undo').onclick = undo; $('endundo').onclick = undo;
  $('again').onclick = () => { $('end').close(); openSetup(); };
  $('view').onclick = () => $('end').close();
  $('rotate').onclick = () => World.rotateQuarter();
  $('top').onclick = () => { top = !top; World.overhead(top); $('top').setAttribute('aria-pressed', top); };
  const moves = show => { document.body.classList.toggle('showmoves', show); $('moves').setAttribute('aria-pressed', show); };
  $('moves').onclick = () => moves(!document.body.classList.contains('showmoves'));
  $('options').onclick = () => $('opts').showModal();
  for (const k of ['sound', 'fast', 'follow']) { $(k).checked = prefs[k]; $(k).onchange = () => { prefs[k] = $(k).checked; savePrefs(); }; }

  /* ---- go ---- */
  (async () => {
    savePrefs();
    try { await Promise.race([document.fonts.load('600 40px Grenze'), new Promise(r => setTimeout(r, 1500))]); } catch (e) { /* fall back */ }
    try { World.init($('board'), E); }
    catch (e) { console.error(e); $('nogl').hidden = false; return; }
    game = new E.Game(); World.setPosition(game); refresh('');
    moves(innerWidth > 1180);
    openSetup();
  })();
  window.FourCrowns = { E, get game() { return game; }, get waiting() { return !!answer; }, get result() { return result; }, get history() { return history; }, start, World };
})();
