// 성장 규칙 점검: 최대 Lv50 + 환불, 이상한사탕 = 강화 재료(꾸러미 열기), 레벨 진화, 배틀 경험치, 강화 +20(사탕 필요)
// 사용: node tools/bugtests/t10_growth.js
const L = require('./load');
const PP = L.load('engine.js');
const { test, ok, done, seeded } = L;

test('최대 레벨 50', () => {
  ok(PP.MAX_LEVEL === 50, 'MAX_LEVEL ' + PP.MAX_LEVEL);
  const m = PP.makeMon('mew', 10, seeded(1)); const r = PP.gainExp(m, 1e9);
  ok(m.level === 50 && r.maxed && m.exp === PP.expAt('mew', 50), 'gainExp 상한 ' + m.level);
  ok(PP.gainExp(m, 1e6).levels === 0 && m.level === 50, 'Lv50에서 또 오름');
  ok(PP.battleXp(m, { win: true }) === 0, 'Lv50 battleXp > 0');
  ok(PP.expProgress(m).ratio === 1, 'expProgress Lv50');
});

test('levelCapRefund: Lv50 넘는 포켓몬 → Lv50 + 넘은 레벨당 사탕 1개', () => {
  const a = PP.makeMon('pikachu', 80, seeded(2)), b = PP.makeMon('mew', 50, seeded(3)), c = PP.makeMon('mewtwo', 100, seeded(4));
  a.hp = 1; const atk80 = a.stats.atk;
  const save = { mons: [a, b, c], bag: {} };
  const r = PP.levelCapRefund(save);
  ok(r.mons === 2 && r.candies === 30 + 50, '환불 ' + JSON.stringify(r));
  ok(a.level === 50 && a.exp === PP.expAt('pikachu', 50) && a.stats.atk < atk80 && a.hp >= 1 && a.hp <= a.maxHp, '피카츄 정리 이상');
  ok(c.level === 50 && c.hp === c.maxHp, '뮤츠 정리 이상');
  ok(b.level === 50, '뮤 바뀜');
  ok(PP.levelCapRefund(save).candies === 0, '두 번째 호출에도 환불');
  ok(JSON.stringify(save.bag) === '{}', 'bag을 건드림');
});

test('이상한사탕은 레벨업 안 됨 / 꾸러미는 열기', () => {
  const m = PP.makeMon('pikachu', 10, seeded(5));
  for (const id of ['rarecandy', 'candybag']) {
    ok(!PP.canUseItem(m, id), id + ' canUseItem true');
    const r = PP.useItemOutside(m, id); ok(!r.ok && /강화 재료/.test(r.msg) && m.level === 10, id + ' 사용됨: ' + r.msg);
  }
  const bag = { candybag: 2 };
  const o = PP.openPack(bag, 'candybag'); ok(o.ok && bag.candybag === 1 && bag.rarecandy === 3 && o.got.rarecandy === 3, '꾸러미 열기 ' + JSON.stringify(bag));
  ok(!PP.openPack({}, 'candybag').ok, '없는데 열림'); ok(!PP.openPack(bag, 'rarecandy').ok, '사탕이 열림');
});

test('레벨 진화 (코인 없음), 전설 폼은 코인', () => {
  const lv = { pikachu: 30, charmander: 16, charmeleon: 36, squirtle: 16, wartortle: 36, bulbasaur: 16, ivysaur: 32 };
  for (const [sp, need] of Object.entries(lv)) {
    const e = PP.EVOLUTIONS[sp][0]; ok(e.level === need && !e.coins, sp + ' 진화 레벨 ' + e.level);
    const lo = PP.makeMon(sp, need - 1, seeded(6)); const c0 = PP.canEvolve(lo, 0)[0];
    ok(!c0.ok && c0.kind === 'level' && c0.coins === 0, sp + ' 레벨 모자라도 ok');
    ok(!PP.evolve(lo, e.to).ok && lo.species === sp, sp + ' 레벨 모자라도 진화');
    const hi = PP.makeMon(sp, need, seeded(7)); ok(PP.canEvolve(hi, 0)[0].ok, sp + ' 레벨 됐는데 안 됨');
  }
  for (const sp of ['dialga', 'palkia', 'kyogre', 'groudon']) { const e = PP.EVOLUTIONS[sp][0]; ok(e.coins === 400 && !e.level, sp + ' 코인 진화 아님'); }
  // 배틀 경험치로 Lv16 넘으면 evolveReady
  const m = PP.makeMon('charmander', 15, seeded(8)); const r = PP.gainExp(m, PP.expAt('charmander', 16) - m.exp);
  ok(m.level === 16 && r.evolveReady.length === 1 && r.evolveReady[0].to === 'charmeleon', 'evolveReady ' + JSON.stringify(r.evolveReady));
  // 옛 저장 Lv45 파이리 → 연속 진화
  const old = PP.makeMon('charmander', 45, seeded(9)); const a = PP.autoEvolve(old, true);
  ok(a.ok && a.steps.length === 2 && old.species === 'charizard', 'autoEvolve 연속 ' + old.species);
  const one = PP.makeMon('charmander', 45, seeded(9)); PP.autoEvolve(one); ok(one.species === 'charmeleon', 'autoEvolve 1단계');
  ok(!PP.autoEvolve(PP.makeMon('dialga', 50)).ok, '코인 진화를 autoEvolve');
});

test('battleXp: 이기면 약 2배, 목표 판 수 범위', () => {
  let r = 0; const rnd = seeded(10), rand = () => (r = rnd());
  const m = PP.makeMon('pikachu', 20, seeded(11));
  let w = 0, l = 0; for (let i = 0; i < 400; i++) { w += PP.battleXp(m, { win: true }, rand); l += PP.battleXp(m, { win: false }, rand); }
  ok(w / l > 1.8 && w / l < 2.2, '승/패 비율 ' + (w / l).toFixed(2));
  function games(sp, a, b) { let tot = 0; for (let t = 0; t < 100; t++) { const x = PP.makeMon(sp, a, seeded(t + 1)); let n = 0; while (x.level < b && n < 500) { PP.gainExp(x, PP.battleXp(x, { win: rand() < 0.5, oppLevel: x.level }, rand)); n++; } tot += n; } return tot / 100; }
  for (const sp of ['pikachu', 'charmander', 'mewtwo']) {
    const g1 = games(sp, 10, 20), g2 = games(sp, 30, 40), g3 = games(sp, 40, 50);
    console.log('  ' + sp + ' (승률 50%) Lv10→20 ' + g1.toFixed(1) + '판 · Lv30→40 ' + g2.toFixed(1) + '판 · Lv40→50 ' + g3.toFixed(1) + '판');
    ok(g1 >= 6 && g1 <= 11, sp + ' 10→20 ' + g1); ok(g2 >= 18 && g2 <= 32, sp + ' 30→40 ' + g2); ok(g3 >= 33 && g3 <= 52, sp + ' 40→50 ' + g3);
  }
});

test('강화 +20: 등급 한도 2배, 사탕 필요, 비용 차감', () => {
  ok(PP.ENHANCE.maxFor('pikachu') === 10 && PP.ENHANCE.maxFor('charizard') === 10 && PP.ENHANCE.maxFor('lucario') === 14 && PP.ENHANCE.maxFor('mewtwo') === 20, '한도');
  ok(PP.ENHANCE.candies(9) === 0 && PP.ENHANCE.candies(10) === 1 && PP.ENHANCE.candies(19) === 10, '사탕 수');
  for (let e = 1; e < 20; e++) ok(PP.ENHANCE.rate(e) <= PP.ENHANCE.rate(e - 1), '성공률 증가 ' + e);
  ok(PP.ENHANCE.rate(19) === 0.15 && PP.ENHANCE.rate(20) === 0, '성공률 끝');
  const m = PP.makeMon('mewtwo', 50, seeded(12)); m.enh = 10; PP.recalc(m);
  ok(PP.enhanceRefund(m) === null, '전설 +10 환불됨');
  const p = PP.makeMon('pikachu', 30, seeded(13)); p.enh = 10; PP.recalc(p); ok(PP.enhanceRefund(p) === null, '일반 +10 환불됨');
  p.enh = 12; const rf = PP.enhanceRefund(p); ok(rf && rf.to === 10 && rf.candies === 1 + 2 && rf.coins === Math.round(1.2 * (170 + 185)), '일반 +12 환불 ' + JSON.stringify(rf));
  // 사탕 부족 → 굴리지 않음
  const sv = { coins: 9999, bag: { revive: 99 } };
  const f = PP.tryEnhance(m, () => 0, { save: sv }); ok(!f.ok && f.lack && f.lack.candies === 1 && m.enh === 10 && sv.coins === 9999, '사탕 없이 강화 ' + JSON.stringify(f));
  sv.bag.rarecandy = 5;
  const s = PP.tryEnhance(m, () => 0, { save: sv }); ok(s.ok && m.enh === 11 && sv.coins === 9999 - 170 && sv.bag.revive === 96 && sv.bag.rarecandy === 4, '차감 ' + JSON.stringify(sv));
  const s2 = PP.tryEnhance(m, () => 0.999, { save: sv }); ok(!s2.ok && m.enh === 11 && sv.bag.rarecandy === 2, '실패해도 비용 차감');
  // bag만 (사탕만 차감)
  const bag = { rarecandy: 2 }; const s3 = PP.tryEnhance(m, () => 0, { bag }); ok(s3.ok && bag.rarecandy === 0 && m.enh === 12, 'bag 모드');
  // 확정강화권은 비용 없음
  const bag2 = {}; const t = PP.tryEnhance(m, () => 0.999, { ticket: true, bag: bag2 }); ok(t.ok && m.enh === 13 && !bag2.rarecandy, '확정강화권');
  const c = PP.enhanceCost(m); ok(c.coins === 20 + 15 * 13 && c.candies === 4 && c.shards === 4 && c.next === 14 && !c.isMax, 'enhanceCost ' + JSON.stringify(c));
  m.enh = 20; ok(PP.enhanceCost(m).isMax && !PP.tryEnhance(m, () => 0, { ticket: true }).ok, '+20 넘음');
  // 밸런스 배틀: +0.5%/단계, 일반: +4%/단계
  ok(PP.BALANCE.enhBonus === 0.005 && PP.ENHANCE.statBonus === 0.04, '단계 보너스 상수');
});

done();
