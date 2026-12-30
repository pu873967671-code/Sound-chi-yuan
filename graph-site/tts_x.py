# Natural voice for X 推荐 items (word + example). Generates only missing clips: graph-site/audio/x/<md5>.mp3
import json,hashlib,os,subprocess,sys
AUTH=["-H","Authorization: Bearer "+os.environ["OPENAI_API_KEY"]] if os.environ.get("OPENAI_API_KEY") else []  # Hark injects the key on the wire; other hosts set OPENAI_API_KEY
BASE=os.environ.get("OPENAI_BASE_URL","https://vps.afgpcn.cc.cd/v1")
P=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
g=json.load(open(f"{P}/notes/graph.json",encoding="utf-8")); r=g.get("recommended") or {}
texts=set()
for w in r.get("words",[]): texts.add(w["word"]); w.get("example") and texts.add(w["example"])
for s in r.get("sentences",[]): texts.add(s["text"])
os.makedirs(f"{P}/graph-site/audio/x",exist_ok=True)
lim=int(sys.argv[1]) if len(sys.argv)>1 else 99; n=0
for t in sorted(texts):
    f=f"{P}/graph-site/audio/x/{hashlib.md5(t.encode()).hexdigest()[:12]}.mp3"
    if os.path.exists(f) or n>=lim: continue
    body=json.dumps({"model":"gpt-4o-mini-tts","voice":"coral","input":t,"instructions":"Natural, relaxed American English, like a friend talking casually. Clear but not slow.","response_format":"mp3"})
    raw=f+".raw"
    rc=subprocess.run(["curl","-s","-m","60","-o",raw,"-w","%{http_code}",BASE+"/audio/speech","-H","Content-Type: application/json",*AUTH,"-d",body],capture_output=True,text=True).stdout
    if rc=="200" and os.path.getsize(raw)>1000:
        subprocess.run(["ffmpeg","-y","-loglevel","error","-i",raw,"-ac","1","-b:a","40k",f]); n+=1
    else: print("tts fail",rc,t[:30])
    os.path.exists(raw) and os.remove(raw)
print("tts_x new",n)
