const http=require('http'),fs=require('fs'),path=require('path');const root=path.join(__dirname,'..','pp');
http.createServer((q,r)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/ui.html';const f=path.join(root,p);if(!f.startsWith(root)||!fs.existsSync(f)){r.writeHead(404);return r.end('nf')}
r.writeHead(200,{'content-type':{'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8'}[path.extname(f)]||'text/plain','cache-control':'no-store'});r.end(fs.readFileSync(f))}).listen(8791,()=>console.log('listening 8791'));
