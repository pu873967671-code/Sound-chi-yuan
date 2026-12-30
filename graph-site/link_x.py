# 连读 marks for X 推荐 sentences: graph.json recommended.link {text: [[wordIdx, "IPA"]]}; wordIdx = word (split on " ") that links into the next. Only fills missing.
import json,os,subprocess,re
AUTH=["-H","Authorization: Bearer "+os.environ["OPENAI_API_KEY"]] if os.environ.get("OPENAI_API_KEY") else []  # Hark injects the key on the wire; other hosts set OPENAI_API_KEY
BASE=os.environ.get("OPENAI_BASE_URL","https://vps.afgpcn.cc.cd/v1")
P=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
gp=f"{P}/notes/graph.json"; g=json.load(open(gp,encoding="utf-8")); r=g.get("recommended") or {}
L=r.setdefault("link",{})
texts=[w["example"] for w in r.get("words",[]) if w.get("example")]+[s["text"] for s in r.get("sentences",[])]
todo=[t for t in texts if t not in L][:4]
if todo:
    prompt=("For each English sentence, list the connected-speech (linking) spots a native US speaker would use in casual speech: consonant→vowel linking, flap t, etc. "
      "Words are split by single spaces, 0-indexed. Each spot = [i, \"IPA of words i and i+1 joined\"], e.g. 'Hi, I'd like to check in.' -> [[4,\"tʃɛ kɪn\"]]. Max 3 spots per sentence, only clear ones, [] if none. "
      "Return ONLY a JSON object mapping each sentence exactly to its list.\n"+json.dumps(todo,ensure_ascii=False))
    body=json.dumps({"model":"gpt-5.6-sol","messages":[{"role":"user","content":prompt}]})
    out=subprocess.run(["curl","-s","-m","50",BASE+"/chat/completions","-H","Content-Type: application/json",*AUTH,"-d",body],capture_output=True,text=True).stdout
    try:
        c=json.loads(out)["choices"][0]["message"]["content"]; m=json.loads(re.search(r"\{.*\}",c,re.S).group(0))
        for t in todo:
            v=m.get(t); n=len(t.split(" "))
            if isinstance(v,list): L[t]=[[int(a),str(b)] for a,b in v if 0<=int(a)<n-1]
        json.dump(g,open(gp,"w",encoding="utf-8"),ensure_ascii=False,indent=1)
    except Exception as e: print("link_x fail",e,out[:200])
print("link_x",len(L),"of",len(texts))
