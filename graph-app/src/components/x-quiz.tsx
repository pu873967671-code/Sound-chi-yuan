// X 推荐 mini-game (user 2026-12-02: 「x可以也有交互么」)
// word: 猜意思 → 填空 → 跟读 ; sentence: 选意思 → 拼句 → 跟读. Score = % right first try.
import { useEffect, useMemo, useRef, useState } from "react"
import { motion } from "motion/react"
import { Mic, Volume2 } from "lucide-react"
import { ding, win, unlock, tick } from "@/feel"
import { micOn, micOff, play, unlockVoice } from "@/voice"
import { logPlay } from "@/history"

type X = { id: string; label: string; detail: string; example?: string; zh?: string }
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9' ]/g, " ").split(/\s+/).filter(Boolean)
const overlap = (heard: string, target: string) => { const h = new Set(norm(heard)), t = norm(target); return t.filter((w) => h.has(w)).length / Math.max(1, t.length) }
const shuffle = <T,>(a: T[]) => a.map((x) => [Math.random(), x] as const).sort((p, q) => p[0] - q[0]).map((p) => p[1])
const pick = <T,>(a: T[], n: number) => shuffle(a).slice(0, n)
const mean = (x: X) => x.detail.split("｜")[0].replace(/^.*→\s*/, "").split(/[；;，,]/)[0].trim() || x.detail.split("｜")[0]
const say = (t: string) => { unlockVoice(); play((window as any).GRAPH?.tts?.[t], t) }
function buzz() {
  try { const C = (window as any).__ac || new AudioContext(); (window as any).__ac = C; const o = C.createOscillator(), g = C.createGain(); o.frequency.setValueAtTime(220, C.currentTime); o.frequency.exponentialRampToValueAtTime(150, C.currentTime + 0.18); g.gain.setValueAtTime(0.16, C.currentTime); g.gain.exponentialRampToValueAtTime(0.001, C.currentTime + 0.22); o.connect(g).connect(C.destination); o.start(); o.stop(C.currentTime + 0.25) } catch {}
  navigator.vibrate?.([30, 40, 30])
}
export const xBest = (id: string) => { try { return JSON.parse(localStorage.getItem("xplay-v1") || "{}")[id] || 0 } catch { return 0 } }

type Step = { kind: "choice"; title: string; prompt: string; opts: { t: string; ok: boolean }[] } | { kind: "order"; title: string; words: string[] } | { kind: "say"; title: string; text: string }

export function XQuiz({ n, pool, onExit, onNext }: { n: X; pool: X[]; onExit: () => void; onNext?: () => void }) {
  const isSent = n.id.startsWith("sent:")
  const sent = n.example || n.label
  const steps: Step[] = useMemo(() => {
    const others = pool.filter((p) => p.id !== n.id)
    const ow = others.filter((p) => !p.id.startsWith("sent:")), os = others.filter((p) => p.id.startsWith("sent:"))
    if (!isSent) {
      const re = new RegExp(`\\b${n.label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\w*`, "i")
      const s: Step[] = [{ kind: "choice", title: "猜意思", prompt: n.label, opts: shuffle([{ t: mean(n), ok: true }, ...pick(ow, 2).map((o) => ({ t: mean(o), ok: false }))]) }]
      if (re.test(sent)) s.push({ kind: "choice", title: "填空", prompt: sent.replace(re, "_____"), opts: shuffle([{ t: n.label, ok: true }, ...pick(ow, 2).map((o) => ({ t: o.label, ok: false }))]) })
      s.push({ kind: "say", title: "读出来", text: sent })
      return s
    }
    const words = norm(sent).length <= 9 ? sent.split(/\s+/) : []
    const s: Step[] = [{ kind: "choice", title: "选意思", prompt: sent, opts: shuffle([{ t: n.zh || "", ok: true }, ...pick(os, 2).map((o) => ({ t: o.zh || "", ok: false }))]) }]
    if (words.length > 2) s.push({ kind: "order", title: "拼句子", words })
    s.push({ kind: "say", title: "读出来", text: sent })
    return s
  }, [n.id])

  const [k, setK] = useState(0), [miss, setMiss] = useState<number[]>([]), [bad, setBad] = useState<string[]>([])
  const [built, setBuilt] = useState<number[]>([]), [order] = useState(() => steps.map((s) => (s.kind === "order" ? shuffle(s.words.map((_, i) => i)) : [])))
  const [heard, setHeard] = useState(""), [listening, setListening] = useState(false)
  const done = k >= steps.length
  const pct = Math.round(((steps.length - miss.length) / steps.length) * 100)
  const rec = useRef<any>(null)
  const st = steps[k]

  useEffect(() => { setBad([]); setBuilt([]); setHeard(""); if (st && st.kind !== "order") { const t = st.kind === "say" ? st.text : !isSent && k === 0 ? n.label : st.kind === "choice" && st.prompt.includes("_____") ? "" : sent; if (t) setTimeout(() => say(t), 350) } }, [k])
  useEffect(() => {
    if (!done) return
    logPlay(n.id, pct); win()
    try { const b = JSON.parse(localStorage.getItem("xplay-v1") || "{}"); b[n.id] = Math.max(b[n.id] || 0, pct); localStorage.setItem("xplay-v1", JSON.stringify(b)); window.dispatchEvent(new Event("play-updated")) } catch {}
  }, [done])
  useEffect(() => () => { rec.current?.abort?.() }, [])

  const wrong = (tag: string) => { buzz(); setBad((b) => [...b, tag]); setMiss((m) => (m.includes(k) ? m : [...m, k])) }
  const right = () => { ding(); setTimeout(() => setK((x) => x + 1), 700) }

  const tapWord = (i: number) => {
    if (st?.kind !== "order" || built.includes(i)) return
    const want = st.words[built.length]
    if (st.words[i] === want) { tick(); const nb = [...built, i]; setBuilt(nb); if (nb.length === st.words.length) { say(sent); right() } }
    else wrong("o" + built.length)
  }
  const listen = () => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    if (!SR || st?.kind !== "say") { setHeard("这个浏览器不支持语音识别"); return }
    unlock(); const s = new SR(); rec.current = s
    s.lang = "en-US"; s.interimResults = true; s.continuous = true
    let ok = false, last = Date.now(), t0 = Date.now()
    const tm = setInterval(() => { if (Date.now() - last > 2400 || Date.now() - t0 > 12000) s.stop() }, 300)
    s.onresult = (e: any) => { last = Date.now(); const txt = Array.from(e.results as ArrayLike<any>).map((r: any) => r[0].transcript).join(" "); setHeard(txt); if (!ok && overlap(txt, st.text) >= 0.6) { ok = true; s.stop() } }
    s.onend = () => { clearInterval(tm); micOff(); setListening(false); if (ok) right(); else wrong("s") }
    s.onerror = () => {}
    micOn(); setListening(true); setHeard(""); s.start()
  }

  return (
    <div className="mx-auto max-w-xl px-4 pb-16 pt-14">
      <div className="mb-4 flex items-center gap-3 px-1">
        <button onClick={onExit} className="rounded-full bg-[#f2f2f7] px-3 py-1 text-sm text-[#3a3a3c]">‹ 返回</button>
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#e5e5ea]"><div className="h-full bg-[#ff6b81] transition-all" style={{ width: `${(Math.min(k, steps.length) / steps.length) * 100}%` }} /></div>
        <span className="text-xs text-[#8e8e93]">{Math.min(k + 1, steps.length)}/{steps.length}</span>
      </div>
      {!done && st && <motion.div key={k} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
        <div className="px-1 text-sm font-semibold text-[#ff6b81]">{st.title}</div>
        {st.kind === "choice" && <>
          <button onClick={() => say(st.prompt.includes("_____") ? sent : st.prompt)} className="w-full rounded-3xl bg-white p-5 text-left shadow-sm active:scale-[.99]">
            <div className={isSent || st.prompt.includes(" ") ? "text-xl italic text-[#1c1c1e]" : "text-4xl font-bold text-[#1c1c1e]"}>{st.prompt}</div>
            <div className="mt-2 flex items-center gap-1 text-xs text-[#8e8e93]"><Volume2 size={14} />点一下听</div>
          </button>
          <div className="space-y-2">{st.opts.map((o, i) => (
            <motion.button key={i} animate={bad.includes("c" + i) ? { x: [0, -8, 8, -5, 5, 0] } : {}} disabled={bad.includes("c" + i)}
              onClick={() => (o.ok ? right() : wrong("c" + i))}
              className={`w-full rounded-2xl px-4 py-3 text-left text-[16px] ${bad.includes("c" + i) ? "bg-[#ffe5e9] text-[#c0394f] line-through" : "bg-[#f2f2f7] text-[#1c1c1e] active:bg-[#e5e5ea]"}`}>{o.t}</motion.button>
          ))}</div>
        </>}
        {st.kind === "order" && <>
          <div className="text-[15px] text-[#3a3a3c]">{n.zh}</div>
          <div className="min-h-[64px] rounded-3xl bg-white p-4 text-xl text-[#1c1c1e] shadow-sm">{built.map((i) => st.words[i]).join(" ") || <span className="text-[#c7c7cc]">按顺序点下面的词</span>}</div>
          <div className="flex flex-wrap gap-2">{order[k].map((i) => (
            <motion.button key={i} animate={bad.includes("o" + built.length) && !built.includes(i) ? { x: [0, -5, 5, 0] } : {}} onClick={() => tapWord(i)}
              className={`rounded-xl px-3 py-2 text-[17px] ${built.includes(i) ? "bg-[#f2f2f7] text-[#c7c7cc]" : "bg-[#fff0f3] text-[#1c1c1e] active:scale-95"}`}>{st.words[i]}</motion.button>
          ))}</div>
        </>}
        {st.kind === "say" && <>
          <button onClick={() => say(st.text)} className="w-full rounded-3xl bg-white p-5 text-left shadow-sm">
            <div className="text-xl italic text-[#1c1c1e]">{st.text}</div><div className="mt-1 text-sm text-[#8e8e93]">{n.zh}</div>
          </button>
          <div className="flex flex-col items-center gap-3 pt-2">
            <button onClick={listening ? () => rec.current?.stop() : listen} className={`grid h-20 w-20 place-items-center rounded-full text-white shadow-lg ${listening ? "animate-pulse bg-[#ff3b30]" : "bg-[#ff6b81]"}`}><Mic size={30} /></button>
            <div className="min-h-[24px] text-center text-[15px] text-[#3a3a3c]">{heard || (bad.includes("s") ? "没听清，再试一次（这题已算错）" : "点麦克风，把句子读出来")}</div>
            {bad.includes("s") && <button onClick={() => setK((x) => x + 1)} className="text-sm text-[#8e8e93]">跳过 ›</button>}
          </div>
        </>}
      </motion.div>}
      {done && <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="mt-6 rounded-3xl bg-white p-8 text-center shadow-sm">
        <div className="text-6xl font-bold text-[#ff6b81]">{pct}%</div>
        <div className="mt-2 text-[15px] text-[#3a3a3c]">{n.label}</div>
        <div className="mt-6 flex justify-center gap-2">
          <button onClick={() => { setK(0); setMiss([]) }} className="rounded-full bg-[#f2f2f7] px-4 py-2 text-sm">再玩一次</button>
          {onNext && <button onClick={onNext} className="rounded-full bg-[#ff6b81] px-4 py-2 text-sm text-white">下一个 ›</button>}
        </div>
      </motion.div>}
    </div>
  )
}
