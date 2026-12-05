# Builds data.js for the etymology graph from words.csv + graph.json
import csv, json, os
P = "/workspace/projects/18ab1317-e65f-4218-a608-ba1c09dfc957"
g = json.load(open(f"{P}/notes/graph.json"))
nodes, links, seen = [], [], set()
for r, info in g["roots"].items():
    nodes.append({"id": "root:" + r, "label": r, "type": "root", "detail": f"{info['lang']}词根：{info['meaning']}"}); seen.add("root:" + r)
learned = set()
for row in csv.DictReader(open(f"{P}/notes/words.csv", encoding="utf-8")):
    w = row["word"]; learned.add(w)
    nodes.append({"id": w, "label": w, "type": "learned", "detail": f"{row['meaning_zh']}｜{row['roots']}｜例：{row['example']}｜复习 {row['review_count']} 次"})
    for r in g["word_roots"].get(w, []):
        links.append({"source": w, "target": "root:" + r})
for c in g["cognates"]:
    if c["word"] in learned: continue
    nodes.append({"id": c["word"], "label": c["word"], "type": "cognate", "detail": c["meaning_zh"]})
    for r in c["roots"]: links.append({"source": c["word"], "target": "root:" + r})
rec=g.get("recommended")
if rec:
    nodes.append({"id":"hub:x","label":"X 推荐","type":"recommended","detail":"你感兴趣的："+"、".join(rec["topics"])+"｜来源："+rec["source"],"example":"We are so back.","zh":"从你点赞、转发、收藏里挑的词和句子","scene":"感兴趣的知识点："+"；".join(rec["topics"])})
    for w in rec["words"]:
        if w["word"] in learned or any(n["id"]==w["word"] for n in nodes): continue
        nodes.append({"id":w["word"],"label":w["word"],"type":"recommended","detail":w["meaning_zh"]+"｜出自 "+w["src"],"example":w["example"],"zh":w["zh"],"scene":w["scene"],**({"post":w["url"]} if w.get("url") else {}),**({"postImg":w["image"]} if w.get("image") else {})})
        links.append({"source":w["word"],"target":"hub:x"})
        for r in w["roots"]: links.append({"source":w["word"],"target":"root:"+r})
    for i,s in enumerate(rec["sentences"]):
        nodes.append({"id":"sent:%d"%i,"label":s["text"],"type":"recommended","detail":s["zh"]+"｜出自 "+s["src"],"example":s["text"],"zh":s["zh"],"scene":s["scene"],**({"post":s["url"]} if s.get("url") else {}),**({"postImg":s["image"]} if s.get("image") else {})})
        links.append({"source":"sent:%d"%i,"target":"hub:x"})
sc=g.get("scenes",{})
for n in nodes:
    w=n["label"]
    if n["type"]!="root" and w in sc:
        n.update(sc[w])
        if os.path.exists(f"{P}/graph-site/img/{w}.jpg"): n["img"]=f"img/{w}.jpg"
for n in nodes:
    if n.get("postImg") and not n.get("img"): n["img"]=n["postImg"]
open(f"{P}/graph-site/data.js", "w", encoding="utf-8").write("window.GRAPH=" + json.dumps({"nodes": nodes, "links": links}, ensure_ascii=False) + ";")
print(len(nodes), "nodes", len(links), "links")
