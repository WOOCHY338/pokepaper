// 테스트용 정적 서버: node tools/bugtests/serve.js  → http://127.0.0.1:8791/
//   /                      → src/ui.html
//   /src/ui.html?mock=1    → Supabase CDN 대신 src/sb_mock.js (가짜 서버, 탭 2개 매칭용)를 끼워서 줌
//   /tools/bugtests/online.html → 온라인(호스트/게스트) 자동 테스트
// 루트 폴더: 환경변수 PP_ROOT (기본: 저장소 루트), 포트: PORT (기본 8791)
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(process.env.PP_ROOT || path.join(__dirname, '..', '..'));
const port = +process.env.PORT || 8791;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.md': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png' };
http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x');
  let p = decodeURIComponent(u.pathname);
  if (p === '/') p = '/src/ui.html';
  const f = path.join(root, p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('not found'); }
  let body = fs.readFileSync(f);
  if (path.extname(f) === '.html' && u.searchParams.get('mock') === '1') {
    const mock = path.relative(path.dirname(f), path.join(root, 'src', 'sb_mock.js')).replace(/\\/g, '/');
    // mockfail=select → 클라우드 불러오기(select)가 네트워크 오류로 실패하는 상황
    const fail = u.searchParams.get('mockfail') === 'select' ? `<script>(function(){var cc=window.supabase.createClient;window.supabase.createClient=function(){var c=cc.apply(this,arguments),f=c.from.bind(c);c.from=function(t){var o=f(t);o.select=function(){return{eq:function(){return{maybeSingle:function(){return Promise.reject(new Error('network down (test)'));}};}};};return o;};return c;};})();</script>` : '';
    body = body.toString('utf8').replace(/<script src="https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/[^"]*"><\/script>/, `<script src="${mock}"></script>` + fail);
  }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' });
  r.end(body);
}).listen(port, '127.0.0.1', () => console.log('listening http://127.0.0.1:' + port + '/  root=' + root));
