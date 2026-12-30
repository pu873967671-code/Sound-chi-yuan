#!/bin/bash
# Rebuild data (words.csv + notes/graph.json), vite build, bundle dist/ into a Pages _worker.js, deploy to ciyuan-graph.pages.dev
# (Direct asset upload fails: credential injection overwrites the upload JWT, so everything is served from _worker.js.)
set -e; cd "$(dirname "$0")"; P=..
(timeout 40 python3 $P/graph-site/tts_x.py 8 || true) && (timeout 50 python3 $P/graph-site/link_x.py || true) && python3 $P/graph-site/build.py && cp $P/graph-site/data.js public/ && mkdir -p public/img && cp $P/graph-site/img/*.jpg public/img/ && rm -rf public/img/panel && cp -r $P/graph-site/img/panel public/img/ && rm -rf public/img/dlg && cp -r $P/graph-site/img/dlg public/img/ && rm -rf public/img/ico && cp -r $P/graph-site/img/ico public/img/ && rm -rf public/audio && cp -r $P/graph-site/audio public/
cp $P/notes/clips.json src/clips.json
npx vite build >/dev/null
python3 - <<'PY'
import os,json,base64
T={'html':'text/html; charset=utf-8','js':'application/javascript; charset=utf-8','css':'text/css; charset=utf-8','jpg':'image/jpeg','png':'image/png','svg':'image/svg+xml','mp3':'audio/mpeg','webp':'image/webp'}
F={}
for root,_,files in os.walk('dist'):
  for f in files:
    path=os.path.join(root,f); url=path[4:]; ext=f.rsplit('.',1)[-1]
    if ext in ('jpg','png','mp3','webp'): F[url]=[base64.b64encode(open(path,'rb').read()).decode(),T[ext],1]
    else: F[url]=[open(path,encoding='utf-8').read(),T.get(ext,'text/plain'),0]
F['/']=F['/index.html']
open('/tmp/_worker.js','w',encoding='utf-8').write("const F="+json.dumps(F,ensure_ascii=False)+""";
const J=(o,s)=>new Response(JSON.stringify(o),{status:s||200,headers:{'content-type':'application/json','cache-control':'no-store'}});
export default {async fetch(req,env){const P=new URL(req.url).pathname;
if(P==='/api/hist'){if(!env.HIST)return J({error:'no kv'},503);
if(req.method==='GET')return J(JSON.parse(await env.HIST.get('hist')||'{"plays":[],"lines":{}}'));
if(req.method==='POST'){const b=await req.text();if(b.length>200000)return J({error:'too big'},413);await env.HIST.put('hist',b);return J({ok:1});}}
if(P==='/api/play'&&req.method==='POST'){if(!env.HIST)return J({error:'no kv'},503);const q=await req.json();const h=JSON.parse(await env.HIST.get('hist')||'{"plays":[],"lines":{}}');
h.plays=[{id:String(q.id),pct:Math.max(0,Math.min(100,+q.pct||0)),t:Date.now(),src:'panel'},...(h.plays||[])].slice(0,50);await env.HIST.put('hist',JSON.stringify(h));return J({ok:1});}
const f=F[P];if(!f)return new Response('Not found',{status:404});
const b=f[2]?Uint8Array.from(atob(f[0]),c=>c.charCodeAt(0)):f[0];
const imm=/\\/assets\\//.test(new URL(req.url).pathname)||f[2];
const h={'content-type':f[1],'cache-control':imm?'public, max-age=86400':'no-cache','accept-ranges':'bytes'};
const rg=f[2]&&req.headers.get('range');if(rg){const m=/bytes=(\\d*)-(\\d*)/.exec(rg);const L=b.length;let s=m&&m[1]?+m[1]:0,e=m&&m[2]?+m[2]:L-1;if(m&&!m[1]&&m[2]){s=L-+m[2];e=L-1}e=Math.min(e,L-1);
return new Response(b.slice(s,e+1),{status:206,headers:{...h,'content-range':`bytes ${s}-${e}/${L}`,'content-length':String(e-s+1)}});}
return new Response(b,{headers:h});}};""")
PY
ls -la /tmp/_worker.js | awk '{print "worker bytes",$5}'
curl -s -X POST ${CLOUDFLARE_API_TOKEN:+-H "Authorization: Bearer $CLOUDFLARE_API_TOKEN"} https://api.cloudflare.com/client/v4/accounts/37c61fb2c1fef5006b79f558a8a938dc/pages/projects/ciyuan-graph/deployments -F 'manifest={}' -F branch=main -F "_worker.js=@/tmp/_worker.js;type=application/javascript+module" | python3 -c "import sys,json;d=json.load(sys.stdin);print(d['success'],d['errors'])"
