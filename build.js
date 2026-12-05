// src/ui.html + engine.js + sfx.js + art.js → index.html (단일 파일)
const fs = require('fs'), path = require('path');
const src = process.argv[2] || path.join(__dirname, 'src'), out = path.join(__dirname, 'index.html');
let html = fs.readFileSync(path.join(src, 'ui.html'), 'utf8');
for (const f of ['engine.js', 'sfx.js', 'art.js']) {
  const p = path.join(src, f);
  const re = new RegExp(`<script src="${f.replace('.', '\.')}"></script>`);
  if (!re.test(html)) { console.warn('no tag for', f); continue; }
  const code = fs.existsSync(p) ? fs.readFileSync(p, 'utf8').replace(/<\/script/gi, '<\/script') : '';
  html = html.replace(re, () => `<script>\n${code}\n</script>`);
}
if (/src="(engine_stub|sb_mock)/.test(html)) throw new Error('stub/mock left in ui.html');
fs.writeFileSync(out, html);
const ver = (html.match(/const APP_VERSION = '([^']+)'/) || [])[1];
if (ver) { fs.writeFileSync(path.join(__dirname, 'version.json'), JSON.stringify({ v: ver }) + '\n'); console.log('version', ver); }
console.log('wrote', out, (html.length / 1024).toFixed(0) + 'KB');
