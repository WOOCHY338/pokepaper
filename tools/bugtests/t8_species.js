// 새 종/폼 배틀 점검: 파이리 계열, 레쿠쟈, 가이오가, 그란돈, 원시가이오가, 원시그란돈 (Lv50 지급 기준)
// 사용: node tools/bugtests/t8_species.js
const L = require('./load');
const PP = L.load('engine.js', 'art.js');
const { test, ok, done, seeded } = L;
const J = x => JSON.stringify(x);
const NEW = ['charmander', 'charmeleon', 'charizard', 'rayquaza', 'kyogre', 'groudon', 'kyogre_primal', 'groudon_primal'];
const battle = (t0, t1, seed) => PP.newBattle({ sides: [{ name: 'A', team: t0 }, { name: 'B', team: t1 }], seed });

test('makeMon Lv50: 능력치·기술 정상', () => {
  for (const id of NEW) {
    const m = PP.makeMon(id, 50, seeded(id.length * 13));
    ok(m.level === 50 && m.hp === m.maxHp && m.maxHp > 50 && m.maxHp < 400, id + ' HP ' + m.maxHp);
    for (const k of ['atk', 'def', 'spa', 'spd', 'spe']) ok(Number.isFinite(m.stats[k]) && m.stats[k] > 20 && m.stats[k] < 400, id + ' ' + k + ' ' + m.stats[k]);
    ok(m.moves.length >= 2 && m.moves.length <= 4, id + ' 기술 수 ' + m.moves.length);
    const legal = PP.legalMoves(id);
    for (const mv of m.moves) {
      ok(PP.MOVES[mv.id], id + ' 없는 기술 ' + mv.id);
      ok(legal.includes(mv.id), id + ' 원작에서 못 배우는 기술 ' + mv.id);
      ok(mv.pp === mv.maxPp && mv.pp > 0, id + ' PP ' + J(mv));
    }
    ok(m.moves.some(x => PP.MOVES[x.id].cat !== 'status'), id + ' 공격기 없음');
    const s = PP.sanitizeMon(m); ok(J(s.moves) === J(m.moves) && s.species === id, id + ' sanitizeMon이 바꿈 ' + J(s.moves));
  }
  // 원시 폼 능력치 = 원작 (가이오가보다 높음)
  const kp = PP.makeMon('kyogre_primal', 50, seeded(5)), k = PP.makeMon('kyogre', 50, seeded(5));
  ok(kp.stats.spa > k.stats.spa && kp.stats.atk > k.stats.atk, '원시가이오가 능력치가 가이오가보다 높지 않음');
  ok(PP.SPECIES.groudon_primal.types.join() === 'ground,fire', '원시그란돈 타입 ' + PP.SPECIES.groudon_primal.types);
});

test('모든 학습 기술 데미지 정상 (Lv50 vs 여러 상대, NaN/0/과다 없음)', () => {
  const foes = ['pikachu', 'mewtwo', 'dialga', 'rayquaza', 'groudon', 'kyogre', 'charizard', 'magnezone'].filter(x => PP.SPECIES[x]);
  for (const id of NEW) for (const mid of PP.legalMoves(id)) {
    const mv = PP.MOVES[mid]; if (!mv || mv.cat === 'status') continue;
    const me = PP.makeMon(id, 50, seeded(3)); me.moves = [{ id: mid, pp: mv.pp, maxPp: mv.pp }];
    for (const f of foes) {
      const b = battle([me], [PP.makeMon(f, 50, seeded(4))], 9);
      const r = PP.calcDamage(b, 0, mid, {});
      ok(r && Number.isFinite(r.dmg) && r.dmg >= 0, id + ' ' + mid + ' vs ' + f + ' dmg ' + J(r));
      if (mv.power && r.eff > 0) ok(r.dmg >= 1 && r.dmg < 2000, id + ' ' + mid + ' vs ' + f + ' dmg ' + r.dmg);
    }
  }
  // 원시회귀 1.2배
  const b1 = battle([PP.makeMon('kyogre', 50, seeded(1))], [PP.makeMon('pikachu', 50, seeded(2))], 1);
  const b2 = battle([PP.makeMon('kyogre_primal', 50, seeded(1))], [PP.makeMon('pikachu', 50, seeded(2))], 1);
  const d1 = PP.calcDamage(b1, 0, 'originpulse', {}).dmg, d2 = PP.calcDamage(b2, 0, 'originpulse', {}).dmg;
  ok(d2 > d1 * 1.3, '원시가이오가 근원의파동 ' + d2 + ' vs 가이오가 ' + d1 + ' (특공 + 1.2배 기대)');
});

test('배틀 시뮬: AI(easy/normal/hard)는 합법 행동만, 모든 기술 실제 사용, 끝남, 범위 정상', () => {
  const used = {}; let games = 0;
  const others = PP.WILD_LIST;
  for (let seed = 1; seed <= 160; seed++) {
    const r = seeded(seed);
    const lvl = ['easy', 'normal', 'hard'][seed % 3];
    const mine = [0, 1, 2].map(i => NEW[(seed + i) % NEW.length]);
    const foe = [0, 1, 2].map(i => (i === 0 ? NEW[(seed * 3) % NEW.length] : others[(seed * 7 + i) % others.length]));
    // 학습 가능한 기술을 돌려가며 장착해서 전부 써 보게 함
    const team = mine.map((id, i) => {
      const m = PP.makeMon(id, 50, seeded(seed * 10 + i)), lg = PP.legalMoves(id);
      m.moves = [0, 1, 2, 3].map(k => lg[(seed + k * 5 + i) % lg.length]).filter((v, k, a) => a.indexOf(v) === k).map(x => ({ id: x, pp: PP.MOVES[x].pp, maxPp: PP.MOVES[x].pp }));
      return m;
    });
    const b = battle(team, foe.map((id, i) => PP.makeMon(id, 50, seeded(seed * 20 + i))), seed);
    for (let t = 0; t < 300 && !b.over; t++) {
      const acts = [0, 1].map(s => {
        const a = PP.aiChoose(b, s, lvl), v = PP.validActions(b, s);
        if (a.type === 'move') ok(v.mustSwitch ? false : (v.moves[a.slot] || v.locked || v.struggle || v.waiting), 'seed ' + seed + ' AI 불법 기술 ' + J(a) + ' ' + J(v));
        else if (a.type === 'switch') ok(v.switches.includes(a.index), 'seed ' + seed + ' AI 불법 교체 ' + J(a) + ' ' + J(v));
        else if (a.type === 'ult') ok(v.canUlt && a.bonus >= 0 && a.bonus <= 1, 'seed ' + seed + ' AI 불법 궁극기 ' + J(a) + ' ' + J(v));
        else ok(false, 'AI 이상한 행동 ' + J(a));
        if (s === 0 && a.type === 'move' && !b.needSwitch[0]) { const m = b.sides[0].team[b.sides[0].active]; if (m.moves[a.slot]) used[m.moves[a.slot].id] = 1; }
        return a;
      });
      let ev; try { ev = PP.resolveTurn(b, acts); } catch (e) { ok(false, 'seed ' + seed + ' throw ' + e.message); break; }
      for (const e of ev) if (e.t === 'text' && /undefined|NaN|null/.test(e.msg)) ok(false, 'seed ' + seed + ' 문구 이상: ' + e.msg);
      for (const sd of b.sides) for (const m of sd.team) {
        ok(Number.isInteger(m.hp) && m.hp >= 0 && m.hp <= m.maxHp, 'seed ' + seed + ' HP 범위 ' + m.species + ' ' + m.hp + '/' + m.maxHp);
        for (const mv of m.moves) ok(mv.pp >= 0 && mv.pp <= mv.maxPp, 'PP 범위 ' + J(mv));
      }
    }
    ok(b.over, 'seed ' + seed + ' 300턴 안에 안 끝남');
    games++;
  }
  const notUsed = [...new Set(NEW.flatMap(id => PP.legalMoves(id)))].filter(x => !used[x]);
  ok(notUsed.length <= 3, '한 번도 안 쓴 기술 ' + notUsed.join(','));
});

test('전용 그림 (art.js _generic 아님)', () => {
  PP.SPECIES.__probe__ = { id: '__probe__', name: '탐침', color: '#888888', color2: '#444444' };
  const shape = s => s.replace(/id="[^"]*"|url\(#[^)]*\)|#[0-9a-fA-F]{3,8}/g, '');
  const gen = shape(PP.art('__probe__', { size: 160 }));
  delete PP.SPECIES.__probe__;
  for (const id of NEW) {
    const s = PP.art(id, { size: 160 });
    ok(/^\s*<svg[\s\S]*<\/svg>\s*$/.test(s) && !/undefined|NaN/.test(s), id + ' svg 이상');
    ok(shape(s) !== gen, id + ' = _generic 대체 그림');
    ok(s.length > 3000, id + ' 그림이 너무 단순 (' + s.length + ')');
  }
  ok(shape(PP.art('kyogre_primal', {})) !== shape(PP.art('kyogre', {})), '원시가이오가 = 가이오가 그림 그대로');
  ok(shape(PP.art('groudon_primal', {})) !== shape(PP.art('groudon', {})), '원시그란돈 = 그란돈 그림 그대로');
});

done();
