import { Linked } from "@/components/linked"
import { useEffect, useMemo, useRef, useState } from "react"
import { motion, AnimatePresence } from "motion/react"
import { Mic, RotateCcw, Volume2, Languages } from "lucide-react"
import { ding, win, unlock, tick } from "@/feel"
import { micOn, micOff } from "@/voice"
import { play } from "@/voice"
import { logMiss, logHit, logPlay } from "@/history"

// Role-play game: the other person speaks, you answer by picking the natural reply (or saying it).
type Line = [string, string, string]
type Opt = { en: string; why?: string; ok: boolean }

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9' ]/g, " ").split(/\s+/).filter(Boolean)
const overlap = (heard: string, target: string) => { const h = new Set(norm(heard)), t = norm(target); return t.filter((w) => h.has(w)).length / Math.max(1, t.length) }

function buzz() {
  try { const C = (window as any).__ac || new AudioContext(); (window as any).__ac = C; const o = C.createOscillator(), g = C.createGain(); o.type = "sine"; o.frequency.setValueAtTime(220, C.currentTime); o.frequency.exponentialRampToValueAtTime(150, C.currentTime + 0.18); g.gain.setValueAtTime(0.18, C.currentTime); g.gain.exponentialRampToValueAtTime(0.001, C.currentTime + 0.22); o.connect(g).connect(C.destination); o.start(); o.stop(C.currentTime + 0.25) } catch {}
  navigator.vibrate?.([30, 40, 30])
}
const shuffle = <T,>(a: T[]) => a.map((x) => [Math.random(), x] as const).sort((p, q) => p[0] - q[0]).map((p) => p[1])

export function RolePlay({ id, lines, wrong, audio, link = {}, onExit, auto = false, onNext, nextLabel }: { onNext?: () => void; nextLabel?: string; auto?: boolean; id: string; lines: Line[]; audio: string[]; wrong: Record<string, [string, string][]>; link?: Record<string, [number, string][]>; onExit: () => void }) {
  const [i, setI] = useState(0)
  const [shown, setShown] = useState<{ who: string; en: string; zh: string }[]>([])
  const [bad, setBad] = useState<Record<string, string>>({})
  const [miss, setMiss] = useState(0)
  const [missed, setMissed] = useState<number[]>([])
  const mineCount = lines.filter((l) => l[0] === "You").length
  const pct = Math.round(((mineCount - missed.length) / Math.max(1, mineCount)) * 100)
  const [zh, setZh] = useState(false)
  const [listening, setListening] = useState(false)
  const [heard, setHeard] = useState("")
  const [live, setLive] = useState(""), [fin, setFin] = useState(false)
  const end = useRef<HTMLDivElement>(null)
  // after a pass: count down, then fold this scene away and open the next level; 重玩 / 看完整对话 cancel it
  const [cd, setCd] = useState(0)
  useEffect(() => { if (i < lines.length || !onNext) return; setCd(4) }, [i])
  useEffect(() => { if (cd <= 0) return; const t = setTimeout(() => { if (cd === 1) { setCd(-1); tick(); onNext?.() } else setCd(cd - 1) }, 1000); return () => clearTimeout(t) }, [cd])
  const done = i >= lines.length
  const cur = lines[i]
  const mine = cur && cur[0] === "You"
  const opts: Opt[] = useMemo(() => !mine ? [] : shuffle([{ en: cur[1], ok: true }, ...(wrong[String(i)] || []).map(([en, why]) => ({ en, why, ok: false }))]), [i, mine])

  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth", block: "end" }) }, [shown.length, i, bad])
  useEffect(() => {
    if (done || mine) return
    // voice mode: give iOS a moment to hand the audio back from the mic before the other side speaks
    const t = setTimeout(() => play(audio[i], cur[1], () => { setShown((s) => [...s, { who: cur[0], en: cur[1], zh: cur[2] }]); setI((k) => k + 1) }), auto ? (i === 0 ? 900 : 600) : 350)
    setShown((s) => s) ; return () => clearTimeout(t)
  }, [i])
  useEffect(() => {
    if (!done) return
    win(); logPlay(id, pct)
    try { const b = JSON.parse(localStorage.getItem("play-v2") || "{}"); b[id] = Math.max(b[id] || 0, pct); localStorage.setItem("play-v2", JSON.stringify(b)); window.dispatchEvent(new Event("play-updated")) } catch {}
  }, [done])

  const pick = (o: Opt) => {
    unlock()
    if (o.ok) { if (!missed.includes(i)) logHit(id, i); ding(); setBad({}); setHeard(""); setShown((s) => [...s, { who: "You", en: cur[1], zh: cur[2] }]); { let gone = false; const go = () => { if (gone) return; gone = true; setI((k) => k + 1) }; play(audio[i], o.en, () => setTimeout(go, 300)); setTimeout(go, 9000) } }
    else { logMiss(id, i, o.en, o.why || "不太对"); buzz(); setMiss((m) => m + 1); setMissed((x) => x.includes(i) ? x : [...x, i]); setBad((b) => ({ ...b, [o.en]: o.why || "不太对" })) }
  }
  const lis = useRef(false), tries = useRef(0)
  // voice mode (started by reading a line on the page): listen by itself on each of your turns
  useEffect(() => { tries.current = 0; if (auto && mine && !done) { const t = setTimeout(() => talk(), 450); return () => clearTimeout(t) } }, [i, auto])
  const talk = () => {
    if (lis.current) return
    unlock()
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    if (!SR) { setHeard("这个浏览器不能识别语音，用 Safari 试试"); return }
    try {
      const r = new SR(); r.lang = "en-US"; r.interimResults = true; r.maxAlternatives = 3; r.continuous = true
      let last: string[] = [], judged = false, quiet: any = 0
      const judge = () => {
        if (judged) return; judged = true; clearTimeout(quiet)
        if (!last.length) return
        setFin(true)
        const score = (o: Opt) => Math.max(...last.map((a) => overlap(a, o.en)))
        const best = [...opts].sort((a, b) => score(b) - score(a))[0]
        if (score(best) >= 0.6) { setHeard(`读对 ${Math.round(score(best) * 100)}%`); setTimeout(() => { setLive(""); setFin(false); pick(best) }, 700) }
        else { buzz(); setHeard(`${Math.round(score(best) * 100)}% ——灰色的词没听到，再说一次`); retry() }
      }
      const retry = () => { if (auto && tries.current++ < 3) setTimeout(() => talk(), 1400) }
      r.onresult = (e: any) => {
        const res = e.results[e.results.length - 1]
        const t = Array.from(e.results).map((x: any) => x[0].transcript).join(" ")
        last = Array.from(res).map((a: any) => a.transcript as string); if (e.results.length > 1) last = [t, ...last]
        if (live !== t) setLive(t)
        clearTimeout(quiet)
        // slow readers (user 2026-12-01): a pause no longer ends the turn. Pass early only once it already matches;
        // otherwise keep listening until 2.6s of silence (whole turn capped at 15s).
        const good = opts.some((o) => last.some((a) => overlap(a, o.en) >= 0.6))
        if (res.isFinal && good) { judge(); try { r.stop() } catch {} }
        else quiet = setTimeout(() => { try { r.stop() } catch {} }, good ? 900 : 2600)
      }
      r.onerror = (e: any) => { setHeard(e?.error === "no-speech" ? "没听到声音，点下面按钮再说" : e?.error === "aborted" ? "" : "没听清，点下面按钮再说一次"); if (e?.error !== "aborted" && !last.length) { judged = true; retry() } }
      r.onend = () => { micOff(); lis.current = false; setListening(false); judge() }
      lis.current = true; setListening(true); setHeard(""); setLive(""); setFin(false); micOn(); r.start(); setTimeout(() => { try { r.stop() } catch {} }, 15000)
    } catch { lis.current = false; setListening(false); setHeard("点下面的麦克风按钮再说") }
  }

  return (
    <div>
      <div className="mb-3 flex items-center gap-2">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#e5e5ea]"><motion.div className="h-full bg-[#34c759]" animate={{ width: `${(Math.min(i, lines.length) / lines.length) * 100}%` }} /></div>
        <button onClick={() => setZh((z) => !z)} className={"rounded-full p-1.5 " + (zh ? "bg-[#1c1c1e] text-white" : "bg-[#f2f2f7] text-[#1c1c1e]")}><Languages size={15} /></button>
      </div>
      <div className="space-y-2">
        {shown.map((m, k) => { const me = m.who === "You"; return (
          <motion.button key={k} initial={{ opacity: 0, y: 8, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} onClick={() => play(audio[lines.findIndex((l) => l[1] === m.en)], m.en)} className={"flex w-full flex-col text-left " + (me ? "items-end" : "items-start")}>
            <span className="mb-0.5 px-2 text-[11px] text-[#8e8e93]">{me ? "你" : m.who}</span>
            <span className={"max-w-[85%] min-w-0 break-words [overflow-wrap:anywhere] rounded-2xl px-4 py-2.5 " + (me ? "bg-[#007aff] text-white" : "bg-[#f2f2f7] text-[#1c1c1e]")}>
              <span className="block text-[16px]"><Linked text={m.en} link={link[String(lines.findIndex((l) => l[1] === m.en))]} light={me} /></span>
              {(zh || me) && <span className={"block text-[13px] " + (me ? "text-white/75" : "text-[#8e8e93]")}>{m.zh}</span>}
            </span>
          </motion.button>) })}
        {!done && !mine && <div className="flex items-center gap-1 px-3 py-2 text-[#8e8e93]">{[0, 1, 2].map((d) => <motion.span key={d} className="h-2 w-2 rounded-full bg-[#c7c7cc]" animate={{ y: [0, -4, 0] }} transition={{ repeat: Infinity, duration: 0.8, delay: d * 0.15 }} />)}</div>}
      </div>

      {!done && mine && <div className="mt-4">
        <div className="mb-2 text-xs font-medium text-[#8e8e93]">轮到你了：选最地道的一句{zh ? `（${cur[2]}）` : ""}</div>
        <div className="space-y-2">
          {opts.map((o) => <motion.button key={o.en + i} onClick={() => pick(o)} animate={bad[o.en] ? { x: [0, -8, 8, -5, 5, 0] } : {}} transition={{ duration: 0.35 }}
            disabled={!!bad[o.en]} className={"w-full break-words [overflow-wrap:anywhere] rounded-2xl border-2 px-4 py-3 text-left text-[16px] active:scale-[0.98] " + (bad[o.en] ? "border-[#ff3b30]/40 bg-[#fff0ef] text-[#8e8e93]" : "border-[#e5e5ea] bg-white text-[#1c1c1e]")}>
            {live ? <Said text={o.en} heard={live} fin={fin} /> : o.en}
            {bad[o.en] && <span className="mt-1 block text-[13px] text-[#ff3b30]">✗ {bad[o.en]}</span>}
          </motion.button>)}
        </div>
        <button onClick={talk} className={"mt-3 flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-[15px] font-medium " + (listening ? "bg-[#ff3b30] text-white" : "bg-[#fff6e6] text-[#9a6418]")}>
          <Mic size={18} />{listening ? "在听…说吧" : "或者直接说出来"}
        </button>
        {live && <div className="mt-2 rounded-xl bg-[#f2f2f7] px-3 py-2 text-center text-[14px] break-words text-[#1c1c1e]">🎙 {live}</div>}
        {heard && <div className={"mt-1.5 text-center text-[13px] font-medium " + (heard.startsWith("读对") ? "text-[#34c759]" : "text-[#ff9500]")}>{heard}</div>}
      </div>}

      {done && <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 300, damping: 18 }} className="mt-5 rounded-3xl bg-[#fff6e6] p-5 text-center">
        <motion.div initial={{ scale: 0.5 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 260, damping: 14 }} className="text-5xl font-bold text-[#b5781f]">{pct}%</motion.div>
        <div className="mt-2 text-lg font-semibold text-[#1c1c1e]">{pct === 100 ? "一次全对！" : `通关，${mineCount - missed.length}/${mineCount} 句一次答对`}</div>
        <div className="mt-4 flex justify-center gap-2">
          <button onClick={() => { tick(); setCd(0); setI(0); setShown([]); setMiss(0); setMissed([]); setBad({}) }} className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-sm font-medium text-[#1c1c1e] shadow-sm"><RotateCcw size={15} />再玩一次</button>
          <button onClick={() => { setCd(0); onExit() }} className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-sm font-medium text-[#1c1c1e] shadow-sm"><Volume2 size={15} />看完整对话</button>
        </div>
        {onNext && <button onClick={() => { tick(); setCd(-1); onNext() }} className="relative mt-3 w-full overflow-hidden rounded-2xl bg-[#34c759] py-3 text-[16px] font-semibold text-white shadow-[0_8px_20px_rgba(52,199,89,0.35)] active:scale-[0.98]">
          {cd > 0 && <motion.span key="bar" className="absolute inset-y-0 left-0 bg-white/25" initial={{ width: "0%" }} animate={{ width: "100%" }} transition={{ duration: 4, ease: "linear" }} />}
          <span className="relative">下一关：{nextLabel || "下一个情景"} ›{cd > 0 ? `　${cd}` : ""}</span>
        </button>}
      </motion.div>}
      <div ref={end} />
    </div>
  )
}

// best score per scene, 0–100 (old star scores carried over as 33/67/100)
export const bestPct = (id: string) => { try { const v2 = JSON.parse(localStorage.getItem("play-v2") || "{}"), v1 = JSON.parse(localStorage.getItem("play-v1") || "{}"); const srv = ((window as any).GRAPH?.nodes || []).find((n: any) => n.id === id)?.best || 0; return Math.max(v2[id] || 0, Math.round((v1[id] || 0) * 100 / 3), srv) } catch { return 0 } }

// live read-along: words you've said turn green as you speak; after you finish, missed ones go grey
function Said({ text, heard, fin }: { text: string; heard: string; fin: boolean }) {
  const h = new Set(norm(heard))
  return <>{text.split(" ").map((w, k) => { const ok = norm(w).every((x) => h.has(x)) && norm(w).length > 0
    return <span key={k} className={"transition-colors duration-200 " + (ok ? "font-semibold text-[#34c759]" : fin ? "text-[#c7c7cc] underline decoration-[#ff9500] decoration-2 underline-offset-4" : "")}>{w}{" "}</span> })}</>
}
