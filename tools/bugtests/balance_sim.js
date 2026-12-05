// 밸런스 시뮬레이션: 어려움 AI끼리 여러 판 붙여 승률 비교 (밸런스 끔 / 켬)
// 사용: node tools/bugtests/balance_sim.js [판수=200]
const L = require('./load');
const PP = L.load('engine.js');
const { seeded } = L;
const N = +process.argv[2] || 200;
if (process.env.BAL) Object.assign(PP.BALANCE, JSON.parse(process.env.BAL));   // 조정 실험: BAL='{"kHi":0.3}'

function mon(sp, lv, enh, seed) { const m = PP.makeMon(sp, lv, seeded(seed)); m.enh = enh | 0; PP.recalc(m); m.hp = m.maxHp; return m; }
function team(list, lv, enh, seed) { return list.map((sp, i) => mon(sp, lv, enh, seed * 31 + i)); }

function play(t0, t1, seed, balance) {
  const b = PP.newBattle({ sides: [{ name: 'A', team: t0 }, { name: 'B', team: t1 }], seed, balance });
  let g = 0;
  while (!b.over && g++ < 400) {
    for (let s = 0; s < 2; s++) if (b.needSwitch[s] && !b.over) PP.forceSwitch(b, s, PP.aiChoose(b, s, 'hard').index);
    if (b.over) break;
    PP.resolveTurn(b, [PP.aiChoose(b, 0, 'hard'), PP.aiChoose(b, 1, 'hard')]);
  }
  return b.over ? b.winner : null;
}
// 언더독(A) 승률. 팀은 판마다 후보에서 무작위 3마리(시드 고정), 자리 편향을 없애려고 절반은 자리를 바꿔서
function pick3(pool, r) { const p = pool.slice(), o = []; while (o.length < 3) o.push(p.splice(Math.floor(r() * p.length), 1)[0]); return o; }
function rate(A, B, balance, n) {
  let w = 0;
  for (let i = 0; i < n; i++) {
    const r = seeded(i * 7919 + 17);
    const spA = A.sp.length > 3 ? pick3(A.sp, r) : A.sp, spB = B.same ? spA : B.sp.length > 3 ? pick3(B.sp, r) : B.sp;
    const ta = team(spA, A.lv, A.enh, i + 1), tb = team(spB, B.lv, B.enh, i + 1001);
    if (i % 2) { if (play(tb, ta, 7 + i * 13, balance) === 1) w++; }
    else if (play(ta, tb, 7 + i * 13, balance) === 0) w++;
  }
  return w / n;
}
const START3 = ['charizard', 'blastoise', 'venusaur'];
const NONLEG = ['charizard', 'blastoise', 'venusaur', 'raichu', 'lucario', 'magnezone'];                 // 일반·희귀 최종진화
const LEG = ['mewtwo', 'dialga', 'palkia', 'kyogre', 'groudon', 'rayquaza', 'mew', 'hooh', 'deoxys'];     // 기본 전설
const TOP = ['groudon_primal', 'kyogre_primal', 'rayquaza_mega', 'mewtwo_mega_x', 'mewtwo_mega_y', 'zygarde', 'regigigas', 'dialga_origin', 'palkia_origin'];
const ALL = NONLEG.concat(LEG, TOP);
const CASES = [
  ['거울전 (같은 팀 Lv50, 기준 50%)', { sp: ALL, lv: 50 }, { same: true, lv: 50 }],
  ['일반 최종진화 Lv50+0 vs 기본 전설 Lv50+0', { sp: NONLEG, lv: 50 }, { sp: LEG, lv: 50 }],
  ['일반 최종진화 Lv50+5 vs 기본 전설 Lv50+10', { sp: NONLEG, lv: 50, enh: 5 }, { sp: LEG, lv: 50, enh: 10 }],
  ['일반 최종진화 Lv50+0 vs 원시·메가·오리진·지가르데·레지기가스 Lv50+10', { sp: NONLEG, lv: 50 }, { sp: TOP, lv: 50, enh: 10 }],
  ['스타팅 3종(리자몽·거북왕·이상해꽃) Lv50+0 vs 원시그란돈·메가레쿠쟈·지가르데 Lv50+10', { sp: START3, lv: 50 }, { sp: ['groudon_primal', 'rayquaza_mega', 'zygarde'], lv: 50, enh: 10 }],
  ['같은 팀 Lv30+0 vs Lv80+0', { sp: ALL, lv: 30 }, { same: true, lv: 80 }],
  ['같은 팀 Lv30+0 vs Lv80+5', { sp: ALL, lv: 30 }, { same: true, lv: 80, enh: 5 }],
  ['기본 전설 Lv30+0 vs 기본 전설 Lv80+10', { sp: LEG, lv: 30 }, { sp: LEG, lv: 80, enh: 10 }],
  ['최악: 일반 최종진화 Lv40+5 vs 원시·메가 등 Lv90+10', { sp: NONLEG, lv: 40, enh: 5 }, { sp: TOP, lv: 90, enh: 10 }],
  ['초보: 피카츄·파이리·꼬부기 Lv15 vs 기본 전설 Lv60+5', { sp: ['pikachu', 'charmander', 'squirtle'], lv: 15 }, { sp: LEG, lv: 60, enh: 5 }],
];
console.log('언더독(왼쪽) 승률, ' + N + '판씩 · 어려움 AI 양쪽');
for (const [name, A, B] of CASES) {
  const off = process.env.ONLY_ON ? NaN : rate(A, B, false, N), on = rate(A, B, true, N);
  console.log(name + '\n    밸런스 끔 ' + (off * 100).toFixed(1) + '%  →  켬 ' + (on * 100).toFixed(1) + '%');
}
