// 대전 밸런스(newBattle({ balance:true })) 점검: 배틀 안 능력치만 바뀌는지, 결정성, 압축 범위, 궁극기 게이지, 승률 대충
// 사용: node tools/bugtests/t9_balance.js
const L = require('./load');
const PP = L.load('engine.js');
const { test, ok, done, seeded } = L;
const J = x => JSON.stringify(x);
const bst = o => o.hp + o.atk + o.def + o.spa + o.spd + o.spe;
function mon(sp, lv, enh, seed) { const m = PP.makeMon(sp, lv, seeded(seed)); m.enh = enh | 0; PP.recalc(m); m.hp = m.maxHp; return m; }
function run(b, cap) {
  let g = 0, evs = [];
  while (!b.over && g++ < (cap || 400)) {
    for (let s = 0; s < 2; s++) if (b.needSwitch[s] && !b.over) evs = evs.concat(PP.forceSwitch(b, s, PP.aiChoose(b, s, 'hard').index));
    if (b.over) break;
    evs = evs.concat(PP.resolveTurn(b, [PP.aiChoose(b, 0, 'hard'), PP.aiChoose(b, 1, 'hard')]));
  }
  return evs;
}

test('API 있음 + 원작 종족값(SPECIES.base)은 그대로', () => {
  ok(PP.BALANCE && typeof PP.battleStats === 'function' && typeof PP.balancedBase === 'function' && typeof PP.battleLevel === 'function', 'API 없음');
  ok(J(PP.SPECIES.groudon_primal.base) === J({ hp: 100, atk: 180, def: 160, spa: 150, spd: 90, spe: 90 }), '원시그란돈 종족값이 바뀜');
  ok(PP.SPECIES.zygarde.base.hp === 216, '지가르데 HP 종족값이 바뀜');
});

test('압축 범위: 모든 종 대전 종족값 합 400~545, 한 능력치 140 이하, 순서는 대체로 유지', () => {
  for (const id of Object.keys(PP.SPECIES)) {
    if (PP.SPECIES[id].dittoTf) continue;   // 메타몽은 변신해서 싸움 (자기 능력치는 일부러 낮음)
    const b = PP.balancedBase(id), t = bst(b);
    ok(t >= 400 && t <= 545, id + ' 대전 종족값 합 ' + t);
    for (const k in b) ok(b[k] > 0 && b[k] <= 140, id + ' ' + k + ' ' + b[k]);
  }
  ok(bst(PP.balancedBase('charizard')) > bst(PP.balancedBase('charmander')), '리자몽이 파이리보다 약함');
  ok(bst(PP.balancedBase('mewtwo')) > bst(PP.balancedBase('charizard')), '뮤츠가 리자몽보다 약함');
  ok(bst(PP.balancedBase('groudon_primal')) >= bst(PP.balancedBase('groudon')), '원시그란돈이 그란돈보다 약함');
});

test('레벨 압축: 단조 증가, 50은 그대로, 차이 작음', () => {
  let prev = 0;
  for (let l = 1; l <= 100; l++) { const e = PP.battleLevel(l); ok(e >= prev, 'Lv' + l + ' → ' + e + ' 역전'); prev = e; }
  ok(PP.battleLevel(50) === 50, 'Lv50 → ' + PP.battleLevel(50));
  ok(PP.battleLevel(100) - PP.battleLevel(10) <= 10, 'Lv10~100 차이 ' + (PP.battleLevel(100) - PP.battleLevel(10)));
});

test('balance 없으면 예전과 똑같음, 있으면 배틀 안 능력치만 바뀜 (원본 팀·makeMon 결과 안 바뀜)', () => {
  const t0 = [mon('charizard', 30, 0, 1), mon('pikachu', 12, 0, 2)], t1 = [mon('groudon_primal', 90, 10, 3)];
  const snap = J([t0, t1]);
  const b0 = PP.newBattle({ sides: [{ name: 'A', team: t0 }, { name: 'B', team: t1 }], seed: 5 });
  ok(!b0.balance && b0.sides[0].team[0].maxHp === t0[0].maxHp && J(b0.sides[1].team[0].stats) === J(t1[0].stats), 'balance 없이도 능력치가 바뀜');
  ok(b0.sides[0].team.every(m => m.blv == null), 'balance 없는데 blv 있음');
  const b1 = PP.newBattle({ sides: [{ name: 'A', team: t0 }, { name: 'B', team: t1 }], seed: 5, balance: true });
  ok(b1.balance === true, 'b.balance 없음');
  const g = b1.sides[1].team[0], bs = PP.battleStats(t1[0]);
  ok(J(g.stats) === J(bs.stats) && g.maxHp === bs.maxHp && g.hp === bs.maxHp && g.blv === bs.level && g.level === 90, '배틀 능력치가 battleStats와 다름 ' + J(g));
  ok(J([t0, t1]) === snap, '원본 팀이 바뀜');
  // HP 비율 유지 + 기절은 0 유지
  const half = mon('lucario', 60, 3, 9); half.hp = Math.floor(half.maxHp / 2);
  const dead = mon('mew', 60, 0, 10); dead.hp = 0;
  const b2 = PP.newBattle({ sides: [{ name: 'A', team: [half, dead] }, { name: 'B', team: [mon('mewtwo', 50, 0, 11)] }], seed: 1, balance: true });
  const h = b2.sides[0].team[0];
  ok(Math.abs(h.hp / h.maxHp - 0.5) < 0.02, 'HP 비율 안 유지 ' + h.hp + '/' + h.maxHp);
  ok(b2.sides[0].team[1].hp === 0, '기절한 포켓몬이 살아남');
});

test('밸런스 배틀: 결정적 + JSON 왕복 후에도 같은 결과 + 이벤트 정상', () => {
  const mk = () => [['charizard', 'blastoise', 'venusaur'].map((s, i) => mon(s, 35, 0, i + 1)), ['rayquaza_mega', 'zygarde', 'mewtwo_mega_y'].map((s, i) => mon(s, 95, 10, i + 7))];
  const [a1, b1] = mk(), [a2, b2] = mk();
  const x = PP.newBattle({ sides: [{ name: 'A', team: a1 }, { name: 'B', team: b1 }], seed: 77, balance: true });
  const y = PP.newBattle({ sides: [{ name: 'A', team: a2 }, { name: 'B', team: b2 }], seed: 77, balance: true });
  run(x, 3); run(y, 3);
  const z = JSON.parse(JSON.stringify(y));   // 온라인처럼 직렬화
  const ex = run(x), ez = run(z);
  ok(x.over && z.over, '안 끝남');
  ok(x.winner === z.winner && x.turn === z.turn && J(x.log.slice(-20)) === J(z.log.slice(-20)), '결과가 다름 ' + x.winner + '/' + z.winner);
  ok(ex.every(e => e.t !== 'damage' || (Number.isFinite(e.amount) && e.amount >= 0 && e.hp >= 0 && e.hp <= e.maxHp)), '이상한 데미지 이벤트');
});

test('궁극기 게이지: 밸런스 배틀에서만 맞은 쪽도 참', () => {
  const go = balance => {
    const b = PP.newBattle({ sides: [{ name: 'A', team: [mon('mewtwo', 50, 0, 1)] }, { name: 'B', team: [mon('blastoise', 50, 0, 2)] }], seed: 3, balance });
    const ev = PP.resolveTurn(b, [{ type: 'move', slot: b.sides[0].team[0].moves.findIndex(m => PP.MOVES[m.id].power > 0) }, { type: 'move', slot: b.sides[1].team[0].moves.findIndex(m => PP.MOVES[m.id].cat === 'status') }]);
    return { b, ev };
  };
  const off = go(false), on = go(true);
  ok((off.b.sides[1].team[0].ult | 0) === 0, '밸런스 없는데 맞은 쪽 게이지가 참: ' + off.b.sides[1].team[0].ult);
  const dealt = on.ev.filter(e => e.t === 'damage' && e.side === 1).reduce((s, e) => s + e.amount, 0);
  ok(dealt > 0 && (on.b.sides[1].team[0].ult | 0) === Math.min(PP.ULT_COST, Math.floor(dealt * PP.BALANCE.ultTakenK)), '맞은 쪽 게이지 ' + on.b.sides[1].team[0].ult + ' (받은 데미지 ' + dealt + ')');
  ok(on.ev.some(e => e.t === 'ultg' && e.side === 1), '맞은 쪽 ultg 이벤트 없음');
});

test('승률 대충: 일반 최종진화 vs 기본 전설(+10) — 밸런스 켜면 15%↑, 꺼면 거의 0', () => {
  const NL = ['charizard', 'blastoise', 'venusaur', 'raichu', 'lucario', 'magnezone'], LG = ['mewtwo', 'dialga', 'palkia', 'kyogre', 'groudon', 'rayquaza', 'mew', 'hooh', 'deoxys'];
  const rate = balance => {
    let w = 0; const n = 100;
    for (let i = 0; i < n; i++) {
      const r = seeded(i * 7919 + 17), p3 = pool => { const p = pool.slice(), o = []; while (o.length < 3) o.push(p.splice(Math.floor(r() * p.length), 1)[0]); return o; };
      const ta = p3(NL).map((s, j) => mon(s, 50, 5, i * 31 + j + 1)), tb = p3(LG).map((s, j) => mon(s, 50, 10, i * 31 + j + 1001));
      const swap = i % 2, b = PP.newBattle({ sides: swap ? [{ team: tb }, { team: ta }] : [{ team: ta }, { team: tb }], seed: 7 + i * 13, balance });
      run(b); if (b.winner === (swap ? 1 : 0)) w++;
    }
    return w / n;
  };
  const off = rate(false), on = rate(true);
  console.log('     (밸런스 끔 ' + (off * 100).toFixed(0) + '% → 켬 ' + (on * 100).toFixed(0) + '%)');
  ok(on >= 0.15 && on <= 0.6, '밸런스 켬 언더독 승률 ' + on);
  ok(on > off + 0.05, '밸런스 효과 없음 ' + off + ' → ' + on);
});

done();
