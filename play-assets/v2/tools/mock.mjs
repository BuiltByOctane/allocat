import http from 'http'; import T,{UID} from './seed.mjs';
const user={id:UID,aud:'authenticated',role:'authenticated',email:'demo@example.com',email_confirmed_at:'2026-06-01T00:00:00Z',app_metadata:{},user_metadata:{},created_at:'2026-06-01T00:00:00Z'};
http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const H={'access-control-allow-origin':q.headers.origin||'*','access-control-allow-headers':q.headers['access-control-request-headers']||'*','access-control-allow-methods':'*','access-control-allow-credentials':'true','content-type':'application/json'};
 const send=(c,b)=>{r.writeHead(c,H);r.end(b===undefined?'':JSON.stringify(b));};
 q.resume(); if(q.method==='OPTIONS')return send(200,{});
 if(u.pathname.startsWith('/auth/v1/user'))return send(200,user);
 if(u.pathname.startsWith('/rest/v1/rpc/'))return send(404,{message:'none',code:'PGRST202'});
 const t=u.pathname.match(/^\/rest\/v1\/(\w+)/)?.[1]; const one=(q.headers.accept||'').includes('pgrst.object');
 if(q.method!=='GET'&&q.method!=='HEAD')return send(200,one?{}:[]);
 let rows=[...(T[t]||[])];
 for(const [k,v] of u.searchParams){if(['select','order','limit','offset','or'].includes(k))continue;const m=v.match(/^(eq|gte|lte|gt|lt|in|is)\.(.*)$/);if(!m)continue;const [,op,x]=m;
  rows=rows.filter(o=>{const y=o[k];return op==='eq'?String(y)===x:op==='in'?x.slice(1,-1).split(',').map(s=>s.replace(/"/g,'')).includes(String(y)):op==='is'?String(y)===x:op==='gte'?String(y)>=x:op==='lte'?String(y)<=x:op==='gt'?String(y)>x:String(y)<x;});}
 const l=+u.searchParams.get('limit');if(l)rows=rows.slice(0,l);
 if(one)return rows[0]?send(200,rows[0]):send(406,{code:'PGRST116',message:'0 rows'});
 H['content-range']=`0-${rows.length}/${rows.length}`;send(200,rows);
}).listen(54399,'127.0.0.1');
