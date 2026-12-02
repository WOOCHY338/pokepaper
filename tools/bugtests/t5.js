globalThis.window = globalThis; require(__dirname + '/../pp/engine.js'); const PP = globalThis.PP;
const W = PP.WILD_LIST; const stat = {};
for (const st of ['pikachu', 'squirtle', 'bulbasaur']) for (let i = 0; i < 300; i++) {
  const sp = W[i % W.length]; const me = PP.makeMon(st, 10), wild = PP.makeMon(sp, 8 + (i % 6));
  const b = PP.newBattle({ sides: [{ name: 'A', team: [me] }, { name: '야생', team: [wild] }], seed: i + 1, wild: true });
  let turns = 0, myHits = 0, myMiss = 0, wildStatus = 0, zero = 0;
  while (!b.over && turns < 60) { turns++;
    const v = PP.validActions(b, 0); const m = b.sides[0].team[0];
    // human-ish: pick strongest damaging move
    let best = 0, bp = -1; m.moves.forEach((x, j) => { const M = PP.MOVES[x.id]; if (v.moves[j] && M.cat !== 'status' && M.power * PP.typeEff(M.type, PP.SPECIES[sp].types) > bp) { bp = M.power * PP.typeEff(M.type, PP.SPECIES[sp].types); best = j; } });
    const ev = PP.resolveTurn(b, [{ type: 'move', slot: best }, PP.aiChoose(b, 1, 'easy')]);
    const t = ev.filter(e => e.t === 'text').map(e => e.msg).join('|');
    if (ev.some(e => e.t === 'damage' && e.side === 1)) myHits++; else zero++;
    if (/빗나|맞지 않/.test(t)) myMiss++;
  }
  const k = st + ' vs ' + sp; const s = stat[k] = stat[k] || { n: 0, turns: 0, zero: 0, miss: 0, stall: 0 };
  s.n++; s.turns += turns; s.zero += zero / turns; s.miss += myMiss; if (turns >= 60) s.stall++;
}
for (const [k, s] of Object.entries(stat)) console.log(k.padEnd(24), 'avgTurns', (s.turns / s.n).toFixed(1), 'noDmgTurn%', (100 * s.zero / s.n).toFixed(0), 'missesPerBattle', (s.miss / s.n).toFixed(1), 'stalled60', s.stall);
