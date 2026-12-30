# Generate missing image + voice clips for dialogues: python3 gen_dlg.py id1 id2 ...
import json,os,subprocess,sys,base64,io
from PIL import Image
AUTH=["-H","Authorization: Bearer "+os.environ["OPENAI_API_KEY"]] if os.environ.get("OPENAI_API_KEY") else []  # Hark injects the key on the wire; other hosts set OPENAI_API_KEY
BASE=os.environ.get("OPENAI_BASE_URL","https://vps.afgpcn.cc.cd/v1")
P=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
d=json.load(open(f"{P}/notes/dialogues.json",encoding="utf-8"))
V={"You":"ash","Agent":"coral","Staff":"sage","Attendant":"shimmer","Officer":"onyx","Server":"nova","Clerk":"verse","Driver":"fable"}
API=BASE
def curl(url,body,out):
    return subprocess.run(["curl","-s","-m","240","-o",out,"-w","%{http_code}",url,"-H","Content-Type: application/json",*AUTH,"-d",json.dumps(body)],capture_output=True,text=True).stdout
def tts(text,voice,f):
    if os.path.exists(f): return
    raw=f+".raw"
    rc=curl(f"{API}/audio/speech",{"model":"gpt-4o-mini-tts","voice":voice,"input":text,"instructions":"Natural, relaxed American English, like a real everyday conversation. Clear but not slow.","response_format":"mp3"},raw)
    if rc=="200" and os.path.getsize(raw)>1000: subprocess.run(["ffmpeg","-y","-loglevel","error","-i",raw,"-ac","1","-b:a","40k",f])
    else: print("tts fail",rc,text[:30])
    os.path.exists(raw) and os.remove(raw)
def img(x):
    f=f"{P}/graph-site/img/dlg/{x['id']}.jpg"
    if os.path.exists(f): return
    out=f"/tmp/img-{x['id']}.json"
    rc=curl(f"{API}/images/generations",{"model":"gpt-image-2","prompt":x["pic"]+". Warm, friendly flat illustration, soft daylight, clean shapes, no text, no letters, no logos.","size":"1024x1024","quality":"medium","n":1},out)
    try:
        j=json.load(open(out)); b=j["data"][0].get("b64_json")
        raw=base64.b64decode(b) if b else subprocess.run(["curl","-s",j["data"][0]["url"]],capture_output=True).stdout
        im=Image.open(io.BytesIO(raw)).convert("RGB"); im.thumbnail((520,520)); im.save(f,"JPEG",quality=82,optimize=True); print("img ok",x["id"])
    except Exception as e: print("img fail",x["id"],rc,open(out).read()[:200])
for x in d["dialogues"]:
    if x["id"] not in sys.argv[1:]: continue
    img(x)
    for i,(who,en,zh) in enumerate(x["lines"]): tts(en,V.get(who,"coral"),f"{P}/graph-site/audio/{x['id']}-{i}.mp3")
    tts(x["phrase"],"ash",f"{P}/graph-site/audio/{x['id']}-key.mp3")
    print("done",x["id"])
