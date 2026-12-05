// 엔진 규칙·버그 재현 테스트 (assert 방식). 사용: node tools/bugtests/t6_rules.js   (PP_SRC=폴더 로 다른 소스 지정 가능)
// 태그: [BUG-xx] = BUGS.md의 버그 재현 (고쳐지기 전엔 FAIL 이 정상)
const L = require('./load');
const PP = L.load('engine.js');
const { test, ok, done, seeded } = L;
const mk = (sp, lv, moves) => L.mk(PP, sp, lv, moves);
const battle = (t0, t1, seed, wild) => PP.newBattle({ sides: [{ name: 'A', team: t0 }, { name: 'B', team: t1 }], seed: seed || 1, wild: !!wild });
const MV = { type: 'move', slot: 0 };
const txt = ev => ev.filter(e => e.t === 'text').map(e => e.msg).join(' | ');
const act = (b, s) => b.sides[s].team[b.sides[s].active];
const J = x => JSON.stringify(x);

// 합법 행동 무작위 선택 (시드 고정)
function randAction(b, s, r) {
  const v = PP.validActions(b, s);
  if (v.mustSwitch) return { type: 'switch', index: v.switches[Math.floor(r() * v.switches.length)] };
  const opts = [];
  v.moves.forEach((x, i) => x && opts.push({ type: 'move', slot: i }));
  if (!v.locked && !v.waiting) v.switches.forEach(i => opts.push({ type: 'switch', index: i }));
  return opts.length ? opts[Math.floor(r() * opts.length)] : MV;
}
function playOut(seed, roundTrip) {
  const r = seeded(seed * 31 + 7);
  const sps = PP.WILD_LIST;
  const team = k => [0, 1, 2].map(i => PP.makeMon(sps[(seed + k * 3 + i) % sps.length], 20 + ((seed + i) % 40), seeded(seed * 10 + k * 3 + i)));
  let b = battle(team(0), team(1), seed);
  const log = [];
  for (let t = 0; t < 200 && !b.over; t++) {
    if (roundTrip && t === 5) b = JSON.parse(JSON.stringify(b));
    const ev = (b.needSwitch[0] || b.needSwitch[1]) ? PP.resolveTurn(b, [randAction(b, 0, r), randAction(b, 1, r)]) : PP.resolveTurn(b, [randAction(b, 0, r), randAction(b, 1, r)]);
    log.push(ev);
  }
  return { log: J(log), end: J({ w: b.winner, r: b.reason, s: b.sides.map(s => s.team.map(m => [m.hp, m.status, m.moves.map(x => x.pp)])) }) };
}

test('결정성: 같은 시드+행동 → 같은 결과 (40판, 중간 JSON 왕복 포함)', () => {
  for (let s = 1; s <= 40; s++) {
    const a = playOut(s, false), b = playOut(s, false), c = playOut(s, true);
    ok(a.log === b.log && a.end === b.end, 'seed ' + s + ' 두 번 실행 결과 다름');
    ok(a.end === c.end, 'seed ' + s + ' 배틀 중 JSON 왕복 후 결과 다름 (온라인 게스트 동기화 위험)');
  }
});

test('aiChoose는 battle을 바꾸지 않고 rng도 안 씀', () => {
  for (let s = 1; s <= 20; s++) {
    const b = battle([mk('mew', 50), mk('lucario', 50)], [mk('mewtwo', 50), mk('dialga', 50)], s);
    PP.resolveTurn(b, [MV, MV]);
    const before = J(b);
    for (const lv of ['easy', 'normal', 'hard']) { PP.aiChoose(b, 0, lv); PP.aiChoose(b, 1, lv); }
    ok(J(b) === before, 'seed ' + s + ' aiChoose 후 battle 변경됨');
    ok(J(PP.aiChoose(b, 1, 'hard')) === J(PP.aiChoose(b, 1, 'hard')), 'aiChoose 같은 상태에서 결과 다름');
  }
});

test('[BUG-E3] 발버둥 타입이 TYPE_KO/TYPE_COLOR에 있음', () => {
  const t = PP.MOVES.struggle.type;
  ok(PP.TYPE_KO[t], 'TYPE_KO[' + t + '] 없음 (화면에 타입 이름 빈칸)');
  ok(PP.TYPE_COLOR[t], 'TYPE_COLOR[' + t + '] 없음');
}, 'BUG-E3');

test('PP: 쓸 때마다 1 감소, 0 아래로 안 내려감, 전부 0이면 발버둥(PP 소모 없음)', () => {
  const b = battle([mk('mewtwo', 60, ['psychic', 'recover'])], [mk('dialga', 100, ['amnesia'])], 3);
  const m = act(b, 0);
  PP.resolveTurn(b, [MV, MV]); ok(m.moves[0].pp === 9, 'psychic pp 10→' + m.moves[0].pp);
  m.moves[0].pp = 0; m.moves[1].pp = 0;
  const v = PP.validActions(b, 0); ok(v.struggle && v.moves[0], '모든 PP 0인데 struggle 아님');
  const ev = PP.resolveTurn(b, [{ type: 'move', slot: 1 }, MV]);
  ok(ev.some(e => e.t === 'move' && e.side === 0 && e.move === 'struggle'), '발버둥이 안 나감');
  ok(m.moves.every(x => x.pp === 0), 'PP 음수/변경: ' + m.moves.map(x => x.pp));
  // PP 0인 칸을 직접 보내도 다른 칸으로 바뀜
  const b2 = battle([mk('mewtwo', 60, ['psychic', 'recover'])], [mk('dialga', 100, ['amnesia'])], 3);
  act(b2, 0).moves[0].pp = 0;
  const ev2 = PP.resolveTurn(b2, [{ type: 'move', slot: 0 }, MV]);
  ok(!ev2.some(e => e.t === 'move' && e.side === 0 && e.move === 'psychic'), 'PP 0 기술이 나감');
  ok(act(b2, 0).moves[0].pp === 0, 'PP 0 기술 pp 바뀜');
});

test('모으기 기술(솔라빔)은 PP 1번만, 2턴째 공격', () => {
  const b = battle([mk('bulbasaur', 50, ['solarbeam', 'tackle'])], [mk('mew', 50, ['amnesia'])], 2);
  PP.resolveTurn(b, [MV, MV]);
  ok(PP.validActions(b, 0).locked === 'charge', '1턴 뒤 locked=charge 아님');
  const ev = PP.resolveTurn(b, [{ type: 'move', slot: 1 }, MV]);
  ok(ev.some(e => e.t === 'damage' && e.side === 1), '2턴째 솔라빔 데미지 없음');
  ok(act(b, 0).moves[0].pp === 9, '솔라빔 pp ' + act(b, 0).moves[0].pp + ' (9여야 함)');
});

test('데미지: 자속 1.5배, 상성, 급소 1.5배+벽 무시, 화상 물리 반감, 난수 0.85~1', () => {
  const b = battle([mk('pikachu', 50, ['thunderbolt', 'quickattack'])], [mk('squirtle', 50, ['tackle'])], 1);
  const base = PP.calcDamage(b, 0, 'thunderbolt', { roll: 1 });
  ok(base.eff === 2, '전기→물 eff ' + base.eff);
  const crit = PP.calcDamage(b, 0, 'thunderbolt', { roll: 1, crit: true });
  ok(crit.dmg >= Math.floor(base.dmg * 1.45) && crit.dmg <= Math.ceil(base.dmg * 1.55), '급소 배율 이상 ' + base.dmg + '→' + crit.dmg);
  b.sides[1].screens.lightscreen = 5;
  const ls = PP.calcDamage(b, 0, 'thunderbolt', { roll: 1 }), lsc = PP.calcDamage(b, 0, 'thunderbolt', { roll: 1, crit: true });
  ok(Math.abs(ls.dmg - base.dmg / 2) <= 1, '빛의장막 반감 아님 ' + ls.dmg + ' vs ' + base.dmg);
  ok(lsc.dmg === crit.dmg, '급소가 빛의장막 무시 안 함');
  b.sides[1].screens.lightscreen = 0;
  const lo = PP.calcDamage(b, 0, 'thunderbolt', { roll: 0.85 });
  ok(lo.dmg <= base.dmg && lo.dmg >= Math.floor(base.dmg * 0.8), '난수 하한 이상');
  const qa = PP.calcDamage(b, 0, 'quickattack', { roll: 1 }); act(b, 0).status = 'brn';
  const qb = PP.calcDamage(b, 0, 'quickattack', { roll: 1 });
  ok(Math.abs(qb.dmg - qa.dmg / 2) <= 1, '화상 물리 반감 아님 ' + qa.dmg + '→' + qb.dmg);
  // 4배: 땅 → 자포코일(전기/강철)
  ok(PP.typeEff('ground', PP.SPECIES.magnezone.types) === 4, '땅→자포코일 4배 아님');
  // 자기부상 중 땅 기술 무효
  const b2 = battle([mk('magnezone', 50, ['magnetrise'])], [mk('palkia', 50, ['earthpower'])], 1);
  b2.sides[0].volatile.magnetRise = 3;
  const ev = PP.resolveTurn(b2, [MV, MV]);
  ok(!ev.some(e => e.t === 'damage' && e.side === 0), '자기부상 중 대지의힘 맞음');
});

test('상태이상 면역: 강철/독→독, 풀→가루, 전기→마비', () => {
  let b = battle([mk('bulbasaur', 50, ['poisonpowder'])], [mk('magnezone', 50, ['magnetrise'])], 1);
  PP.resolveTurn(b, [MV, MV]); ok(!act(b, 1).status, '자포코일이 독에 걸림');
  b = battle([mk('bulbasaur', 50, ['sleeppowder'])], [mk('bulbasaur', 50, ['growth'])], 1);
  PP.resolveTurn(b, [MV, MV]); ok(!act(b, 1).status, '이상해씨가 수면가루에 잠듦');
  b = battle([mk('pikachu', 50, ['thunderwave'])], [mk('pikachu', 50, ['growl'])], 1);
  PP.resolveTurn(b, [MV, MV]); ok(!act(b, 1).status, '피카츄가 전기자석파로 마비');
});

test('상태이상 데미지: 화상 1/16, 독 1/8, 맹독 n/16 증가, 마비 스피드 절반', () => {
  const b = battle([mk('mew', 50, ['amnesia'])], [mk('mew', 50, ['amnesia'])], 1);
  const m = act(b, 0), mx = m.maxHp;
  m.status = 'brn'; let ev = PP.resolveTurn(b, [MV, MV]);
  ok(ev.find(e => e.t === 'damage' && e.side === 0).amount === Math.floor(mx / 16), '화상 데미지');
  m.status = 'psn'; ev = PP.resolveTurn(b, [MV, MV]);
  ok(ev.find(e => e.t === 'damage' && e.side === 0).amount === Math.floor(mx / 8), '독 데미지');
  m.hp = mx; m.status = 'tox'; b.sides[0].volatile.toxic = 1;
  const amts = []; for (let i = 0; i < 3; i++) { ev = PP.resolveTurn(b, [MV, MV]); amts.push(ev.find(e => e.t === 'damage' && e.side === 0).amount); }
  ok(amts[0] === Math.floor(mx / 16) && amts[1] === Math.floor(mx * 2 / 16) && amts[2] === Math.floor(mx * 3 / 16), '맹독 증가 ' + amts);
  const b2 = battle([mk('mew', 50, ['amnesia'])], [mk('mew', 50, ['amnesia'])], 1);
  const sp0 = act(b2, 0).stats.spe; act(b2, 0).status = 'par';
  // 마비 상대보다 느려져야 함: 같은 종이므로 상대가 먼저 행동하는 비율 100%
  let first1 = 0; for (let s = 1; s <= 30; s++) { const bb = battle([mk('mew', 50, ['amnesia'])], [mk('mew', 50, ['amnesia'])], s); act(bb, 0).status = 'par'; act(bb, 1).stats.spe = Math.floor(sp0 * 0.6); const e = PP.resolveTurn(bb, [MV, MV]); const mv = e.find(x => x.t === 'move'); if (mv && mv.side === 1) first1++; }
  ok(first1 >= 28, '마비 스피드 절반 미적용? 상대 선공 ' + first1 + '/30');
});

test('잠듦 1~3턴 뒤 깨어남 (기술 수면가루)', () => {
  const dist = {};
  for (let s = 1; s <= 300; s++) {
    const b = battle([mk('bulbasaur', 50, ['sleeppowder', 'growth'])], [mk('mew', 50, ['amnesia'])], s);
    PP.resolveTurn(b, [MV, MV]);
    if (act(b, 1).status !== 'slp') continue;
    let n = 0; while (act(b, 1).status === 'slp' && n < 8) { PP.resolveTurn(b, [{ type: 'move', slot: 1 }, MV]); n++; }
    dist[n] = (dist[n] || 0) + 1;
  }
  ok(Object.keys(dist).every(k => +k >= 1 && +k <= 4), '잠 턴 분포 이상 ' + J(dist));
});

test('교체: 랭크·혼란·씨뿌리기 초기화, 상태이상 유지, 맹독 카운터 1로', () => {
  const b = battle([mk('mew', 50, ['amnesia']), mk('lucario', 50, ['swordsdance'])], [mk('mew', 50, ['amnesia'])], 1);
  const A = b.sides[0]; A.stages.spd = 4; A.volatile.confused = 3; A.volatile.seeded = true; act(b, 0).status = 'tox'; A.volatile.toxic = 5;
  PP.resolveTurn(b, [{ type: 'switch', index: 1 }, MV]);
  PP.resolveTurn(b, [{ type: 'switch', index: 0 }, MV]);
  ok(A.active === 0 && A.stages.spd === 0 && !A.volatile.confused && !A.volatile.seeded, '교체 후 랭크/휘발 상태 남음 ' + J(A.stages) + J(A.volatile));
  ok(act(b, 0).status === 'tox', '교체 후 상태이상 사라짐');
});

test('교체 대상 검증: 자기 자신/기절/범위 밖 index 거부', () => {
  const t0 = [mk('mew', 50, ['amnesia']), mk('lucario', 50, ['swordsdance']), mk('pikachu', 50, ['growl'])];
  t0[2].hp = 0;
  const b = battle(t0, [mk('mew', 50, ['amnesia'])], 1);
  for (const idx of [0, 2, 9, -1, '1', null]) {
    const bb = JSON.parse(JSON.stringify(b));
    PP.resolveTurn(bb, [{ type: 'switch', index: idx }, MV]);
    ok(idx === '1' ? true : bb.sides[0].active === 0, 'index ' + idx + ' 로 교체됨 → active ' + bb.sides[0].active);
    ok(act(bb, 0).hp > 0, 'index ' + idx + ' 로 기절한 포켓몬이 나옴');
  }
  // forceSwitch 이상한 index → 살아있는 첫 포켓몬으로 (크래시/기절몬 X)
  const b2 = battle([mk('mew', 5, ['amnesia']), mk('lucario', 50, ['swordsdance'])], [mk('mewtwo', 100, ['psystrike'])], 1);
  PP.resolveTurn(b2, [MV, MV]);
  ok(b2.needSwitch[0], '기절 후 needSwitch 아님');
  PP.forceSwitch(b2, 0, 9);
  ok(b2.sides[0].active === 1 && !b2.needSwitch[0], 'forceSwitch(9) 처리 이상');
});

test('needSwitch 중 resolveTurn에 기술을 보내도 교체만 처리 (턴 안 넘어감)', () => {
  const b = battle([mk('mew', 5, ['amnesia']), mk('lucario', 50, ['swordsdance'])], [mk('mewtwo', 100, ['psystrike'])], 1);
  PP.resolveTurn(b, [MV, MV]); const t = b.turn;
  PP.resolveTurn(b, [MV, MV]);
  ok(b.turn === t && b.sides[0].active === 1 && !b.needSwitch[0], 'needSwitch 처리 이상 turn ' + t + '→' + b.turn);
});

test('배틀 중 아이템: 회복은 최대 HP까지, 꽉 찬 HP에 상처약은 실패, 벤치 기력의조각', () => {
  const b = battle([mk('mew', 50, ['amnesia']), mk('lucario', 50, ['swordsdance'])], [mk('mew', 50, ['amnesia'])], 1);
  const m = act(b, 0); m.hp = m.maxHp - 5;
  PP.resolveTurn(b, [{ type: 'item', item: 'hyperpotion', target: 0 }, MV]); ok(m.hp === m.maxHp, '회복 초과/부족 ' + m.hp + '/' + m.maxHp);
  ok(PP.canUseItem(m, 'potion') === false, 'HP 꽉 찼는데 canUseItem(potion)=true');
  b.sides[0].team[1].hp = 0;
  PP.resolveTurn(b, [{ type: 'item', item: 'revive', target: 1 }, MV]);
  ok(b.sides[0].team[1].hp === Math.floor(b.sides[0].team[1].maxHp / 2), '기력의조각 HP 절반 아님 ' + b.sides[0].team[1].hp);
  const ev = PP.resolveTurn(b, [{ type: 'item', item: 'rarecandy', target: 0 }, MV]);
  ok(/쓸 수 없다/.test(txt(ev)), '배틀 중 이상한사탕 사용됨: ' + txt(ev));
});

test('canUseItem과 useItemOutside 결과가 일치 (UI 회색 버튼 = 실제 사용 가능 여부)', () => {
  const states = [m => {}, m => { m.hp = 1; }, m => { m.hp = 0; }, m => { m.status = 'par'; }, m => { m.hp = 3; m.status = 'psn'; }, m => { m.moves.forEach(x => x.pp = 0); }, m => { m.level = 100; PP.recalc(m); }];
  for (const id of Object.keys(PP.ITEMS)) {
    const k = PP.ITEMS[id].kind; if (k === 'hold' || k === 'ball') continue;
    states.forEach((st, i) => {
      const m = mk('mew', 30); st(m);
      const can = PP.canUseItem(m, id), r = PP.useItemOutside(m, id);
      ok(can === r.ok, `${id} 상태#${i}: canUseItem=${can} 인데 useItemOutside.ok=${r.ok} (${r.msg})`);
    });
  }
});

test('끝: 기권 → 상대 승, 트레이너전 도망 불가, 볼은 트레이너 포켓몬에 안 통함', () => {
  let b = battle([mk('mew', 50)], [mk('mew', 50)], 1);
  PP.resolveTurn(b, [MV, { type: 'forfeit' }]); ok(b.over && b.winner === 0 && b.reason === 'forfeit', '기권 처리 ' + b.winner + b.reason);
  b = battle([mk('mew', 50, ['amnesia'])], [mk('mew', 50, ['amnesia'])], 1);
  PP.resolveTurn(b, [{ type: 'run' }, MV]); ok(!b.over, '트레이너전에서 도망됨');
  PP.resolveTurn(b, [{ type: 'ball', item: 'masterball' }, MV]); ok(!b.over && !b.caught, '트레이너 포켓몬이 잡힘');
  b = battle([mk('mew', 50, ['amnesia'])], [mk('mew', 50, ['amnesia'])], 1, true);
  PP.resolveTurn(b, [MV, { type: 'ball', item: 'masterball' }]); ok(!b.over, '야생 쪽(side1)이 볼 던져서 끝남');
  PP.resolveTurn(b, [{ type: 'ball', item: 'masterball' }, MV]); ok(b.over && b.reason === 'caught' && b.winner === 0 && b.caught, '마스터볼 실패');
});

test('턴 끝 동시 전멸 → 나중에 쓰러진 쪽 승리 (E2 수정 확인)', () => {
  let w = { 0: 0, 1: 0 };
  for (let s = 1; s <= 20; s++) {
    const b = battle([mk('mew', 50, ['amnesia'])], [mk('mew', 50, ['amnesia'])], s);
    act(b, 0).hp = 1; act(b, 1).hp = 1; act(b, 0).status = 'psn'; act(b, 1).status = 'psn';
    PP.resolveTurn(b, [MV, MV]);
    ok(b.over && b.winner !== null, '동시 전멸 끝 안 남');
    w[b.winner]++;
  }
  ok(w[0] > 0 && w[1] > 0, '항상 같은 쪽 승리 (호스트 유리?) ' + J(w));
});

test('[BUG-E5] 기권/연결끊김으로 진 쪽 성과가 높게 나옴 (경쟁전 점수 손실 최소화 악용)', () => {
  const b = battle([mk('mew', 50), mk('lucario', 50), mk('pikachu', 50)], [mk('mew', 50), mk('lucario', 50), mk('pikachu', 50)], 1);
  PP.resolveTurn(b, [{ type: 'forfeit' }, MV]);
  const p = PP.performance(b, 0);
  // 1턴 기권하면 0.65 → 경쟁전 -18점. 끝까지 싸워서 지면 보통 -33~-50점.
  ok(p <= 0.2, '1턴 기권한 쪽 성과 ' + p + ' → 패배 점수 -' + Math.round(50 * (1 - p)) + ' 밖에 안 됨');
}, 'BUG-E5');

test('[BUG-U8] 반동/모으기/난동으로 기술이 고정된 턴에도 기권·볼·도망이 통해야 함 (지금은 무시되고 UI는 볼을 차감)', () => {
  const b = battle([mk('mewtwo', 70, ['hyperbeam'])], [mk('dialga', 100, ['amnesia'])], 2, true);
  PP.resolveTurn(b, [MV, MV]);
  ok(PP.validActions(b, 0).locked === 'recharge', '파괴광선 뒤 locked 아님');
  const bb = JSON.parse(JSON.stringify(b));
  PP.resolveTurn(bb, [{ type: 'ball', item: 'masterball' }, MV]);
  ok(bb.over && bb.reason === 'caught', '고정 턴에 던진 마스터볼이 무시됨 (ui.html 은 이미 가방에서 1개 뺌)');
  const bf = JSON.parse(JSON.stringify(b));
  PP.resolveTurn(bf, [{ type: 'forfeit' }, MV]);
  ok(bf.over && bf.reason === 'forfeit', '고정 턴에 기권(확인까지 누름)이 무시됨');
}, 'BUG-U8');

test('보호(방어) 연속 성공 확률 ≈ 1/3', () => {
  let tries = 0, succ = 0;
  for (let s = 1; s <= 600; s++) {
    const b = battle([mk('squirtle', 50, ['protect'])], [mk('mew', 50, ['amnesia'])], s);
    PP.resolveTurn(b, [MV, MV]);
    if (!b.sides[0].volatile.protectCount) continue;
    const ev = PP.resolveTurn(b, [MV, MV]); tries++;
    if (/방어 태세/.test(txt(ev))) succ++;
  }
  ok(Math.abs(succ / tries - 1 / 3) < 0.08, '연속 방어 성공률 ' + (succ / tries).toFixed(2));
});

test('우선도: 전광석화·신속이 더 빠른 상대보다 먼저', () => {
  const b = battle([mk('pikachu', 30, ['quickattack'])], [mk('mewtwo', 100, ['amnesia'])], 1);
  const ev = PP.resolveTurn(b, [MV, MV]);
  ok(ev.find(e => e.t === 'move').side === 0, '전광석화가 늦음');
});

test('강화: 성공률 표·확정강화권·최대치·능력치 +4%/단계·실패 시 유지', () => {
  ok(PP.ENHANCE.max === 20 && PP.ENHANCE.statBonus === 0.04, 'ENHANCE 상수');
  const rates = []; for (let e = 0; e < 10; e++) rates.push(PP.ENHANCE.rate(e));
  ok(rates[0] === 1 && rates[9] === 0.3 && rates.every((x, i) => i === 0 || x <= rates[i - 1]), '성공률 표 ' + rates);
  const m = mk('mew', 50), base = m.stats.atk;
  const fail = PP.tryEnhance(m, () => 0.999); ok(fail.ok && m.enh === 1, '+0→+1은 100%여야 함');
  m.enh = 9; PP.recalc(m);
  const f2 = PP.tryEnhance(m, () => 0.999); ok(!f2.ok && m.enh === 9, '실패했는데 단계 변함');
  const t = PP.tryEnhance(m, () => 0.999, { ticket: true }); ok(t.ok && m.enh === 10, '확정강화권 실패');
  const raw = Math.floor((Math.floor((2 * PP.SPECIES.mew.base.atk + m.ivs.atk) * 50 / 100) + 5));
  ok(m.stats.atk === Math.floor(raw * 1.4), '+10 공격 ' + m.stats.atk + ' 기대 ' + Math.floor(raw * 1.4));
  ok(base <= m.stats.atk, '강화 후 능력치 감소');
  m.enh = 20; PP.recalc(m);
  const mx = PP.tryEnhance(m, () => 0, { ticket: true }); ok(!mx.ok && m.enh === 20, '+20 넘게 강화됨');
});

test('진화: 표대로, uid/레벨/경험치/강화/지닌물건 유지, 기술 ≤4 중복 없음, 기절 유지', () => {
  for (const from of Object.keys(PP.EVOLUTIONS)) for (const e of PP.EVOLUTIONS[from]) {
    ok(PP.SPECIES[e.to], from + '→' + e.to + ' 종 없음');
    ok(PP.EVOLUTIONS_FROM[e.to] === from, 'EVOLUTIONS_FROM[' + e.to + ']');
    ok(PP.SPECIES[e.to].evolvedOnly && PP.WILD_LIST.indexOf(e.to) < 0, e.to + ' evolvedOnly 아님/덤불에 나옴');
    for (const lv of [5, 50, 100]) {
      const m = PP.makeMon(from, lv, seeded(lv));
      if (e.level && lv < e.level) { const r0 = PP.evolve(m, e.to); ok(!r0.ok && m.species === from, from + ' Lv' + lv + ' 레벨 모자란데 진화됨'); m.level = e.level; m.exp = PP.expAt(from, e.level); } m.enh = 3; m.item = 'lifeorb'; PP.recalc(m); m.hp = Math.floor(m.maxHp / 2);
      const keep = J([m.uid, m.level, m.exp, m.enh, m.item]);
      const r = PP.evolve(m, e.to);
      ok(r.ok && m.species === e.to, from + ' Lv' + lv + ' 진화 실패');
      ok(J([m.uid, m.level, m.exp, m.enh, m.item]) === keep, from + ' 진화 후 정보 변함');
      ok(m.moves.length <= 4 && new Set(m.moves.map(x => x.id)).size === m.moves.length, from + ' 기술 수/중복 ' + m.moves.map(x => x.id));
      ok(m.hp > 0 && m.hp <= m.maxHp, from + ' 진화 후 HP ' + m.hp + '/' + m.maxHp);
    }
    const f = PP.makeMon(from, 50); f.hp = 0; PP.evolve(f, e.to); ok(f.hp === 0, from + ' 기절 상태로 진화했더니 살아남');
  }
  const x = PP.makeMon('mewtwo', 50); ok(!PP.evolve(x, 'raichu').ok && x.species === 'mewtwo', '잘못된 진화 허용');
  ok(PP.canEvolve(PP.makeMon('dialga', 50), 399)[0].ok === false && PP.canEvolve(PP.makeMon('dialga', 50), 400)[0].ok === true, 'canEvolve 코인 경계');
  ok(PP.canEvolve(PP.makeMon('pikachu', 29), 0)[0].ok === false && PP.canEvolve(PP.makeMon('pikachu', 30), 0)[0].ok === true, 'canEvolve 레벨 경계');
});

test('뽑기: 표의 아이템 존재·가중치>0·rand 경계', () => {
  for (const k of Object.keys(PP.GACHA)) {
    const g = PP.GACHA[k];
    ok(g.price > 0 && Array.isArray(g.pool) && g.pool.length, k + ' 표 이상');
    for (const [id, w] of g.pool) { ok(PP.ITEMS[id], k + ' 아이템 없음 ' + id); ok(w > 0, k + ' 가중치 ' + id + '=' + w); }
    ok(PP.rollGacha(k, () => 0) === g.pool[0][0], k + ' rand=0');
    ok(PP.rollGacha(k, () => 0.9999999) === g.pool[g.pool.length - 1][0], k + ' rand≈1');
  }
});

test('sanitizeMon: 조작된 상대 데이터 정리', () => {
  const evil = { uid: '"><img src=x onerror=alert(1)>', species: 'mew', level: 999, enh: '"><b>', hp: 99999, maxHp: 99999, stats: { atk: 9999, def: 9999, spa: 9999, spd: 9999, spe: 9999 },
    status: '<script>', item: 'masterball', nick: '<img onerror=x>', ivs: { atk: 999 }, moves: [{ id: 'psystrike', pp: 999 }, { id: 'struggle', pp: 5 }, { id: 'nope' }, { id: 'psystrike' }, { id: 'recover' }, { id: 'swift' }, { id: 'psychic' }, { id: 'amnesia' }] };
  const m = PP.sanitizeMon(evil);
  ok(m.level === 100 && m.enh === 0 && m.ivs.atk === 31, 'level/enh/iv 범위 ' + J([m.level, m.enh, m.ivs.atk]));
  ok(!/[<>"]/.test(m.uid + (m.nick || '')), 'uid/nick 특수문자 남음');
  ok(m.status === null && m.item === null, 'status/item 안 걸러짐');
  ok(m.hp === m.maxHp && m.maxHp < 1000 && m.stats.atk < 1000, 'stats/hp 재계산 안 됨');
  ok(m.moves.length === 4 && !m.moves.some(x => x.id === 'struggle' || x.id === 'nope') && m.moves[0].pp <= PP.MOVES.psystrike.pp, '기술 정리 ' + J(m.moves));
  let threw = false; try { PP.sanitizeMon({ species: '__proto__' }); } catch (e) { threw = true; } ok(threw, '__proto__ 종 허용');
  const b = battle([evil], [mk('mew', 50)], 1); ok(act(b, 0).level === 100 && act(b, 0).stats.atk < 1000, 'newBattle이 정리 안 함');
});

test('경험치: Lv50 상한, 기절한 포켓몬은 레벨업해도 HP 0, 기술 ≤4', () => {
  const m = PP.makeMon('pikachu', 5); PP.gainExp(m, 1e9); ok(m.level === 50 && m.moves.length <= 4, 'Lv ' + m.level);
  const f = PP.makeMon('mew', 10); f.hp = 0; PP.gainExp(f, 1e5); ok(f.hp === 0, '기절 포켓몬 부활');
  const c = PP.makeMon('mew', 10); ok(!PP.useItemOutside(c, 'rarecandy').ok && c.level === 10, '이상한사탕으로 레벨이 오름');
});

test('무작위 합법 행동 300판: HP/PP/랭크 범위, 끝남, 크래시 없음', () => {
  for (let s = 1; s <= 300; s++) {
    const r = seeded(s);
    const sps = PP.SPECIES_LIST;
    const team = k => [0, 1, 2].map(i => PP.makeMon(sps[Math.floor(r() * sps.length)], 1 + Math.floor(r() * 100), r));
    const b = battle(team(0), team(1), s, false);
    let t = 0;
    while (!b.over && t++ < 400) {
      PP.resolveTurn(b, [randAction(b, 0, r), r() < 0.5 ? PP.aiChoose(b, 1, ['easy', 'normal', 'hard'][s % 3]) : randAction(b, 1, r)]);
      for (const S of b.sides) {
        for (const m of S.team) { if (!(m.hp >= 0 && m.hp <= m.maxHp && Number.isInteger(m.hp))) { ok(false, 'seed ' + s + ' HP ' + m.hp + '/' + m.maxHp); } if (m.moves.some(x => x.pp < 0 || x.pp > x.maxPp)) ok(false, 'seed ' + s + ' PP 범위'); }
        for (const k in S.stages) if (Math.abs(S.stages[k]) > 6) ok(false, 'seed ' + s + ' 랭크 ' + k + S.stages[k]);
      }
    }
    ok(b.over, 'seed ' + s + ' 400턴 안에 안 끝남');
  }
});

done();
