// usage: node t1.js [path to engine.js]
globalThis.window = globalThis;
const path = process.argv[2] || require('path').join(process.env.PP_SRC || (__dirname + '/../../src'), 'engine.js');
require(path);
const PP = globalThis.PP;
const bugs = new Set(); const B = (m) => { const key = String(m).replace(/-?\d+/g, '#'); if (!bugs.has(key)) { bugs.add(key); console.log('BUG:', m); } };
let seed = 12345; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const txt = ev => ev.filter(e => e.t === 'text').map(e => e.msg).join(' | ');
function T(name, fn) { try { fn(); } catch (e) { B(name + ' threw: ' + (e.stack || e).toString().split('\n').slice(0, 3).join(' ')); } }

T('contract', () => {
  for (const k of ['TYPES','TYPE_KO','TYPE_COLOR','SPECIES','MOVES','ITEMS','GACHA','rollGacha','makeMon','recalc','gainExp','useItemOutside','expForWin','newBattle','resolveTurn','forceSwitch','validActions','aiChoose','performance','typeEff','tryEnhance'])
    if (PP[k] === undefined) B('PP.' + k + ' missing');
  const want = ['pikachu','squirtle','bulbasaur','lucario','mew','mewtwo','palkia','dialga','magnezone'];
  for (const w of want) if (!PP.SPECIES[w]) B('species missing ' + w);
  for (const s of Object.keys(PP.SPECIES)) { const d = PP.SPECIES[s];
    for (const f of ['id','name','types','base','learnset','rarity','catchRate']) if (d[f] === undefined) B(`species ${s} lacks ${f}`);
    for (const [lv, m] of d.learnset) if (!PP.MOVES[m]) B(`species ${s} learnset move ${m} missing`);
    for (const t of d.types) if (!PP.TYPES.includes(t)) B(`species ${s} bad type ${t}`);
    for (const t of PP.TYPES) { if (!PP.TYPE_KO[t]) B('TYPE_KO missing ' + t); if (!PP.TYPE_COLOR[t]) B('TYPE_COLOR missing ' + t); }
  }
  for (const [id, m] of Object.entries(PP.MOVES)) {
    if (m.id !== id) B('move id mismatch ' + id);
    for (const f of ['name','type','cat','power','acc','pp','priority','desc']) if (m[f] === undefined) B(`move ${id} lacks ${f}`);
    if (!PP.TYPES.includes(m.type)) B(`move ${id} bad type`);
    if (!/[가-힣]/.test(m.name)) B(`move ${id} name not Korean: ${m.name}`);
  }
  for (const [id, it] of Object.entries(PP.ITEMS)) {
    if (it.id !== id) B('item id mismatch ' + id);
    if (!it.name || !/[가-힣]/.test(it.name)) B('item name ' + id);
    if (!it.desc) B('item desc missing ' + id);
  }
  console.log('item kinds:', JSON.stringify(Object.values(PP.ITEMS).reduce((o, i) => ((o[i.kind] = o[i.kind] || []).push(i.id), o), {})));
  for (const k of ['normal','special']) { const g = PP.GACHA[k]; if (!g) { B('gacha ' + k); continue; }
    for (const [i, w] of g.pool) if (!PP.ITEMS[i]) B(`gacha ${k} item ${i} missing`);
    const cnt = {}; for (let i = 0; i < 20000; i++) { const r = PP.rollGacha(k, rnd); if (!PP.ITEMS[r]) B('rollGacha returned ' + r); cnt[r] = (cnt[r] || 0) + 1; }
    console.log('gacha', k, g.price, JSON.stringify(cnt));
  }
  const te = [['electric',['water'],2],['electric',['ground'],0],['ground',['electric','steel'],4],['fighting',['psychic'],0.5],['ghost',['normal'],0],['dragon',['fairy'],0],['water',['water','dragon'],0.25],['psychic',['steel'],0.5],['fighting',['steel','psychic'],1]];
  for (const [a, d, e] of te) if (PP.typeEff(a, d) !== e) B(`typeEff ${a} vs ${d} = ${PP.typeEff(a, d)} expected ${e}`);
});
const SP = Object.keys(PP.SPECIES);

T('makeMon', () => {
  for (const s of SP) for (const lv of [1, 5, 10, 30, 50, 100]) {
    const m = PP.makeMon(s, lv, rnd);
    for (const f of ['uid','species','level','exp','hp','maxHp','stats','moves','status','item']) if (m[f] === undefined) B(`mon lacks ${f}`);
    if (m.hp !== m.maxHp || !(m.maxHp > 0)) B(`makeMon ${s} ${lv} hp ${m.hp}/${m.maxHp}`);
    if (!m.moves.length || m.moves.length > 4) B(`makeMon ${s} lv${lv} moves=${m.moves.length}`);
    for (const k of ['atk','def','spa','spd','spe']) if (!(m.stats[k] > 0) || !Number.isInteger(m.stats[k])) B(`stat ${s} ${k}=${m.stats[k]}`);
    if (new Set(m.moves.map(x => x.id)).size !== m.moves.length) B(`makeMon ${s} lv${lv} duplicate moves`);
    if (!m.moves.some(x => PP.MOVES[x.id].cat !== 'status')) B(`makeMon ${s} lv${lv} has no damaging move: ${m.moves.map(x => x.id)}`);
  }
  const u = new Set(); for (let i = 0; i < 500; i++) u.add(PP.makeMon('pikachu', 5).uid); if (u.size < 500) B('makeMon uid collisions: ' + (500 - u.size));
});
T('gainExp', () => {
  const m = PP.makeMon('pikachu', 5, rnd); const r = PP.gainExp(m, 100000); console.log('gainExp 1e5 ->', m.level, JSON.stringify(r)); if (m.level > 100) B('level > 100');
  if (m.moves.length > 4) B('gainExp moves > 4'); if (m.hp > m.maxHp) B('hp>max after gainExp');
  const m2 = PP.makeMon('pikachu', 100, rnd); PP.gainExp(m2, 1e7); if (m2.level !== 100) B('lv100 gainExp changed level ' + m2.level);
  const m3 = PP.makeMon('mew', 10, rnd); m3.hp = 0; PP.gainExp(m3, 5000); if (m3.hp !== 0) B('gainExp level-up revived fainted mon (hp ' + m3.hp + ')');
  for (const s of SP) { const e = PP.expForWin(PP.makeMon(s, 20, rnd)); if (!(e > 0) || !Number.isFinite(e)) B('expForWin ' + s + ' ' + e); }
});
T('useItemOutside', () => {
  for (const it of Object.keys(PP.ITEMS)) {
    const k = PP.ITEMS[it].kind;
    const m = PP.makeMon('mew', 30, rnd); m.hp = 1; m.status = 'par'; m.moves.forEach(x => x.pp = 0);
    const r = PP.useItemOutside(m, it);
    if (!r || typeof r.ok !== 'boolean' || typeof r.msg !== 'string') B('useItemOutside bad result ' + it);
    if (m.hp > m.maxHp) B('overheal ' + it);
    const f = PP.makeMon('mew', 30, rnd); f.hp = 0;
    const r2 = PP.useItemOutside(f, it); if (k === 'heal' && r2.ok && f.hp > 0) B('heal item ' + it + ' revived fainted mon outside');
    if (k === 'revive' && !(f.hp > 0)) B('revive ' + it + ' did not revive');
    const full = PP.makeMon('mew', 30, rnd); const r3 = PP.useItemOutside(full, it); if (k === 'heal' && r3.ok) B('heal ' + it + ' ok:true on full-hp mon (item wasted)');
    if (k === 'revive' && r3.ok) B('revive ' + it + ' ok:true on non-fainted mon');
  }
  const c = Object.keys(PP.ITEMS).find(k => PP.ITEMS[k].kind === 'levelup');
  if (c) { const m = PP.makeMon('mew', 100, rnd); const r = PP.useItemOutside(m, c); if (r.ok) B('rare candy ok on lv100'); }
});

function team(n, lvs) { const t = []; for (let i = 0; i < n; i++) t.push(PP.makeMon(SP[Math.floor(rnd() * SP.length)], lvs[0] + Math.floor(rnd() * (lvs[1] - lvs[0] + 1)), rnd)); return t; }
function checkBattle(b) {
  for (let s = 0; s < 2; s++) { const sd = b.sides[s];
    for (const m of sd.team) { if (m.hp < 0 || m.hp > m.maxHp || !Number.isInteger(m.hp)) B(`hp out of range ${m.hp}/${m.maxHp}`);
      for (const mv of m.moves) if (mv.pp < 0) B('pp<0'); }
    for (const [k, v] of Object.entries(sd.stages || {})) if (v > 6 || v < -6) B('stage out of range ' + k + v);
    if (!b.over && !b.needSwitch[s] && sd.team[sd.active].hp <= 0) B('active fainted but needSwitch false and not over');
  }
}
const evTypes = new Set(['text','move','damage','heal','status','stat','faint','switch','ball','end']);
function checkEvents(ev) { if (!Array.isArray(ev)) { B('events not array'); return; }
  for (const e of ev) { if (!evTypes.has(e.t)) B('unknown event t=' + e.t); if (e.t === 'text' && typeof e.msg !== 'string') B('text event no msg');
    if (e.t === 'text' && /undefined|NaN|null|\[object/.test(e.msg)) B('text contains undefined/NaN: ' + e.msg);
    if (e.t === 'text' && /[a-z]{4,}/.test(e.msg.replace(/[A-Z]/g,''))) B('text has english: ' + e.msg);
    if (e.t === 'damage' && (e.hp == null || e.maxHp == null || isNaN(e.hp))) B('damage event bad hp ' + JSON.stringify(e)); }
  const ends = ev.filter(e => e.t === 'end'); if (ends.length > 1) B('multiple end events'); if (ends.length && ev[ev.length - 1].t !== 'end') B('events after end: ' + JSON.stringify(ev.slice(ev.indexOf(ends[0]) + 1)).slice(0, 200));
}
function runBattle(opts) {
  const t0 = opts.t0 || team(3, opts.lv || [5, 60]), t1 = opts.t1 || team(3, opts.lv || [5, 60]);
  const orig = JSON.stringify(t0);
  const b = PP.newBattle({ sides: [{ name: 'A', team: t0 }, { name: 'B', team: t1 }], seed: opts.seed || 1, wild: !!opts.wild });
  JSON.stringify(b);
  const actions = []; let guard = 0;
  while (!b.over && guard++ < 500) {
    for (let s = 0; s < 2; s++) if (b.needSwitch[s] && !b.over) {
      const a = PP.aiChoose(b, s, opts.ai || 'normal'); if (!a || a.type !== 'switch') { B('aiChoose under needSwitch returned ' + JSON.stringify(a)); return null; }
      actions.push(['fs', s, a.index]); const ev = PP.forceSwitch(b, s, a.index); checkEvents(ev); }
    if (b.over) break;
    if (b.needSwitch[0] || b.needSwitch[1]) { B('needSwitch still set after forceSwitch'); return null; }
    const acts = [0, 1].map(s => opts.pick ? opts.pick(b, s) : PP.aiChoose(b, s, opts.ai || 'normal'));
    for (let s = 0; s < 2; s++) { const v = PP.validActions(b, s); const a = acts[s];
      if (a.type === 'move' && v.moves.some(x => x) && !v.moves[a.slot]) B('ai chose invalid move slot ' + a.slot + ' ' + JSON.stringify(v));
      if (a.type === 'switch' && !v.switches.includes(a.index)) B('ai chose invalid switch'); }
    actions.push(['t', acts]);
    if (opts.midJson && b.turn === 3) { const j = JSON.parse(JSON.stringify(b)); for (const k of Object.keys(b)) delete b[k]; Object.assign(b, j); }
    let ev; try { ev = PP.resolveTurn(b, acts); } catch (e) { B('resolveTurn throws: ' + e.stack.split('\n').slice(0, 3).join(' ')); return null; }
    checkEvents(ev); checkBattle(b);
    if (ev.some(e => e.t === 'end') && !b.over) B('end event but not over');
    if (b.over && !ev.some(e => e.t === 'end')) B('over but no end event');
  }
  if (JSON.stringify(t0) !== orig) B('battle mutated original team objects');
  if (!b.over) B('battle not over after 500 turns ' + JSON.stringify(b.sides.map(s => s.team.map(m => m.species + ':' + m.hp + ':' + m.moves.map(x => x.id + x.pp)))));
  if (b.over && b.winner !== null && b.sides[1 - b.winner].team.some(m => m.hp > 0)) B('winner set but loser has living mons');
  return { b, actions };
}
T('battles', () => {
  let wins = [0, 0, 0], turns = 0; const t0 = Date.now();
  for (let i = 0; i < 600; i++) { const r = runBattle({ seed: i + 1, ai: ['easy','normal','hard'][i % 3], lv: i % 2 ? [5, 100] : [1, 15] }); if (!r) continue; wins[r.b.winner == null ? 2 : r.b.winner]++; turns += r.b.turn;
    const p0 = PP.performance(r.b, 0), p1 = PP.performance(r.b, 1); if (!(p0 >= 0 && p0 <= 1 && p1 >= 0 && p1 <= 1)) B('performance out of range ' + p0 + ' ' + p1);
    if (r.b.winner === 0 && p0 < p1) B('winner perf < loser perf ' + p0 + ' ' + p1); }
  console.log('600 battles', wins, 'avg turns', (turns / 600).toFixed(1), (Date.now() - t0) + 'ms');
  // hard vs easy
  let hw = 0; for (let i = 0; i < 200; i++) { seed = 5000 + i; const ta = team(3, [30, 30]), tb = JSON.parse(JSON.stringify(ta));
    const r = runBattle({ t0: ta, t1: tb, seed: i, pick: (b, s) => PP.aiChoose(b, s, s ? 'easy' : 'hard') }); if (r && r.b.winner === 0) hw++; }
  console.log('hard vs easy mirror win rate', hw / 200);
  // random legal actions incl. switch/items
  for (let i = 0; i < 300; i++) { const r = runBattle({ seed: 900 + i, pick: (b, s) => { const v = PP.validActions(b, s); const o = [];
      v.moves.forEach((x, j) => x && o.push({ type: 'move', slot: j })); v.switches.forEach(j => o.push({ type: 'switch', index: j }));
      if (v.canItem) o.push({ type: 'item', item: Object.keys(PP.ITEMS).filter(k => ['heal','cure','pp','revive'].includes(PP.ITEMS[k].kind))[Math.floor(rnd() * 4)], target: Math.floor(rnd() * 3) });
      if (!o.length) return { type: 'move', slot: 0 }; return o[Math.floor(rnd() * o.length)]; } }); }
});
T('determinism', () => {
  for (let i = 0; i < 40; i++) {
    seed = 999 + i; const ta = team(3, [10, 70]), tb = team(3, [10, 70]);
    const r1 = runBattle({ t0: JSON.parse(JSON.stringify(ta)), t1: JSON.parse(JSON.stringify(tb)), seed: 77 + i });
    const r2 = runBattle({ t0: JSON.parse(JSON.stringify(ta)), t1: JSON.parse(JSON.stringify(tb)), seed: 77 + i, midJson: true });
    if (r1 && r2 && (JSON.stringify(r1.actions) !== JSON.stringify(r2.actions) || r1.b.winner !== r2.b.winner || r1.b.turn !== r2.b.turn)) { B('non-deterministic or JSON round-trip changes result (seed ' + (77 + i) + ')'); break; }
  }
  const b = PP.newBattle({ sides: [{ name: 'A', team: team(3, [10, 20]) }, { name: 'B', team: team(3, [10, 20]) }], seed: 5 });
  if (typeof b.rng === 'function') B('battle.rng is a function (not JSON-safe)');
});
T('struggle', () => {
  const a = PP.makeMon('pikachu', 30, rnd), d = PP.makeMon('squirtle', 30, rnd); a.moves.forEach(m => m.pp = 0);
  const b = PP.newBattle({ sides: [{ name: 'A', team: [a] }, { name: 'B', team: [d] }], seed: 3 });
  const v = PP.validActions(b, 0); console.log('validActions all PP 0:', JSON.stringify(v)); const ai = PP.aiChoose(b, 0); console.log('ai w/ no pp:', JSON.stringify(ai));
  const ev = PP.resolveTurn(b, [ai, { type: 'move', slot: 0 }]); if (!/발버둥/.test(txt(ev))) B('no 발버둥 when all PP 0: ' + txt(ev));
  const b2 = PP.newBattle({ sides: [{ name: 'A', team: [JSON.parse(JSON.stringify(a))] }, { name: 'B', team: [d] }], seed: 3 });
  const ev2 = PP.resolveTurn(b2, [{ type: 'move', slot: 0 }, { type: 'move', slot: 0 }]); if (!/발버둥/.test(txt(ev2))) B('UI-style {move,slot:0} with all PP 0 does not struggle: ' + txt(ev2));
});
T('items in battle', () => {
  const a = PP.makeMon('pikachu', 30, rnd), a2 = PP.makeMon('mew', 30, rnd), d = PP.makeMon('squirtle', 30, rnd); a2.hp = 0;
  const b = PP.newBattle({ sides: [{ name: 'A', team: [a, a2] }, { name: 'B', team: [d] }], seed: 3 });
  const heal = Object.keys(PP.ITEMS).find(k => PP.ITEMS[k].kind === 'heal'); const rev = Object.keys(PP.ITEMS).find(k => PP.ITEMS[k].kind === 'revive');
  const v = PP.validActions(b, 0); if (v.switches.includes(1)) B('validActions allows switch to fainted mon');
  const ev = PP.resolveTurn(b, [{ type: 'item', item: heal, target: 1 }, { type: 'move', slot: 0 }]);
  if (b.sides[0].team[1].hp > 0) B('potion revived fainted mon in battle'); console.log('heal on fainted ->', txt(ev));
  if (rev) { const ev2 = PP.resolveTurn(b, [{ type: 'item', item: rev, target: 1 }, { type: 'move', slot: 0 }]); console.log('revive ->', b.sides[0].team[1].hp, txt(ev2)); }
  // hold items
  for (const it of Object.keys(PP.ITEMS).filter(k => PP.ITEMS[k].kind === 'hold')) { const x = PP.makeMon('mewtwo', 50, rnd); x.item = it;
    for (let i = 0; i < 5; i++) runBattle({ t0: [x, PP.makeMon('mew', 50, rnd)], t1: team(2, [40, 60]), seed: i }); }
  // item not in ITEMS
  try { PP.resolveTurn(PP.newBattle({ sides: [{ name: 'A', team: [PP.makeMon('mew', 9)] }, { name: 'B', team: [PP.makeMon('mew', 9)] }], seed: 1 }), [{ type: 'item', item: 'nope', target: 0 }, { type: 'move', slot: 0 }]); } catch (e) { B('unknown item id throws in resolveTurn'); }
});
T('wild/balls', () => {
  for (const ball of Object.keys(PP.ITEMS).filter(k => PP.ITEMS[k].kind === 'ball')) {
    let caught = 0; for (let i = 0; i < 200; i++) { const w = PP.makeMon(SP[i % SP.length], 20, rnd); w.hp = Math.max(1, Math.floor(w.maxHp * 0.3));
      const b = PP.newBattle({ sides: [{ name: 'A', team: [PP.makeMon('pikachu', 30, rnd)] }, { name: '야생', team: [w] }], seed: i + 1, wild: true });
      const ev = PP.resolveTurn(b, [{ type: 'ball', item: ball }, PP.aiChoose(b, 1)]); checkEvents(ev);
      const be = ev.find(e => e.t === 'ball'); if (!be) { B('no ball event for ' + ball); break; }
      if (be.caught) { caught++; if (!b.over || b.winner !== 0) B('caught but battle not over/winner!=0'); if (ev.some(e => e.t === 'damage' && e.side === 0)) B('wild attacked after being caught'); } }
    console.log('ball', ball, 'catch rate @30%hp lv20 avg species:', caught / 200);
  }
  const b = PP.newBattle({ sides: [{ name: 'A', team: [PP.makeMon('pikachu', 30, rnd)] }, { name: '야생', team: [PP.makeMon('mew', 5, rnd)] }], seed: 1, wild: true });
  const ev = PP.resolveTurn(b, [{ type: 'run' }, { type: 'move', slot: 0 }]); const end = ev.find(e => e.t === 'end'); console.log('run ->', JSON.stringify(end), b.over, b.winner);
  if (!end || end.winner !== null || end.reason !== 'run') B('run end event wrong: ' + JSON.stringify(end));
  // wild KO -> winner 0
  const r = runBattle({ wild: true, t0: [PP.makeMon('mewtwo', 80, rnd)], t1: [PP.makeMon('pikachu', 5, rnd)], seed: 2 }); if (r && r.b.winner !== 0) B('wild KO winner ' + r.b.winner);
  const b2 = PP.newBattle({ sides: [{ name: 'A', team: [PP.makeMon('pikachu', 30, rnd)] }, { name: 'B', team: [PP.makeMon('mew', 5, rnd)] }], seed: 1 });
  const ev2 = PP.resolveTurn(b2, [{ type: 'ball', item: 'pokeball' }, { type: 'move', slot: 0 }]); if (ev2.some(e => e.t === 'ball' && e.caught)) B('ball catches in trainer battle');
  const b3 = PP.newBattle({ sides: [{ name: 'A', team: [PP.makeMon('pikachu', 30, rnd)] }, { name: 'B', team: [PP.makeMon('mew', 5, rnd)] }], seed: 1 });
  const ev3 = PP.resolveTurn(b3, [{ type: 'forfeit' }, { type: 'move', slot: 0 }]); const e3 = ev3.find(e => e.t === 'end'); if (!e3 || e3.winner !== 1 || !b3.over) B('forfeit wrong: ' + JSON.stringify(e3));
  if (ev3.some(e => e.t === 'damage')) B('moves executed on forfeit turn');
});
T('double KO', () => {
  for (let i = 0; i < 300; i++) { const a = PP.makeMon('mewtwo', 50, rnd), d = PP.makeMon('mewtwo', 50, rnd); a.hp = 1; d.hp = 1; a.status = 'psn'; d.status = 'psn';
    const b = PP.newBattle({ sides: [{ name: 'A', team: [a] }, { name: 'B', team: [d] }], seed: i });
    const sw = Object.keys(PP.MOVES).find(k => PP.MOVES[k].cat === 'status' && PP.MOVES[k].type === 'psychic') || Object.keys(PP.MOVES).find(k => PP.MOVES[k].cat === 'status');
    b.sides[0].team[0].moves = [{ id: sw, pp: 5, maxPp: 5 }]; b.sides[1].team[0].moves = [{ id: sw, pp: 5, maxPp: 5 }];
    const ev = PP.resolveTurn(b, [{ type: 'move', slot: 0 }, { type: 'move', slot: 0 }]); checkEvents(ev);
    if (!b.over) { B('both poisoned 1hp: not over ' + txt(ev)); break; }
    if (i === 0) console.log('double KO end:', JSON.stringify(ev.find(e => e.t === 'end')), 'winner', b.winner);
  }
  // double KO with remaining mons -> both needSwitch
  const a = [PP.makeMon('mew', 50, rnd), PP.makeMon('mew', 50, rnd)], d = [PP.makeMon('mew', 50, rnd), PP.makeMon('mew', 50, rnd)];
  a[0].hp = 1; d[0].hp = 1; a[0].status = 'psn'; d[0].status = 'psn';
  const b = PP.newBattle({ sides: [{ name: 'A', team: a }, { name: 'B', team: d }], seed: 9 });
  const st = Object.keys(PP.MOVES).find(k => PP.MOVES[k].cat === 'status' && !PP.MOVES[k].heal && !/recover|roost|rest|자가|HP/.test(k + PP.MOVES[k].desc));
  b.sides[0].team[0].moves = [{ id: st, pp: 5, maxPp: 5 }]; b.sides[1].team[0].moves = [{ id: st, pp: 5, maxPp: 5 }];
  PP.resolveTurn(b, [{ type: 'move', slot: 0 }, { type: 'move', slot: 0 }]);
  if (!(b.needSwitch[0] && b.needSwitch[1])) B('double faint w/ reserves: needSwitch=' + JSON.stringify(b.needSwitch) + ' (status move ' + st + ')');
});
T('status', () => {
  const slp = {}; for (let i = 0; i < 200; i++) { const a = PP.makeMon('dialga', 60, rnd), d = PP.makeMon('palkia', 60, rnd); a.status = 'slp';
    const b = PP.newBattle({ sides: [{ name: 'A', team: [a] }, { name: 'B', team: [d] }], seed: i + 7 }); let n = 0;
    while (b.sides[0].team[0].status === 'slp' && !b.over && n < 10) { PP.resolveTurn(b, [{ type: 'move', slot: 0 }, { type: 'move', slot: PP.validActions(b, 1).moves.findIndex(x => x) }]); n++; } slp[n] = (slp[n] || 0) + 1; }
  console.log('sleep lengths (status preset slp, no counter):', JSON.stringify(slp));
  let skip = 0, N = 400; for (let i = 0; i < N; i++) { const a = PP.makeMon('mew', 50, rnd); a.status = 'par'; const d = PP.makeMon('mew', 100, rnd);
    const b = PP.newBattle({ sides: [{ name: 'A', team: [a] }, { name: 'B', team: [d] }], seed: i });
    const ev = PP.resolveTurn(b, [{ type: 'move', slot: 0 }, { type: 'move', slot: 0 }]); if (!ev.some(e => e.t === 'move' && e.side === 0)) skip++; }
  console.log('par full-para rate', skip / N);
  const a = PP.makeMon('mew', 50, rnd); a.status = 'frz'; const b = PP.newBattle({ sides: [{ name: 'A', team: [a] }, { name: 'B', team: [PP.makeMon('mew', 50, rnd)] }], seed: 1 });
  let n = 0; while (b.sides[0].team[0].status === 'frz' && n < 60 && !b.over) { PP.resolveTurn(b, [{ type: 'move', slot: 0 }, { type: 'move', slot: 0 }]); n++; } if (n >= 60) B('freeze never thaws');
});
T('recharge', () => {
  const id = Object.keys(PP.MOVES).find(k => /시간의포효/.test(PP.MOVES[k].name)); if (!id) { B('시간의포효 missing'); return; }
  const a = PP.makeMon('dialga', 60, rnd); a.moves = [{ id, pp: 5, maxPp: 5 }]; const d = PP.makeMon('mew', 100, rnd); const d2 = PP.makeMon('mew', 100, rnd);
  const b = PP.newBattle({ sides: [{ name: 'A', team: [a, PP.makeMon('pikachu', 50, rnd)] }, { name: 'B', team: [d, d2] }], seed: 11 });
  let e1; for (let k = 0; k < 10; k++) { e1 = PP.resolveTurn(b, [{ type: 'move', slot: 0 }, { type: 'move', slot: 0 }]); if (e1.some(e => e.t === 'damage' && e.side === 1)) break; }
  const v = PP.validActions(b, 0); console.log('after roar validActions', JSON.stringify(v)); const pp = b.sides[0].team[0].moves[0].pp;
  const e2 = PP.resolveTurn(b, [PP.aiChoose(b, 0), { type: 'move', slot: 0 }]);
  if (b.sides[0].team[0].moves[0].pp !== pp) B('recharge turn consumed PP'); console.log('recharge turn:', txt(e2));
  if (e2.some(e => e.t === 'move' && e.side === 0)) B('dialga acted during recharge turn');
});
T('stages', () => {
  const sd = Object.keys(PP.MOVES).find(k => /칼춤/.test(PP.MOVES[k].name)); if (!sd) { B('칼춤 missing'); return; }
  const a = PP.makeMon('lucario', 60, rnd); a.moves = [{ id: sd, pp: 20, maxPp: 20 }]; const d = PP.makeMon('mew', 100, rnd); d.moves = [{ id: sd, pp: 20, maxPp: 20 }];
  const b = PP.newBattle({ sides: [{ name: 'A', team: [a] }, { name: 'B', team: [d] }], seed: 11 });
  for (let i = 0; i < 5; i++) { const ev = PP.resolveTurn(b, [{ type: 'move', slot: 0 }, { type: 'move', slot: 0 }]); if (i === 4) console.log('5th 칼춤:', txt(ev)); }
  if (b.sides[0].stages.atk !== 6) B('atk stage after 5 swords dance = ' + b.sides[0].stages.atk);
});
T('forceSwitch edge', () => {
  const b = PP.newBattle({ sides: [{ name: 'A', team: team(3, [10, 10]) }, { name: 'B', team: team(3, [10, 10]) }], seed: 1 });
  try { const ev = PP.forceSwitch(b, 0, 1); if (b.sides[0].active === 1) B('forceSwitch works when needSwitch false (free switch)'); } catch (e) {}
  b.sides[0].team[0].hp = 0; b.needSwitch[0] = true; try { PP.forceSwitch(b, 0, 0); if (b.sides[0].active === 0 && !b.needSwitch[0]) B('forceSwitch to fainted mon allowed'); } catch (e) {}
  try { PP.forceSwitch(b, 0, 9); if (!b.needSwitch[0]) B('forceSwitch index 9 accepted'); } catch (e) { B('forceSwitch bad index throws'); }
});
T('switch action', () => {
  const b = PP.newBattle({ sides: [{ name: 'A', team: team(3, [30, 30]) }, { name: 'B', team: team(3, [30, 30]) }], seed: 4 });
  const ev = PP.resolveTurn(b, [{ type: 'switch', index: 1 }, { type: 'move', slot: 0 }]); if (b.sides[0].active !== 1) B('switch action did not switch');
  const iS = ev.findIndex(e => e.t === 'switch'), iM = ev.findIndex(e => e.t === 'move'); if (iM >= 0 && iS > iM) B('switch happened after opponent move');
  const ev2 = PP.resolveTurn(b, [{ type: 'switch', index: 1 }, { type: 'move', slot: 0 }]); console.log('switch to self ->', txt(ev2));
});
if (PP.tryEnhance) T('tryEnhance', () => { console.log('tryEnhance src:', PP.tryEnhance.toString().slice(0, 400)); });
console.log('DONE, bugs:', bugs.size);
