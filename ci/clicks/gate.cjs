// stand-in for Supabase's front door: sign-in answers + /rest/v1 → PostgREST. Everything else (data, rules, functions) is real.
const http=require('http'),crypto=require('crypto');const SECRET='e2e-only-secret-that-is-at-least-32-characters',REST=3998;
const b=(x)=>Buffer.from(x).toString('base64url');exports.jwt=(sub,role='authenticated')=>{const h=b('{"alg":"HS256","typ":"JWT"}')+'.'+b(JSON.stringify({...(sub?{sub,email:sub.slice(-2)+'@t.test'}:{}),role,aud:'authenticated',exp:Math.floor(Date.now()/1000)+86400}));return h+'.'+crypto.createHmac('sha256',SECRET).update(h).digest('base64url')};
exports.NAMES=["Amit Sud","Raj Mehta","Nihar Shah","Karan Patel","Sam Lee","Vikram Rao","Bo Li","Lex Rivera","Dev Kapoor","Arjun Nair","Mo Khan","Arun Rao"];exports.uid=(i)=>`e2e00000-0000-0000-0000-0000000000${String(i).padStart(2,'0')}`;
exports.EXTRA={};   // id → name: accounts a path makes for itself (new sign-ups)
exports.user=(id)=>({id,aud:'authenticated',role:'authenticated',email:`e2e${Number(id.slice(-2))}@t.test`,user_metadata:{full_name:exports.EXTRA[id]||exports.NAMES[Number(id.slice(-2))-1]||'x'},app_metadata:{provider:'google'},created_at:'2026-01-01T00:00:00Z'});
const sub=(r)=>{try{return JSON.parse(Buffer.from((r.headers.authorization||'').split('.')[1],'base64url')).sub}catch{return null}};
exports.start=()=>new Promise(ok=>{const s=http.createServer((q,r)=>{const cors={'access-control-allow-origin':q.headers.origin||'*','access-control-allow-headers':q.headers['access-control-request-headers']||'*','access-control-allow-methods':'*','access-control-expose-headers':'*','access-control-allow-credentials':'true'};
if(q.method==='OPTIONS'){r.writeHead(204,cors);return r.end()}
const J=(c,o)=>{r.writeHead(c,{...cors,'content-type':'application/json'});r.end(JSON.stringify(o))};
if(q.url.startsWith('/auth/v1/user')){const u=sub(q);return u?J(200,exports.user(u)):J(401,{msg:'no'})}
if(q.url.startsWith('/auth/v1/logout')){r.writeHead(204,cors);return r.end()}
if(q.url.startsWith('/storage/v1/object')){q.resume();return q.on('end',()=>J(200,q.method==='DELETE'?[]:{Key:'x',Id:'x',path:'x',fullPath:'x'}))}   // photo files: accepted and dropped; the bucket's own rules are not tested here
if(!q.url.startsWith('/rest/v1'))return J(404,{message:'not here'});
if(exports.cut&&q.method!=='GET'&&exports.cut.test(q.url)){exports.cuts=(exports.cuts||0)+1;return q.socket.destroy()}const h={...q.headers};delete h.host;delete h.apikey;delete h.origin;const p=http.request({port:REST,host:'127.0.0.1',method:q.method,path:q.url.slice(8)||'/',headers:h},(x)=>{const hh={...x.headers,...cors};r.writeHead(x.statusCode,hh);x.pipe(r)});p.on('error',()=>J(502,{message:'db'}));q.pipe(p)});s.listen(3997,()=>ok(s))});

if(require.main===module)console.log(exports.jwt(null,process.argv[2]||'anon'));
