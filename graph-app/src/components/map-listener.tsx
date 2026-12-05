import { useEffect, useRef, useState } from "react"
import { Mic, MicOff } from "lucide-react"
import { hit } from "@/practice"
import { unlock, plop } from "@/feel"
import { micOn, micOff } from "@/voice"

const norm = (t: string) => t.toLowerCase().replace(/[’]/g, "'").replace(/[^a-z' ]/g, " ").split(/\s+/).filter(Boolean)
function overlap(said: string[], target: string[]) {
  const pool = [...said]; let m = 0
  for (const w of target) { const i = pool.indexOf(w); if (i >= 0) { m++; pool.splice(i, 1) } }
  return target.length ? m / target.length : 0
}
const stem = (w: string) => w.replace(/'s$/, "").replace(/(ies)$/, "y").replace(/(es|s)$/, "")
const STOP = new Set("the a an and or but to of in on at for with from by is are was were be been am i you he she it we they me my your our his her its this that these those there here what where when how who which can could would will shall should do does did have has had not no yes yeah okay ok oh hi hello hey please thanks thank sure just so all any some one get got let let's i'm i'd i'll you're it's that's don't can't".split(" "))
// each scene hub also answers to the everyday words people say there
const HUB: Record<string, string[]> = {
  airport: ["airport", "flight", "fly", "flying", "gate", "boarding", "board", "plane", "luggage", "baggage", "bag", "passport", "seat", "check", "security", "ticket"],
  restaurant: ["restaurant", "table", "menu", "order", "bill", "check", "food", "dinner", "lunch", "eat", "waiter", "reservation"],
  cafe: ["cafe", "coffee", "latte", "cappuccino", "cup", "milk", "tea", "espresso"],
  hotel: ["hotel", "room", "key", "reservation", "checkout", "lobby", "towel", "night", "stay"],
  taxi: ["taxi", "cab", "ride", "driver", "uber", "drop", "address", "car"],
  shop: ["shop", "shopping", "size", "try", "fitting", "return", "receipt", "refund", "buy", "price", "store"],
  street: ["street", "way", "direction", "directions", "left", "right", "station", "block", "corner", "walk", "lost", "map"],
  health: ["doctor", "pharmacy", "medicine", "headache", "sick", "pain", "hurt", "fever", "cold"],
  family: ["family", "baby", "son", "kid", "old", "birthday", "daddy", "mommy"],
}
type N = { id: string; type?: string; label?: string; sub?: string; en?: string; example?: string; hub?: string; lines?: [string, string, string][] }

// Mic on the map: say anything from a scene and the light hops across every bubble it belongs to.
export function MapListener({ nodes }: { nodes: N[] }) {
  const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
  const [on, setOn] = useState(false)
  const [heard, setHeard] = useState("")
  const want = useRef(false), rec = useRef<any>(null), fired = useRef<Set<string>>(new Set()), queue = useRef<string[]>([]), busy = useRef(0)

  // word → bubbles that contain it
  const idx = useRef<{ map: Map<string, { id: string; root: boolean }[]>; sents: { id: string; w: string[] }[] } | null>(null)
  if (!idx.current) {
    const map = new Map<string, { id: string; root: boolean }[]>(), sents: { id: string; w: string[] }[] = []
    const add = (w: string, id: string, root: boolean) => { const k = stem(w); if (k.length < 3 || STOP.has(w)) return; const a = map.get(k) || []; if (!a.some((x) => x.id === id)) a.push({ id, root }); map.set(k, a) }
    for (const n of nodes) {
      if (n.type === "root") { const key = n.id.replace(/^root:/, ""); for (const w of [...(HUB[key] || []), ...norm(`${n.sub || ""} ${n.en || ""} ${key}`)]) add(w, n.id, true) }
      else {
        const texts = [...(n.lines || []).map((l) => l[1]), n.example || ""]
        for (const t of texts) { const w = norm(t); if (w.length >= 3) sents.push({ id: n.id, w }); w.forEach((x) => add(x, n.id, false)) }
        if (n.hub) for (const w of HUB[n.hub] || []) add(w, n.id, false)
      }
    }
    idx.current = { map, sents }
  }

  const run = () => {
    if (busy.current > performance.now() || !queue.current.length) return
    const ids = queue.current.splice(0, 7); queue.current = []
    ;(window as any).__hop?.(ids)
    busy.current = performance.now() + 1300
    setTimeout(run, 1320)
  }

  const handle = (alts: string[][], final: boolean, ri: number) => {
    const { map, sents } = idx.current!
    // whole line said → that scene counts as read and celebrates
    if (final) {
      let best: { id: string; s: number } | null = null
      for (const s of sents) for (const a of alts) { const v = overlap(a, s.w); if (v >= 0.7 && (!best || v > best.s)) best = { id: s.id, s: v } }
      if (best) { const r = hit(best.id, "s"); if (r.fresh) { setTimeout(() => (window as any).__celebrate?.(best!.id), 250); return } }
    }
    // each new word lights its hub first, then hops through the scenes that use it
    const score = new Map<string, number>(), roots: string[] = []
    for (const w of alts[0]) {
      const k = stem(w), key = `${ri}:${k}`
      if (fired.current.has(key)) continue
      const m = map.get(k); if (!m) continue
      fired.current.add(key)
      for (const x of m) { if (x.root) { if (!roots.includes(x.id)) roots.push(x.id) } else score.set(x.id, (score.get(x.id) || 0) + 1) }
    }
    const ds = [...score.entries()].sort((a, b) => b[1] - a[1]).map((e) => e[0])
    const ids = [...(ds[0] ? [ds[0]] : []), ...roots, ...ds.slice(1)].filter((id) => !queue.current.includes(id))  // closest scene first = the one the map rolls to
    if (!ids.length) return
    if (final && ds[0]) hit(ds[0], "w")
    queue.current.push(...ids); run()
  }

  const held = useRef(false)
  const begin = () => {
    const s = new SR(); rec.current = s
    s.lang = "en-US"; s.interimResults = true; s.continuous = true; s.maxAlternatives = 3; fired.current = new Set()
    s.onresult = (e: any) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i]
        setHeard(res[0].transcript)
        const alts = Array.from(res as ArrayLike<any>).map((a: any) => norm(a.transcript))
        handle(alts, res.isFinal, i)
      }
    }
    s.onerror = (e: any) => { if (e.error === "not-allowed" || e.error === "service-not-allowed") { want.current = false; setOn(false); setHeard("需要允许麦克风和语音识别（设置 → Siri 与听写）") } }
    // iOS shows its "Microphone access allowed" banner every time the mic re-opens after the audio session changed,
    // so the keep-alive restart stays inside play-and-record and comes back at once (user 2026-12-01: 苹果不停弹这个)
    s.onend = () => { if (want.current) setTimeout(() => { if (!want.current) return; fired.current = new Set(); try { s.start() } catch { begin() } }, 30); else { held.current = false; micOff(); setOn(false) } }
    if (!held.current) { held.current = true; micOn() }
    s.start()
  }
  const toggle = () => {
    unlock(); plop()
    if (!SR) { setHeard("这个浏览器不支持语音识别，请用 Safari 打开"); return }
    if (want.current) { want.current = false; localStorage.setItem("mic-on", "0"); rec.current?.stop(); setOn(false); return }
    want.current = true; localStorage.setItem("mic-on", "1"); setOn(true); setHeard("说说看：coffee、taxi、check in…"); begin()
  }
  // remember the mic: if it was on last time, the first touch anywhere turns it back on
  // (Safari only lets speech recognition start from a user gesture, so it can't start at load)
  useEffect(() => {
    if (!SR || localStorage.getItem("mic-on") !== "1") return
    const first = (e: Event) => { if ((e.target as HTMLElement).closest?.("button")) return; if (!want.current) { unlock(); want.current = true; setOn(true); setHeard("麦克风已自动打开"); begin() } }
    window.addEventListener("pointerdown", first, { once: true, capture: true })
    return () => window.removeEventListener("pointerdown", first, { capture: true } as any)
  }, [])
  useEffect(() => () => { want.current = false; rec.current?.abort() }, [])
  // 2026-12-01 user: entering a scene page must stop the map mic (the page listens for itself), and bring it back after
  useEffect(() => {
    let was = false
    const open = () => { was = want.current; if (was) { want.current = false; rec.current?.abort(); setOn(false) } }
    const close = () => { if (was && SR) { was = false; setTimeout(() => { want.current = true; setOn(true); try { begin() } catch {} }, 450) } }
    window.addEventListener("page-open", open); window.addEventListener("page-close", close)
    return () => { window.removeEventListener("page-open", open); window.removeEventListener("page-close", close) }
  }, [])

  return (
    <div className="fixed bottom-0 left-0 z-10 flex items-center gap-2 pl-4 pb-[max(16px,env(safe-area-inset-bottom))]">
      <button onClick={toggle}
        className={"grid h-12 w-12 place-items-center rounded-full text-[#3a2203] transition active:scale-95 " + (on ? "bg-[#ffd48a] shadow-[0_0_24px_8px_rgba(255,200,90,0.55)] animate-pulse" : "bg-[#e8a33d] shadow-[0_0_14px_rgba(232,163,61,0.5)]")}>
        {on ? <Mic size={22} /> : <MicOff size={20} />}
      </button>
      {heard && <div className="max-w-[46vw] truncate rounded-full bg-white/80 px-3 py-1.5 text-xs text-[#1c1c1e] shadow backdrop-blur">{heard}</div>}
    </div>
  )
}
