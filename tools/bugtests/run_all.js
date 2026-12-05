// 엔진 Node 테스트 전부 실행: node tools/bugtests/run_all.js   (PP_SRC=폴더 로 다른 소스)
// 브라우저 온라인 테스트는 serve.js 실행 후 online.html#timer|hostsilent|finaldrop|cloudfail
const { spawnSync } = require('child_process'), path = require('path');
const tests = ['t6_rules.js', 't7_upcoming.js', 't8_species.js', 't1.js', 't3.js', 't4.js', 't9_balance.js', 't10_growth.js'];
let bad = 0;
for (const t of tests) {
  const r = spawnSync(process.execPath, [path.join(__dirname, t)], { encoding: 'utf8', env: process.env, timeout: 600000 });
  const outp = (r.stdout || '') + (r.stderr || '');
  const sum = outp.split('\n').filter(l => /^== |^DONE|^FAIL|^BUG:|^\s+- |art OK|Error/.test(l)).join('\n');
  console.log('### ' + t + ' (exit ' + r.status + ')\n' + (sum || outp.slice(-800)) + '\n');
  if (r.status) bad++;
}
console.log(bad ? bad + '개 파일에 실패 있음' : '전부 통과');
process.exitCode = bad ? 1 : 0;
