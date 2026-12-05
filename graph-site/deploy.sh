#!/bin/bash
# Rebuild data.js from words.csv + notes/graph.json, bundle into a Pages _worker.js, deploy to ciyuan-graph.pages.dev
# (Direct asset upload fails: credential injection overwrites the upload JWT, so everything is served from _worker.js.)
set -e; cd "$(dirname "$0")"; python3 build.py
python3 - <<'PY'
import json,glob,base64
T={'html':'text/html; charset=utf-8','js':'application/javascript; charset=utf-8'}
files={'/':'index.html','/index.html':'index.html','/data.js':'data.js','/force-graph.min.js':'force-graph.min.js'}
body={k:[open(f,encoding='utf-8').read(),T[f.rsplit('.',1)[1]]] for k,f in files.items()}
for f in glob.glob('img/*.jpg'): body['/'+f]=[base64.b64encode(open(f,'rb').read()).decode(),'image/jpeg','b64']
open('/tmp/_worker.js','w',encoding='utf-8').write("const F="+json.dumps(body,ensure_ascii=False)+""";
export default {async fetch(req){const f=F[new URL(req.url).pathname];if(!f)return new Response('Not found',{status:404});
const b=f[2]?Uint8Array.from(atob(f[0]),c=>c.charCodeAt(0)):f[0];
return new Response(b,{headers:{'content-type':f[1],'cache-control':f[2]?'public, max-age=86400':'no-cache'}});}};""")
PY
curl -s -X POST https://api.cloudflare.com/client/v4/accounts/37c61fb2c1fef5006b79f558a8a938dc/pages/projects/ciyuan-graph/deployments -F 'manifest={}' -F branch=main -F "_worker.js=@/tmp/_worker.js;type=application/javascript+module" | python3 -c "import sys,json;d=json.load(sys.stdin);print(d['success'],d['errors'])"
