globalThis.window = globalThis; require(__dirname + '/../pp/engine.js'); const PP = globalThis.PP;
const txt = ev => ev.filter(e => e.t === 'text').map(e => e.msg).join(' | ');
function mk(sp, lv, mv) { const m = PP.makeMon(sp, lv); if (mv) m.moves = mv.map(id => ({ id, pp: PP.MOVES[id].pp, maxPp: PP.MOVES[id].pp })); return m; }
const id = n => Object.keys(PP.MOVES).find(k => PP.MOVES[k].name === n);
// reflect by side1
let b = PP.newBattle({ sides: [{ name: 'A', team: [mk('mew', 50, [id('막치기')])] }, { name: 'B', team: [mk('mew', 50, [id('리플렉터')])] }], seed: 1 });
let ev = PP.resolveTurn(b, [{ type: 'move', slot: 0 }, { type: 'move', slot: 0 }]); console.log('side1 reflect:', txt(ev), JSON.stringify(b.sides.map(s => s.screens)));
b = PP.newBattle({ sides: [{ name: 'A', team: [mk('mew', 50, [id('리플렉터')])] }, { name: 'B', team: [mk('mew', 50, [id('막치기')])] }], seed: 1 });
ev = PP.resolveTurn(b, [{ type: 'move', slot: 0 }, { type: 'move', slot: 0 }]); console.log('side0 reflect:', txt(ev), JSON.stringify(b.sides.map(s => s.screens)));
// light screen pikachu
b = PP.newBattle({ sides: [{ name: 'A', team: [mk('pikachu', 50, [id('빛의장막')])] }, { name: 'B', team: [mk('pikachu', 50, [id('빛의장막')])] }], seed: 1 });
ev = PP.resolveTurn(b, [{ type: 'move', slot: 0 }, { type: 'move', slot: 0 }]); console.log('both lightscreen:', txt(ev), JSON.stringify(b.sides.map(s => s.screens)));
// sleep by move
const slp = {}; for (let i = 0; i < 300; i++) { b = PP.newBattle({ sides: [{ name: 'A', team: [mk('bulbasaur', 50, [id('수면가루')])] }, { name: 'B', team: [mk('mew', 50, [id('리플렉터')])] }], seed: i + 1 });
  PP.resolveTurn(b, [{ type: 'move', slot: 0 }, { type: 'move', slot: 0 }]); if (b.sides[1].team[0].status !== 'slp') continue; let n = 0;
  while (b.sides[1].team[0].status === 'slp' && n < 10) { PP.resolveTurn(b, [{ type: 'move', slot: 0 }, { type: 'move', slot: 0 }]); n++; } slp[n] = (slp[n] || 0) + 1; }
console.log('sleep turns from 수면가루:', JSON.stringify(slp));
// magnet rise vs ground
b = PP.newBattle({ sides: [{ name: 'A', team: [mk('magnezone', 50, [id('자기부상')])] }, { name: 'B', team: [mk('palkia', 50, [id('대지의힘')])] }], seed: 1 });
ev = PP.resolveTurn(b, [{ type: 'move', slot: 0 }, { type: 'move', slot: 0 }]); console.log('magnet rise:', txt(ev));
// aura sphere never misses vs double team spam
b = PP.newBattle({ sides: [{ name: 'A', team: [mk('lucario', 50, [id('파동탄')])] }, { name: 'B', team: [mk('mew', 100, [id('망각술')])] }], seed: 3 });
b.sides[1].stages.eva = 6; let miss = 0; for (let i = 0; i < 20; i++) { ev = PP.resolveTurn(b, [{ type: 'move', slot: 0 }, { type: 'move', slot: 0 }]); if (/빗나|맞지/.test(txt(ev))) miss++; } console.log('aura sphere misses vs +6 eva:', miss);
// spacial rend crit rate
let crit = 0, n = 0; for (let i = 0; i < 400; i++) { b = PP.newBattle({ sides: [{ name: 'A', team: [mk('palkia', 50, [id('아공절단')])] }, { name: 'B', team: [mk('mew', 100, [id('망각술')])] }], seed: i + 1 });
  ev = PP.resolveTurn(b, [{ type: 'move', slot: 0 }, { type: 'move', slot: 0 }]); const d = ev.find(e => e.t === 'damage' && e.side === 1); if (d) { n++; if (d.crit) crit++; } } console.log('spacial rend crit', crit / n);
// shell smash, protect consecutive, recover, extremespeed priority
b = PP.newBattle({ sides: [{ name: 'A', team: [mk('squirtle', 50, [id('방어')])] }, { name: 'B', team: [mk('mew', 50, [id('막치기')])] }], seed: 2 });
let pr = []; for (let i = 0; i < 6; i++) { ev = PP.resolveTurn(b, [{ type: 'move', slot: 0 }, { type: 'move', slot: 0 }]); pr.push(/방어 태세/.test(txt(ev)) ? 'P' : '-'); } console.log('protect chain:', pr.join(''));
b = PP.newBattle({ sides: [{ name: 'A', team: [mk('lucario', 60, [id('신속')])] }, { name: 'B', team: [mk('mewtwo', 60, [id('염동력')])] }], seed: 2 });
ev = PP.resolveTurn(b, [{ type: 'move', slot: 0 }, { type: 'move', slot: 0 }]); console.log('extremespeed first:', ev.find(e => e.t === 'move').side === 0, ev.filter(e=>e.t==='damage').map(e=>e.side+':'+e.eff).join(','));
// ghost immune to normal? none here. Struggle vs ghost n/a. Life orb recoil
const lo = mk('mewtwo', 50, [id('사이코키네시스')]); lo.item = 'lifeorb';
b = PP.newBattle({ sides: [{ name: 'A', team: [lo] }, { name: 'B', team: [mk('mew', 50, [id('망각술')])] }], seed: 2 });
ev = PP.resolveTurn(b, [{ type: 'move', slot: 0 }, { type: 'move', slot: 0 }]); console.log('lifeorb:', txt(ev), b.sides[0].team[0].hp + '/' + b.sides[0].team[0].maxHp);
// light ball on non-pikachu irrelevant; solar beam charge
const sb = id('솔라빔'); b = PP.newBattle({ sides: [{ name: 'A', team: [mk('bulbasaur', 50, [sb, id('몸통박치기')]), mk('pikachu', 50)] }, { name: 'B', team: [mk('mew', 50, [id('망각술')])] }], seed: 2 });
ev = PP.resolveTurn(b, [{ type: 'move', slot: 0 }, { type: 'move', slot: 0 }]); console.log('solarbeam t1:', txt(ev), JSON.stringify(PP.validActions(b, 0)));
ev = PP.resolveTurn(b, [{ type: 'move', slot: 1 }, { type: 'move', slot: 0 }]); console.log('solarbeam t2:', txt(ev), 'pp', b.sides[0].team[0].moves[0].pp);
// confusion/flinch etc skip. hyper beam
b = PP.newBattle({ sides: [{ name: 'A', team: [mk('mewtwo', 70, [id('파괴광선')])] }, { name: 'B', team: [mk('dialga', 100, [id('망각술')])] }], seed: 2 });
ev = PP.resolveTurn(b, [{ type: 'move', slot: 0 }, { type: 'move', slot: 0 }]); ev = PP.resolveTurn(b, [{ type: 'move', slot: 0 }, { type: 'move', slot: 0 }]); console.log('hyperbeam recharge:', txt(ev));
// performance range edge: battle not over
b = PP.newBattle({ sides: [{ name: 'A', team: [mk('mew', 5)] }, { name: 'B', team: [mk('mew', 5)] }], seed: 2 }); console.log('perf fresh', PP.performance(b, 0), PP.performance(b, 1));
// forfeit at turn 0 perf
ev = PP.resolveTurn(b, [{ type: 'forfeit' }, { type: 'move', slot: 0 }]); console.log('perf after forfeit', PP.performance(b, 0), PP.performance(b, 1));
// starters at lv10 movesets
for (const s of ['pikachu', 'squirtle', 'bulbasaur']) { const m = PP.makeMon(s, 10); console.log('starter', s, m.moves.map(x => PP.MOVES[x.id].name + '(' + PP.MOVES[x.id].cat[0] + ')').join(',')); }
for (const s of Object.keys(PP.SPECIES)) for (const lv of [5, 10, 20, 30]) { const m = PP.makeMon(s, lv); const dmg = m.moves.filter(x => PP.MOVES[x.id].cat !== 'status').length; if (dmg < 2) console.log('few attacks:', s, lv, m.moves.map(x => PP.MOVES[x.id].name).join(',')); }
