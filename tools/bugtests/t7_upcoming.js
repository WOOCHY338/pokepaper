// 새 기능 명세 테스트 (시스템/그림 담당 작업이 끝나기 전엔 FAIL 이 정상)
// 사용: node tools/bugtests/t7_upcoming.js   (PP_SRC=폴더 로 다른 소스 지정 가능)
const L = require('./load');
const path = require('path'), fs = require('fs');
globalThis.window = globalThis;
require(path.join(L.SRC, 'engine.js'));
const PP = globalThis.PP;
const engineArt = PP.art;                       // engine.js 의 단순 대체 그림 (색 원 + 이름)
const keysBeforeArt = Object.keys(PP);
const hasArt = fs.existsSync(path.join(L.SRC, 'art.js')); if (hasArt) require(path.join(L.SRC, 'art.js'));
const keysBeforeSfx = Object.keys(PP).map(k => [k, PP[k]]);
const hasSfx = fs.existsSync(path.join(L.SRC, 'sfx.js')); let sfxErr = null;
if (hasSfx) { try { require(path.join(L.SRC, 'sfx.js')); } catch (e) { sfxErr = e; } }
const { test, ok, done, seeded } = L;
const J = x => JSON.stringify(x);

const NEW = ['charmander', 'charmeleon', 'charizard', 'rayquaza', 'kyogre', 'groudon', 'kyogre_primal', 'groudon_primal'];
const EVO_ONLY = ['charmeleon', 'charizard', 'kyogre_primal', 'groudon_primal'];
const WILD_NEW = ['charmander', 'rayquaza', 'kyogre', 'groudon'];

test('새 포켓몬 8종 데이터', () => {
  for (const id of NEW) {
    const s = PP.SPECIES[id];
    if (!ok(s, '종 없음: ' + id)) continue;
    ok(s.id === id && /[가-힣]/.test(s.name), id + ' id/이름');
    ok(s.types.length && s.types.every(t => PP.TYPES.includes(t)), id + ' 타입 ' + s.types);
    ok(['hp', 'atk', 'def', 'spa', 'spd', 'spe'].every(k => s.base[k] > 0), id + ' 종족값');
    ok(s.learnset.length && s.learnset.every(([lv, m]) => lv >= 0 && lv <= 100 && PP.MOVES[m]), id + ' learnset 기술 없음');
    ok(PP.SPECIES_LIST.includes(id), id + ' SPECIES_LIST 에 없음');
    for (const lv of [1, 5, 10, 50, 100]) {
      const m = PP.makeMon(id, lv, seeded(lv));
      ok(m.moves.length >= 1 && m.moves.length <= 4 && m.moves.some(x => PP.MOVES[x.id].cat !== 'status'), id + ' Lv' + lv + ' 공격기 없음: ' + m.moves.map(x => x.id));
    }
  }
});

test('evolvedOnly: 리자드·리자몽·원시회귀 2종은 덤불/AI 에 안 나옴', () => {
  for (const id of EVO_ONLY) { const s = PP.SPECIES[id]; if (!ok(s, '종 없음 ' + id)) continue; ok(s.evolvedOnly === true, id + ' evolvedOnly 아님'); ok(!PP.WILD_LIST.includes(id), id + ' WILD_LIST 에 있음'); }
  for (const id of WILD_NEW) { if (!PP.SPECIES[id]) continue; ok(PP.WILD_LIST.includes(id), id + ' WILD_LIST 에 없음'); ok(!PP.SPECIES[id].evolvedOnly, id + ' evolvedOnly'); ok(PP.SPECIES[id].rarity > 0, id + ' rarity 0'); }
  ok(PP.WILD_LIST.every(id => !PP.SPECIES[id].evolvedOnly), 'WILD_LIST 에 evolvedOnly 섞임');
});

test('PP.EVOLUTIONS 새 진화표', () => {
  // 레벨 진화(일반)는 level, 전설 폼은 coins
  const want = { charmander: ['charmeleon', 0, 16], charmeleon: ['charizard', 0, 36], kyogre: ['kyogre_primal', 400, 0], groudon: ['groudon_primal', 400, 0] };
  for (const [from, [to, coins, level]] of Object.entries(want)) {
    const e = (PP.EVOLUTIONS[from] || []).find(x => x.to === to);
    if (!ok(e, from + '→' + to + ' 없음')) continue;
    if (coins) ok(e.coins === coins, from + '→' + to + ' 코인 ' + e.coins + ' (기대 ' + coins + ')');
    else ok(e.level === level && !e.coins, from + '→' + to + ' 레벨 ' + e.level + ' (기대 ' + level + ')');
    ok(PP.EVOLUTIONS_FROM[to] === from, 'EVOLUTIONS_FROM[' + to + ']');
    if (PP.SPECIES[from] && PP.SPECIES[to]) {
      const m = PP.makeMon(from, 40, seeded(3)); m.enh = 2; PP.recalc(m); const uid = m.uid;
      const r = PP.evolve(m, to);
      ok(r.ok && m.species === to && m.uid === uid && m.enh === 2 && m.level === 40, from + ' 진화 실패/정보 변함');
      ok(m.moves.length <= 4 && new Set(m.moves.map(x => x.id)).size === m.moves.length, to + ' 진화 후 기술 이상');
    }
  }
  ok(!PP.EVOLUTIONS.rayquaza || !PP.EVOLUTIONS.rayquaza.length, '레쿠쟈는 진화 없어야 함');
  ok(PP.canEvolve(PP.makeMon('rayquaza' in PP.SPECIES ? 'rayquaza' : 'mew', 50), 9999).length === 0, '레쿠쟈 canEvolve 결과 있음');
  // 기존 진화도 그대로
  ok((PP.EVOLUTIONS.pikachu || [])[0] && PP.EVOLUTIONS.pikachu[0].level === 30, '피카츄→라이츄 Lv30 아님');
});

const w = (g, id) => { const e = (g && g.pool || []).find(p => p[0] === id); return e ? e[1] : 0; };
const tot = g => (g && g.pool || []).reduce((a, p) => a + p[1], 0);
test('볼 뽑기 PP.GACHA.ball = 30코인, 몬스터볼 60 / 슈퍼볼 28 / 하이퍼볼 11 / 마스터볼 1', () => {
  const g = PP.GACHA.ball;
  if (!ok(g, 'PP.GACHA.ball 없음')) return;
  ok(g.price === 30, '가격 ' + g.price);
  ok(J(g.pool.map(p => p[0]).sort()) === J(['greatball', 'masterball', 'pokeball', 'ultraball']), '풀 구성 ' + J(g.pool));
  const T = tot(g);
  for (const [id, pct] of [['pokeball', 60], ['greatball', 28], ['ultraball', 11], ['masterball', 1]]) ok(Math.abs(w(g, id) / T * 100 - pct) < 0.01, id + ' ' + (w(g, id) / T * 100).toFixed(2) + '% (기대 ' + pct + '%)');
  const cnt = {}; const r = seeded(9); for (let i = 0; i < 20000; i++) { const x = PP.rollGacha('ball', r); cnt[x] = (cnt[x] || 0) + 1; }
  ok(Math.abs(cnt.pokeball / 20000 - 0.6) < 0.02 && (cnt.masterball || 0) > 50 && (cnt.masterball || 0) < 400, 'rollGacha(ball) 분포 ' + J(cnt));
});

test('일반/스페셜 뽑기에서 볼 제거, 확정강화권 ≈1% / ≈5%', () => {
  for (const k of ['normal', 'special']) {
    const g = PP.GACHA[k]; if (!ok(g, k + ' 없음')) continue;
    const balls = g.pool.filter(p => PP.ITEMS[p[0]] && PP.ITEMS[p[0]].kind === 'ball').map(p => p[0]);
    ok(!balls.length, k + ' 에 볼 남음: ' + balls);
  }
  const n = w(PP.GACHA.normal, 'enhance_ticket') / tot(PP.GACHA.normal), s = w(PP.GACHA.special, 'enhance_ticket') / tot(PP.GACHA.special);
  ok(n > 0.007 && n < 0.014, '일반 확정강화권 ' + (n * 100).toFixed(2) + '%');
  ok(s > 0.04 && s < 0.06, '스페셜 확정강화권 ' + (s * 100).toFixed(2) + '%');
});

test('전설 티켓 legend_ticket (kind legend) 스페셜 ≈1%, PP.LEGEND_LIST', () => {
  const it = PP.ITEMS.legend_ticket;
  if (ok(it, 'ITEMS.legend_ticket 없음')) { ok(it.kind === 'legend' && /[가-힣]/.test(it.name) && it.desc, 'legend_ticket kind/이름/설명 ' + J(it)); }
  const p = w(PP.GACHA.special, 'legend_ticket') / tot(PP.GACHA.special);
  ok(p > 0.007 && p < 0.014, '스페셜 전설티켓 ' + (p * 100).toFixed(2) + '%');
  ok(!w(PP.GACHA.normal, 'legend_ticket') && !w(PP.GACHA.ball, 'legend_ticket'), '일반/볼 뽑기에 전설티켓 있음');
  const want = ['mew', 'mewtwo', 'palkia', 'dialga', 'rayquaza', 'kyogre', 'groudon', 'deoxys', 'hooh'];   // 루나아라·자시안·자마젠타는 포켓타워 전용
  ok(Array.isArray(PP.LEGEND_LIST) && J([...PP.LEGEND_LIST].sort()) === J([...want].sort()), 'LEGEND_LIST ' + J(PP.LEGEND_LIST));
  for (const id of PP.LEGEND_LIST || []) ok(PP.SPECIES[id] && !PP.SPECIES[id].evolvedOnly, 'LEGEND_LIST 종 이상 ' + id);
  // 전설 티켓은 배틀/밖에서 일반 아이템처럼 쓰이면 안 됨 (UI가 따로 처리)
  if (it) { const m = PP.makeMon('pikachu', 10); ok(!PP.canUseItem(m, 'legend_ticket'), 'canUseItem(legend_ticket)=true'); }
});

test('모든 아이템: 이름·설명·kind, 뽑기 표 아이템 존재', () => {
  for (const [id, it] of Object.entries(PP.ITEMS)) ok(it.id === id && it.name && it.desc && it.kind, id + ' 필드');
  for (const [k, g] of Object.entries(PP.GACHA)) for (const [id, wt] of g.pool) ok(PP.ITEMS[id] && wt > 0, k + ' ' + id);
});

test('PP.sfx(name) 존재, 아무 이름이나 던지지 않음', () => {
  ok(hasSfx, 'src/sfx.js 없음');
  ok(!sfxErr, 'sfx.js 로드 오류(Node, AudioContext 없음): ' + sfxErr);
  if (!ok(typeof PP.sfx === 'function', 'PP.sfx 함수 없음')) return;
  for (const n of ['hit', 'big', 'faint', 'win', 'lose', 'coin', 'click', 'heal', 'switch', 'ball', 'shake', 'type', 'evolve', 'enhance', '없는이름', '', null, undefined]) {
    try { PP.sfx(n); } catch (e) { ok(false, 'PP.sfx(' + J(n) + ') 던짐: ' + e.message); }
  }
});

test('sfx.js 가 엔진 함수/데이터를 덮어쓰지 않음', () => {
  if (!hasSfx) return ok(false, 'src/sfx.js 없음');
  const changed = keysBeforeSfx.filter(([k, v]) => PP[k] !== v).map(([k]) => k);
  ok(!changed.length, 'sfx.js 가 바꾼 PP 키: ' + changed);
});

// 결정성: sfx 를 배틀 중간중간 불러도 결과가 같아야 함 (battle.rng 안 씀)
function play(seed, withSfx) {
  const r = seeded(seed * 17 + 3), sp = PP.WILD_LIST;
  const team = k => [0, 1, 2].map(i => PP.makeMon(sp[(seed * 3 + k * 5 + i) % sp.length], 15 + ((seed + i * 7) % 60), seeded(seed * 100 + k * 10 + i)));
  const b = PP.newBattle({ sides: [{ name: 'A', team: team(0) }, { name: 'B', team: team(1) }], seed });
  const evs = [];
  for (let t = 0; t < 150 && !b.over; t++) {
    const pick = s => { const v = PP.validActions(b, s); if (v.mustSwitch) return { type: 'switch', index: v.switches[Math.floor(r() * v.switches.length)] }; const o = []; v.moves.forEach((x, i) => x && o.push(i)); return { type: 'move', slot: o.length ? o[Math.floor(r() * o.length)] : 0 }; };
    const a0 = pick(0), a1 = t % 3 ? PP.aiChoose(b, 1, 'hard') : pick(1);
    if (withSfx && typeof PP.sfx === 'function') { PP.sfx('click'); PP.sfx('hit'); }
    const ev = PP.resolveTurn(b, [a0, a1]);
    if (withSfx && typeof PP.sfx === 'function') ev.forEach(e => { try { PP.sfx(e.t === 'damage' ? 'hit' : e.t); } catch (x) {} });
    evs.push(ev);
  }
  return J([evs, b.winner, b.reason, b.rng]);
}
test('결정성: 같은 시드+행동 ⇒ 같은 결과 (새 종 포함, sfx 호출 섞어도 동일)', () => {
  for (let s = 1; s <= 30; s++) {
    const a = play(s, false), b = play(s, false), c = play(s, true);
    ok(a === b, 'seed ' + s + ' 반복 결과 다름');
    ok(a === c, 'seed ' + s + ' sfx 호출로 결과 달라짐');
  }
});

// 그림: engine.js 대체 그림(색 원+이름) 도, art.js 의 _generic 모양도 아니어야 함
function shapeOf(svg) { const i = svg.indexOf('<g filter='); return (i >= 0 ? svg.slice(i) : svg).replace(/ppa[0-9a-z]+/g, 'ID').replace(/#[0-9a-fA-F]{3,8}\b/g, 'C').replace(/-?\d+(\.\d+)?/g, 'N'); }
test('모든 종에 전용 그림 (대체 그림 아님)', () => {
  ok(hasArt, 'src/art.js 없음');
  ok(keysBeforeArt.every(k => PP[k] !== undefined), 'art.js 가 PP 키를 지움');
  PP.SPECIES.__probe__ = { id: '__probe__', name: '탐침', color: '#888888', color2: '#444444' };
  const gen = shapeOf(PP.art('__probe__', { size: 160 }));
  delete PP.SPECIES.__probe__;
  for (const id of PP.SPECIES_LIST) {
    let s; try { s = PP.art(id, { size: 160 }); } catch (e) { ok(false, id + ' art 던짐 ' + e.message); continue; }
    ok(/^\s*<svg[\s\S]*<\/svg>\s*$/.test(s) && !/undefined|NaN/.test(s), id + ' svg 아님/undefined');
    ok(s !== engineArt(id, { size: 160 }), id + ' = engine.js 대체 그림');
    ok(shapeOf(s) !== gen, id + ' = art.js _generic 대체 그림');
    const f = PP.art(id, { size: 48, flip: true }); ok(/<\/svg>\s*$/.test(f), id + ' flip 그림 이상');
  }
  for (const id of Object.keys(PP.ITEMS)) { const s = PP.itemArt(id, 48); ok(/<svg[\s\S]*<\/svg>/.test(s) && !/undefined|NaN/.test(s), 'itemArt ' + id); }
});

done();
