// 공통 로더: 엔진(+선택적으로 그림/효과음)을 Node에서 불러옴.
// 소스 폴더: 환경변수 PP_SRC (기본: 저장소의 src/). 예) PP_SRC=/tmp/head-src node t1.js
const path = require('path'), fs = require('fs');
const SRC = process.env.PP_SRC ? path.resolve(process.env.PP_SRC) : path.join(__dirname, '..', '..', 'src');
globalThis.window = globalThis;
function load(...names) {
  for (const n of names) { const f = path.join(SRC, n); if (fs.existsSync(f)) require(f); else if (n === 'engine.js') throw new Error('engine.js not found in ' + SRC); }
  return globalThis.PP;
}
module.exports = { SRC, load };

// 아주 작은 테스트 도우미: test(이름, fn) / ok(조건, 메시지) / done() → 종료 코드 = 실패 수
const results = [];
let cur = null;
function test(name, fn, tag) {
  cur = { name, tag: tag || '', fails: [] };
  try { fn(); } catch (e) { cur.fails.push('THROW ' + String(e && e.stack || e).split('\n').slice(0, 2).join(' / ')); }
  results.push(cur);
  console.log((cur.fails.length ? 'FAIL ' : 'PASS ') + (cur.tag && !name.includes(cur.tag) ? '[' + cur.tag + '] ' : '') + name + (cur.fails.length ? '\n     - ' + cur.fails.slice(0, 6).join('\n     - ') : ''));
}
function ok(cond, msg) { if (!cond) cur.fails.push(msg); return !!cond; }
function done() {
  const f = results.filter(r => r.fails.length);
  console.log(`\n== ${results.length - f.length}/${results.length} PASS` + (f.length ? ` · FAIL: ${f.map(r => r.name).join(', ')}` : ''));
  process.exitCode = f.length ? 1 : 0;
}
// 기술 직접 지정한 mon
function mk(PP, sp, lv, moves) {
  const m = PP.makeMon(sp, lv, seeded(lv * 7 + sp.length));
  if (moves) m.moves = moves.map(id => ({ id, pp: PP.MOVES[id].pp, maxPp: PP.MOVES[id].pp }));
  return m;
}
function seeded(s) { let a = (s >>> 0) || 1; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }   // mulberry32
module.exports.test = test; module.exports.ok = ok; module.exports.done = done; module.exports.mk = mk; module.exports.seeded = seeded;
