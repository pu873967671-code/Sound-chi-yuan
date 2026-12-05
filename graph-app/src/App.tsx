import { readHist, syncHist, type Miss } from "@/history"
import CLIPS from "@/clips.json"
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { WatchGrid } from "@/components/watch-grid"
import { unlock, tick, win, ding } from "@/feel"
import { motion, AnimatePresence, useMotionValue, useTransform, animate } from "motion/react"
import { Volume2, Film, Youtube, BookOpen } from "lucide-react"
import { ExpandableScreen, ExpandableScreenTrigger, ExpandableScreenContent, useExpandableScreen } from "@/components/ui/expandable-screen"
import { ClipPlayer } from "@/components/clip-player"
import { MapListener } from "@/components/map-listener"
import { play as voice, playAll, unlockVoice, micOn, micOff } from "@/voice"
import { Linked } from "@/components/linked"
import { RolePlay, bestPct } from "@/components/role-play"
import { XQuiz, xBest } from "@/components/x-quiz"
import { todayPick, timesPlayed } from "@/today"
import { RootCarousel } from "@/components/ui/root-carousel"

type N = { id: string; label: string; type: "root" | "learned" | "cognate" | "recommended" | "dialog"; detail: string; lines?: [string, string, string][]; hub?: string; wrong?: Record<string, [string, string][]>; audio?: string[]; keyAudio?: string; best?: number; link?: Record<string, [number, string][]>; example?: string; zh?: string; scene?: string; img?: string; post?: string; postImg?: string; x?: number; y?: number }
type L = { source: any; target: any; why?: string }
const DATA: { nodes: N[]; links: L[] } = (window as any).GRAPH
const COLOR = { root: "#e8a33d", learned: "#7aa2f7", cognate: "#8a8a96", recommended: "#ff6b81", dialog: "#34c759" }
const RADIUS = { root: 9, learned: 6, cognate: 4, recommended: 6, dialog: 6 }
const TYPE = { root: "词根", learned: "学过", cognate: "同根词", recommended: "X 推荐", dialog: "情景对话" }

const sid = (x: any) => (typeof x === "object" ? x.id : x)
const neighbors = (id: string) => DATA.links.flatMap((l) => sid(l.source) === id ? [sid(l.target)] : sid(l.target) === id ? [sid(l.source)] : [])
const RANK = { dialog: 0, recommended: 1, learned: 2, cognate: 3, root: 4 }
const ALL = DATA.nodes.filter((n) => n.type !== "root" && n.id !== "hub:x").sort((a, b) => RANK[a.type] - RANK[b.type]).map((n) => n.id)
// paging stays inside its own block: dialogue scenes page among themselves, X 推荐 among themselves
const XS = ALL.filter((id) => DATA.nodes.find((n) => n.id === id)?.type === "recommended"), DS = ALL.filter((id) => !XS.includes(id))
let ORDER = DS
// level chain (user 2026-12-01): passing a scene leads straight into the next one
const DLG = DS.filter((id) => DATA.nodes.find((n) => n.id === id)?.type === "dialog")
// skip scenes already played (user 2026-12-02: 做过不用每次重新来); once all are played, the weakest one
const nextLevel = (id: string) => { const i = DLG.indexOf(id), rest = [...DLG.slice(i + 1), ...DLG.slice(0, i)]; return rest.find((d) => !bestPct(d) && !timesPlayed(d)) || rest.slice().sort((a, b) => bestPct(a) - bestPct(b))[0] || DLG[(i + 1) % DLG.length] }
const setBlock = (id: string) => { ORDER = XS.includes(id) || id === "hub:x" ? XS : DS }
const byId = (id: string) => DATA.nodes.find((n) => n.id === id)!
const short = (n: N) => n.detail.split("｜")[0]

// natural pre-recorded voice when the text has one (X 推荐 etc., GRAPH.tts), else system speech
function say(t: string) { unlockVoice(); voice((DATA as any).tts?.[t], t) }

// Overall score: average of every scene's best %. Scenes keep being added, so 100% is a moving goal.
// Game HUD: one badge (grey < 30%, silver 30–69%, gold ≥ 70%) + score + thin bar to the next badge.
const TIERS = [
  { at: 0, name: "grey", a: "#d9dde3", b: "#9aa1ab", c: "#6b7280", glow: "rgba(120,130,145,0.0)" },
  { at: 30, name: "silver", a: "#ffffff", b: "#c9d1dc", c: "#7d8897", glow: "rgba(190,205,225,0.7)" },
  { at: 70, name: "gold", a: "#fff4b8", b: "#f5b301", c: "#a8650a", glow: "rgba(255,190,40,0.75)" },
]
function Badge({ tier, size = 46 }: { tier: number; size?: number }) {
  const t = TIERS[tier]
  const id = "bd" + tier
  return (
    <svg width={size} height={size * 1.1} viewBox="0 0 40 44" style={{ filter: `drop-shadow(0 3px 6px rgba(30,40,60,.35)) drop-shadow(0 0 8px ${t.glow})` }}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={t.a} /><stop offset=".55" stopColor={t.b} /><stop offset="1" stopColor={t.c} /></linearGradient>
        <linearGradient id={id + "s"} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#fff" stopOpacity="0" /><stop offset=".5" stopColor="#fff" stopOpacity=".85" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
        <clipPath id={id + "c"}><path d="M20 1 37 10v15c0 9-7.5 15.5-17 18C10.5 40.5 3 34 3 25V10Z" /></clipPath>
      </defs>
      <path d="M20 1 37 10v15c0 9-7.5 15.5-17 18C10.5 40.5 3 34 3 25V10Z" fill={`url(#${id})`} stroke={t.c} strokeWidth="1.2" />
      <path d="M20 6 32.5 12.6v12c0 6.6-5.4 11.3-12.5 13.3C12.9 35.9 7.5 31.2 7.5 24.6v-12Z" fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="1" />
      <path d="M20 13.5l2.4 4.9 5.4.8-3.9 3.8.9 5.4-4.8-2.6-4.8 2.6.9-5.4-3.9-3.8 5.4-.8Z" fill="#fff" fillOpacity={tier ? 0.95 : 0.7} stroke={t.c} strokeWidth=".8" />
      {tier > 0 && <g clipPath={`url(#${id}c)`}><rect className="badge-shine" x="-30" y="0" width="16" height="44" fill={`url(#${id}s)`} transform="skewX(-20)" /></g>}
    </svg>
  )
}
const ago = (t: number) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? "刚刚" : m < 60 ? `${m} 分钟前` : m < 1440 ? `${Math.round(m / 60)} 小时前` : `${Math.round(m / 1440)} 天前` }
const retry = (id: string) => { window.dispatchEvent(new Event("records-close")); (window as any).__autoplay = id; (window as any).__open(id) }

function MissCard({ k, m, count }: { k: string; m: Miss; count?: boolean }) {
  const [id, idx] = [k.slice(0, k.lastIndexOf(":")), Number(k.slice(k.lastIndexOf(":") + 1))]
  const n = DATA.nodes.find((x) => x.id === id); const l = n?.lines?.[idx]; if (!n || !l) return null
  const picks = Object.entries(m.picks).slice(-2)
  return (
    <div className="rounded-2xl bg-white p-3.5 text-[#1c1c1e]">
      <div className="mb-1.5 flex items-center gap-2 text-[11px] text-[#8e8e93]"><span className="rounded-full bg-white px-2 py-0.5 font-medium text-[#1c1c1e]">{n.label}</span>{count ? <span className="font-semibold text-[#ff3b30]">错 {m.n} 次</span> : <span>{ago(m.last)}</span>}{m.fixed && <span className="text-[#34c759]">已改对</span>}</div>
      <button onClick={() => voice(n.audio?.[idx], l[1])} className="block w-full text-left">
        <div className="text-[16px] font-semibold text-[#1c1c1e]"><Linked text={l[1]} link={n.link?.[idx]} /></div>
        <div className="text-[13px] text-[#8e8e93]">{l[2]}</div>
      </button>
      {!count && picks.map(([en, why]) => <div key={en} className="mt-2 rounded-xl bg-white px-3 py-2 text-[13px]"><div className="text-[#ff3b30] line-through decoration-[#ff3b30]/60">{en}</div><div className="text-[#3a3a3c]">{why}</div></div>)}
      <div className="mt-2 flex gap-2"><Pill onClick={() => voice(n.audio?.[idx], l[1])}><Volume2 size={14} />听</Pill><Pill onClick={() => retry(id)}>▶ 重练这段</Pill></div>
    </div>
  )
}

// Records = game achievement page (user 2026-12-01: 像游戏成就页, 先列最近记录, 点进去看详细)
const TNAME = ["青铜", "白银", "黄金"]
const pctColor = (p: number) => (p >= 100 ? "#34c759" : p >= 70 ? "#f5b301" : p >= 30 ? "#c9d1dc" : "#ff6b6b")
function Ring({ pct, size = 44 }: { pct: number; size?: number }) {
  const r = 18, c = 2 * Math.PI * r
  return (
    <svg width={size} height={size} viewBox="0 0 44 44" className="shrink-0">
      <circle cx="22" cy="22" r={r} fill="none" stroke="rgba(255,255,255,.12)" strokeWidth="4" />
      <circle cx="22" cy="22" r={r} fill="none" stroke={pctColor(pct)} strokeWidth="4" strokeLinecap="round" strokeDasharray={`${(c * pct) / 100} ${c}`} transform="rotate(-90 22 22)" />
      <text x="22" y="26" textAnchor="middle" fontSize="11" fontWeight="800" fill="#fff">{pct}</text>
    </svg>
  )
}
function SceneDetail({ id, h, back }: { id: string; h: ReturnType<typeof readHist>; back: () => void }) {
  const n = byId(id); const plays = h.plays.filter((p) => p.id === id)
  const miss = Object.entries(h.lines).filter(([k]) => k.slice(0, k.lastIndexOf(":")) === id).sort((a, b) => b[1].last - a[1].last)
  const best = bestPct(id), hub = DATA.nodes.find((x) => x.id === "root:" + n.hub)
  return (
    <motion.div key="d" initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }} transition={{ type: "spring", stiffness: 300, damping: 32 }} className="absolute inset-0 overflow-y-auto rounded-t-[30px] bg-[#12172a] pb-10">
      <div className="relative h-44">
        {n.img && <img src={n.img} alt="" className="absolute inset-0 h-full w-full object-cover" />}
        <div className="absolute inset-0 bg-gradient-to-t from-[#12172a] via-[#12172a]/40 to-transparent" />
        <button onClick={() => { tick(); back() }} className="absolute left-4 top-4 rounded-full bg-black/40 px-3 py-1.5 text-sm font-semibold text-white backdrop-blur">‹ 返回</button>
        <div className="absolute bottom-3 left-5 right-5 flex items-end gap-3">
          <div className="flex-1"><div className="text-xs font-semibold text-[#f5b301]">{hub?.label}</div><div className="text-[28px] font-black text-white">{n.label}</div><div className="text-[13px] text-white/70">{n.example}</div></div>
          <div className="text-right"><div className="text-[11px] text-white/50">最好</div><div className="text-[32px] font-black leading-none tabular-nums" style={{ color: pctColor(best) }}>{best}%</div></div>
        </div>
      </div>
      <div className="space-y-5 px-5 pt-4">
        <button onClick={() => retry(id)} className="w-full rounded-2xl bg-gradient-to-b from-[#ffd34d] to-[#f5a300] py-3.5 text-[16px] font-black text-[#3a2500] shadow-[0_6px_0_#b56f00] active:translate-y-[3px] active:shadow-[0_3px_0_#b56f00]">▶ 再闯一次</button>
        <div><div className="mb-2 text-[13px] font-semibold text-white/50">闯关记录 · {plays.length}</div>
          <div className="space-y-1.5">{plays.slice(0, 10).map((p, k) => <div key={k} className="flex items-center rounded-xl bg-white/[.06] px-3.5 py-2.5 text-white"><span className="text-sm text-white/70">{ago(p.t)}{p.src === "panel" ? " · 看板" : ""}</span><span className="ml-auto font-black tabular-nums" style={{ color: pctColor(p.pct) }}>{p.pct}%</span></div>)}
            {!plays.length && <div className="text-sm text-white/40">还没闯过</div>}</div></div>
        <div><div className="mb-2 text-[13px] font-semibold text-white/50">这段的错题 · {miss.length}</div>
          <div className="space-y-2">{miss.map(([k, m]) => <MissCard key={k} k={k} m={m} />)}{!miss.length && <div className="text-sm text-white/40">没有错题 👍</div>}</div></div>
      </div>
    </motion.div>
  )
}
function Records({ onClose, pct, tier }: { onClose: () => void; pct: number; tier: number }) {
  const [h, setH] = useState(readHist)
  const [det, setDet] = useState<string | null>(null)
  useEffect(() => { syncHist(); const r = () => setH(readHist()); window.addEventListener("hist-updated", r); return () => window.removeEventListener("hist-updated", r) }, [])
  const scenes = DATA.nodes.filter((n) => n.type === "dialog")
  const played = scenes.filter((n) => bestPct(n.id) > 0).length, perfect = scenes.filter((n) => bestPct(n.id) >= 100).length
  const wrong = Object.values(h.lines).filter((m) => !m.fixed).length
  const nextAt = tier < 2 ? TIERS[tier + 1].at : 100
  return (
    createPortal(<motion.div className="pointer-events-auto fixed inset-0 z-[2000]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <div className="absolute inset-0 bg-black/25" onClick={onClose} />
      <motion.div initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", stiffness: 260, damping: 30 }}
        drag="y" dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.6 }} onDragEnd={(_, i) => { if (i.offset.y > 110 || i.velocity.y > 600) onClose() }}
        className="absolute inset-x-0 bottom-0 h-[64vh] overflow-hidden rounded-t-[30px] bg-gradient-to-b from-[#232c48] to-[#0f1424] text-white shadow-[0_-12px_40px_rgba(0,0,0,.35)] ring-1 ring-white/10">
      <div className="h-full overflow-y-auto px-5 pb-[max(24px,env(safe-area-inset-bottom))] pt-3">
        <div className="mx-auto mb-2 h-1.5 w-10 rounded-full bg-white/25" />
        <div className="flex items-center"><div className="text-[13px] font-semibold tracking-widest text-white/50">成就</div><button onClick={() => { tick(); onClose() }} className="ml-auto h-8 w-8 rounded-full bg-white/10 text-base">✕</button></div>
        <div className="mt-2 flex items-center gap-4 rounded-3xl bg-white/[.06] p-4 ring-1 ring-white/10">
          <Badge tier={tier} size={76} />
          <div className="flex-1">
            <div className="text-[13px] font-bold" style={{ color: TIERS[tier].b }}>{TNAME[tier]}徽章</div>
            <div className="text-[40px] font-black leading-none tabular-nums">{pct}<span className="text-[18px] text-white/60">%</span></div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-black/40"><div className="h-full rounded-full bg-gradient-to-r from-[#f5b301] to-[#ffe680]" style={{ width: `${Math.max(4, Math.min(100, (pct / nextAt) * 100))}%` }} /></div>
            <div className="mt-1 text-[11px] text-white/50">{tier < 2 ? `到 ${nextAt}% 解锁${TNAME[tier + 1]}` : "全部情景都满分才是 100%"}</div>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
          {[[`${played}/${scenes.length}`, "闯过"], [String(perfect), "满分"], [String(wrong), "待改错题"]].map(([v, t]) => <div key={t} className="rounded-2xl bg-white/[.06] py-3"><div className="text-[22px] font-black tabular-nums">{v}</div><div className="text-[11px] text-white/50">{t}</div></div>)}
        </div>
        <div className="mb-2 mt-6 text-[13px] font-semibold text-white/50">最近记录</div>
        <div className="space-y-2">
          {h.plays.slice(0, 15).map((p, k) => { const n = DATA.nodes.find((x) => x.id === p.id); if (!n) return null; return (
            <motion.button key={k} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(k, 8) * 0.035 }} onClick={() => { tick(); setDet(p.id) }}
              className="flex w-full items-center gap-3 rounded-2xl bg-white/[.06] p-2.5 text-left ring-1 ring-white/5 active:scale-[0.98]">
              <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-white/10">{n.img && <img src={n.img} alt="" className="h-full w-full object-cover" />}</div>
              <div className="min-w-0 flex-1"><div className="truncate text-[16px] font-bold">{n.label}</div><div className="text-[12px] text-white/50">{ago(p.t)}{p.src === "panel" ? " · 看板" : ""}</div></div>
              <Ring pct={p.pct} /><span className="pr-1 text-white/30">›</span>
            </motion.button>) })}
          {!h.plays.length && <div className="rounded-2xl bg-white/[.06] p-5 text-center text-sm text-white/50">还没闯过关，点一个情景开始</div>}
        </div>
      </div>
      <AnimatePresence>{det && <SceneDetail id={det} h={h} back={() => setDet(null)} />}</AnimatePresence>
      </motion.div>
    </motion.div>, document.body)
  )
}

function Score() {
  const ids = useMemo(() => DATA.nodes.filter((n) => n.type === "dialog").map((n) => n.id), [])
  const [sum, setSum] = useState(0)
  const [pop, setPop] = useState(false)
  const [open, setOpen] = useState(false)
  useEffect(() => { const c = () => setOpen(false); window.addEventListener("records-close", c); return () => window.removeEventListener("records-close", c) }, [])
  useEffect(() => {
    const read = () => setSum(ids.reduce((a, id) => a + bestPct(id), 0))
    read(); window.addEventListener("play-updated", read); window.addEventListener("focus", read)
    return () => { window.removeEventListener("play-updated", read); window.removeEventListener("focus", read) }
  }, [ids])
  const pct = Math.floor((sum / Math.max(1, ids.length)) * 10) / 10
  const tier = pct >= 70 ? 2 : pct >= 30 ? 1 : 0
  const nextAt = tier < 2 ? TIERS[tier + 1].at : 100
  const from = TIERS[tier].at
  const toNext = Math.max(0, Math.min(1, (pct - from) / (nextAt - from)))
  useEffect(() => { // unlock flash when a new badge is reached
    const seen = Number(localStorage.getItem("badge-v1") || 0)
    if (tier > seen) { setPop(true); try { win() } catch {} ; setTimeout(() => setPop(false), 1600) }
    localStorage.setItem("badge-v1", String(Math.max(seen, tier)))
  }, [tier])
  const fill = ["linear-gradient(90deg,#aab2bd,#d6dbe1)", "linear-gradient(90deg,#c9d1dc,#ffffff)", "linear-gradient(90deg,#f5b301,#ffe680)"][tier]
  return (
    <><motion.button onClick={() => { tick(); setOpen(true) }} whileTap={{ scale: 0.94 }} animate={pop ? { scale: [1, 1.25, 0.95, 1.05, 1] } : { scale: 1 }} transition={{ duration: 0.9 }}
      className="pointer-events-auto relative flex w-fit items-center gap-2 rounded-full bg-gradient-to-b from-[#2b3346] to-[#1b2131] py-1 pl-1 pr-4 shadow-[0_6px_18px_rgba(20,30,50,0.35),inset_0_1px_0_rgba(255,255,255,0.18)] ring-1 ring-white/10">
      <div className="-my-2"><Badge tier={tier} /></div>
      <div className="min-w-[74px]">
        <motion.div key={pct} initial={{ y: -6, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="text-[22px] font-black leading-none tracking-tight text-white tabular-nums [text-shadow:0_2px_0_rgba(0,0,0,.35)]">{pct}<span className="text-[13px] font-bold text-white/70">%</span></motion.div>
        <div className="mt-1.5 h-[6px] w-[74px] overflow-hidden rounded-full bg-black/40 shadow-[inset_0_1px_2px_rgba(0,0,0,.5)]">
          <motion.div className="h-full rounded-full" style={{ background: fill }} initial={false} animate={{ width: `${Math.max(6, toNext * 100)}%` }} transition={{ type: "spring", stiffness: 80, damping: 18 }} />
        </div>
      </div>
      {pop && <motion.div initial={{ scale: 0.4, opacity: 0.9 }} animate={{ scale: 2.4, opacity: 0 }} transition={{ duration: 1.2 }} className="pointer-events-none absolute left-1 top-0 h-12 w-12 rounded-full" style={{ boxShadow: `0 0 0 4px ${TIERS[tier].b}` }} />}
    </motion.button>
    <AnimatePresence>{open && <Records onClose={() => setOpen(false)} pct={pct} tier={tier} />}</AnimatePresence></>
  )
}

function Pill({ onClick, href, children }: any) {
  const cls = "inline-flex items-center gap-1.5 rounded-full bg-[#f2f2f7] px-3.5 py-2 text-sm font-medium text-[#1c1c1e] active:scale-95 transition"
  return href ? <a className={cls} href={href} target="_blank" rel="noreferrer">{children}</a> : <button className={cls} onClick={onClick}>{children}</button>
}

function Section({ title, children }: any) {
  return <section className="mt-6"><div className="mb-2 text-xs font-medium tracking-wider text-[#8e8e93]">{title}</div>{children}</section>
}

const why = (a: string, b: string) => DATA.links.find((l) => (sid(l.source) === a && sid(l.target) === b) || (sid(l.source) === b && sid(l.target) === a))?.why

function DialogPage({ n, go, active = true }: { n: N; go: (id: string) => void; active?: boolean }) {
  const hub = byId("root:" + n.hub)
  const rel = neighbors(n.id).filter((x) => !x.startsWith("root:")).map(byId)
  const q = encodeURIComponent(n.example || n.label)
  const [play, setPlay] = useState(() => (window as any).__autoplay === n.id)
  useEffect(() => { if ((window as any).__autoplay === n.id) (window as any).__autoplay = null }, [])
  // already-mounted neighbour page: start its game when the previous level hands over
  useEffect(() => { const f = (e: any) => { if (e.detail?.id !== n.id) return; (window as any).__autoplay = null; (window as any).__autovoice = null; if (e.detail.voice) setAuto(true); setPlay(true) }; window.addEventListener("level-start", f); return () => window.removeEventListener("level-start", f) }, [n.id])
  const best = bestPct(n.id)
  const hasClips = !!(CLIPS as any)["dlg:" + n.id]?.length
  const [late, setLate] = useState(false)
  useEffect(() => { const t = setTimeout(() => setLate(true), 1500); return () => clearTimeout(t) }, [n.id])
  // 2026-12-01 user: on the page, reading any line of this dialogue starts the game in voice mode
  const [auto, setAuto] = useState(() => { const v = (window as any).__autovoice === n.id; if (v) (window as any).__autovoice = null; return v }), [pl, setPl] = useState<"" | "on" | "off">(""), [ph, setPh] = useState("")
  const pr = useRef<any>(null), pw = useRef(false), phT = useRef(0)
  const pstop = () => { pw.current = false; try { pr.current?.abort() } catch {} ; setPl("off") }
  const pstart = () => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition; if (!SR || pw.current) return
    const targets = [...(n.lines || []).map((l) => l[1]), n.example || ""].filter(Boolean)
    const nm = (t: string) => t.toLowerCase().replace(/[^a-z' ]/g, " ").split(/\s+/).filter(Boolean)
    const ov = (h: string, t: string) => { const H = new Set(nm(h)), T = nm(t); return T.filter((w) => H.has(w)).length / Math.max(1, T.length) }
    const go1 = () => {
      const r = new SR(); pr.current = r; r.lang = "en-US"; r.continuous = true; r.interimResults = true; r.maxAlternatives = 3
      r.onresult = (e: any) => { for (let k = e.resultIndex; k < e.results.length; k++) { const alts = Array.from(e.results[k] as ArrayLike<any>).map((a: any) => a.transcript as string); const nw = Date.now(); if (nw - phT.current > 180) { phT.current = nw; setPh(alts[0]) }
        if (targets.some((t) => alts.some((a) => ov(a, t) >= 0.6))) { pstop(); ding(); unlockVoice(n.audio?.[0]); setAuto(true); setPlay(true); return } } }
      r.onerror = (e: any) => { if (e.error === "not-allowed" || e.error === "service-not-allowed") { pw.current = false; setPl("off") } }
      r.onend = () => { micOff(); if (pw.current) setTimeout(() => pw.current && go1(), 250) }
      micOn(); r.start()
    }
    try { pw.current = true; setPl("on"); go1() } catch { pw.current = false; setPl("off") }
  }
  useEffect(() => { if (!active || play) { pstop(); return } ; const t = setTimeout(() => { if (localStorage.getItem("mic-on") === "1") pstart(); else setPl("off") }, 600); return () => { clearTimeout(t); pstop() } }, [active, play, n.id])
  const all = () => { unlockVoice(); const ls = n.lines || []; playAll(ls.map((_, i) => n.audio?.[i] || ""), ls.map((l) => l[1])) }
  return (
    <div className="mx-auto max-w-xl pb-16">
      {n.img && <img src={n.img} alt="" className="aspect-[4/3] w-full object-cover" />}
      <div className="px-5 pt-4">
        <button onClick={() => go(hub.id)} className="rounded-full bg-[#e8f8ec] px-3 py-1 text-xs font-medium text-[#248a3d]">{hub.label} · {hub.detail.split("：")[1]}</button>
        <h1 className="mt-2 text-3xl font-bold text-[#1c1c1e]">{n.label}</h1>
        <button onClick={() => voice(n.keyAudio, n.example!)} className="mt-3 w-full rounded-2xl bg-[#fff6e6] p-4 text-left active:scale-[0.99]">
          <div className="flex items-center gap-2 text-lg font-semibold text-[#1c1c1e]"><Volume2 size={18} className="shrink-0 text-[#b5781f]" />{n.example}</div>
          <div className="mt-1 text-sm text-[#8e8e93]">重点句 · {n.zh}</div>
        </button>
        {!play && active && pl && <button onClick={() => { unlock(); tick(); pl === "on" ? pstop() : pstart() }} className={"mt-3 flex w-full items-center gap-2 rounded-2xl px-4 py-2.5 text-left text-[13px] " + (pl === "on" ? "bg-[#fff6e6] text-[#9a6418]" : "bg-[#f2f2f7] text-[#8e8e93]")}>
          <span className={"h-2.5 w-2.5 shrink-0 rounded-full " + (pl === "on" ? "animate-pulse bg-[#ff9f0a]" : "bg-[#c7c7cc]")} />
          <span className="truncate">{pl === "on" ? (ph ? "听到：" + ph : "在听…读出下面任意一句就开始语音闯关") : "点这里打开麦克风，读一句就开始语音闯关"}</span>
        </button>}
        {!play && <button onClick={() => { unlock(); tick(); unlockVoice(n.audio?.[0]); setPlay(true) }} className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#34c759] py-3.5 text-[17px] font-semibold text-white shadow-[0_8px_20px_rgba(52,199,89,0.35)] active:scale-[0.98]">▶ 开始闯关{best ? <span className="text-sm font-normal">　最好 {best}%{timesPlayed(n.id) ? ` · 玩过 ${timesPlayed(n.id)} 次` : ""}</span> : null}</button>}
        {play && <Section title="角色扮演 · 你来回答"><RolePlay key={n.id} id={n.id} audio={n.audio || []} lines={n.lines || []} wrong={n.wrong || {}} link={n.link || {}} nextLabel={byId(nextLevel(n.id))?.label} onNext={() => { const nx = nextLevel(n.id); (window as any).__autoplay = nx; if (auto) (window as any).__autovoice = nx; go(nx); setTimeout(() => window.dispatchEvent(new CustomEvent("level-start", { detail: { id: nx, voice: auto } })), 60) }} auto={auto} onExit={() => { setPlay(false); setAuto(false) }} /></Section>}
        {!play && <Section title="对话（点一句听一句）">
          <div className="space-y-2">
            {(n.lines || []).map(([who, en, zh], i) => { const me = who === "You"; return (
              <button key={i} onClick={() => voice(n.audio?.[i], en)} className={"flex w-full flex-col text-left " + (me ? "items-end" : "items-start")}>
                <span className="mb-0.5 px-2 text-[11px] text-[#8e8e93]">{me ? "你" : who}</span>
                <span className={"max-w-[85%] rounded-2xl px-4 py-2.5 active:scale-[0.98] " + (me ? "bg-[#007aff] text-white" : "bg-[#f2f2f7] text-[#1c1c1e]")}>
                  <span className={"block text-[16px] " + (en === n.example ? "font-semibold" : "")}><Linked text={en} link={n.link?.[i]} light={me} /></span>
                  <span className={"block text-[13px] " + (me ? "text-white/75" : "text-[#8e8e93]")}>{zh}</span>
                </span>
              </button>) })}
          </div>
          <div className="mt-3 flex flex-wrap gap-2"><Pill onClick={all}><Volume2 size={16} />整段听</Pill><Pill href={`https://youglish.com/pronounce/${q}/english/us`}><Youtube size={16} />真人怎么说</Pill><Pill href={`https://www.playphrase.me/#/search?q=${q}`}><Film size={16} />影视台词</Pill></div>
        </Section>}
        {rel.length > 0 && <Section title="相关情景">
          <div className="space-y-2">
            {rel.map((r) => <button key={r.id} onClick={() => go(r.id)} className="flex w-full items-center gap-3 rounded-2xl bg-[#f2f2f7] p-2 text-left active:scale-[0.99]">
              {r.img && <img src={r.img} alt="" className="h-14 w-14 rounded-xl object-cover" />}
              <div className="min-w-0"><div className="font-semibold text-[#1c1c1e]">{r.label}</div><div className="truncate text-sm text-[#8e8e93]">{why(n.id, r.id)}</div></div>
              <span className="ml-auto pr-2 text-[#c7c7cc]">›</span>
            </button>)}
          </div>
        </Section>}
        {hasClips && <Section title="真人怎么说">{late && active ? <ClipPlayer word={n.example || n.label} clipKey={"dlg:" + n.id} /> : <div className="aspect-video rounded-2xl bg-[#e9e9ee]" />}</Section>}
      </div>
    </div>
  )
}

function WordPage({ n, go, active = true }: { n: N; go: (id: string) => void; active?: boolean }) {
  const [ready, setReady] = useState(false)
  useEffect(() => { if (!active) { setReady(false); return } const t = setTimeout(() => setReady(true), 250); return () => clearTimeout(t) }, [active])

  const q = encodeURIComponent(n.label)
  const parts = n.detail.split("｜")
  const roots = neighbors(n.id).map(byId)
  const isX = n.type === "recommended" && n.id !== "hub:x"
  const [game, setGame] = useState(() => isX && (window as any).__xauto === n.id)
  useEffect(() => { if ((window as any).__xauto === n.id) (window as any).__xauto = null }, [])
  if (game && active) {
    const pool = XS.map(byId).filter((x) => x.id !== "hub:x")
    const nx = XS.filter((id) => id !== "hub:x"), nid = nx[(nx.indexOf(n.id) + 1) % nx.length]
    return <XQuiz n={n} pool={pool} onExit={() => setGame(false)} onNext={() => { (window as any).__xauto = nid; setGame(false); go(nid) }} />
  }
  const best = isX ? xBest(n.id) : 0
  return (
    <div className="mx-auto max-w-xl px-4 pb-16 pt-14">
      {isX && <button onClick={() => { unlock(); unlockVoice(); tick(); setGame(true) }} className="mb-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#ff6b81] py-3 text-[17px] font-semibold text-white shadow-md active:scale-[.98]">▶ 玩一下{best ? <span className="text-sm font-normal opacity-80">最好 {best}%</span> : null}</button>}
      <div className="mb-3 flex items-end gap-3 px-1">
        <h1 className="text-4xl font-bold text-[#1c1c1e]">{(DATA as any).xlink?.[n.label] ? <Linked text={n.label} link={(DATA as any).xlink[n.label]} /> : n.label}</h1>
        <button onClick={() => say(n.label)} className="mb-1 rounded-full bg-[#f2f2f7] p-2 text-[#1c1c1e] active:scale-95"><Volume2 size={18} /></button>
        <span className="mb-2 ml-auto text-xs text-[#8e8e93]">{TYPE[n.type]}</span>
      </div>
      {ready ? <ClipPlayer word={n.label} /> : <div className="mx-4 aspect-video rounded-[22px] bg-[#e9e9ee]" />}
      <div className="px-1">
        <Section title="发音">
          <div className="flex flex-wrap gap-2">
            <Pill onClick={() => say(n.label)}><Volume2 size={16} />单词</Pill>
            {n.example && <Pill onClick={() => say(n.example!)}><Volume2 size={16} />例句</Pill>}
            <Pill href={`https://youglish.com/pronounce/${q}/english/us`}><Youtube size={16} />更多真人发音</Pill>
          </div>
        </Section>
        {n.post && <Section title="原帖">
          <a href={n.post} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-2xl bg-[#f2f2f7] active:opacity-80">
            {n.postImg && <img src={n.postImg} alt="" loading="lazy" referrerPolicy="no-referrer" className="max-h-[360px] w-full object-cover" />}
            <div className="flex items-center gap-2 px-4 py-3 text-[15px] text-[#1c1c1e]"><span className="font-bold">𝕏</span><span className="truncate">{n.detail.split("｜出自 ")[1] || "看原帖"}</span><span className="ml-auto text-sm text-[#007aff]">看原帖 ›</span></div>
          </a>
        </Section>}
        {n.example && <Section title="例句">
          <button onClick={() => say(n.example!)} className="w-full rounded-2xl bg-[#f2f2f7] p-4 text-left active:bg-[#f2f2f7]">
            <div className="text-lg italic text-[#1c1c1e]"><Linked text={n.example!} link={(DATA as any).xlink?.[n.example!]} /></div><div className="mt-1 text-sm text-[#8e8e93]">{n.zh}</div>
          </button>
        </Section>}
        <Section title="词源">
          <div className="space-y-2 text-[15px] leading-relaxed">
            {parts.map((p, i) => <div key={i} className={i === 0 ? "text-lg text-[#1c1c1e]" : "text-[#3a3a3c]"}>{p}</div>)}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {roots.map((r) => <button key={r.id} onClick={() => go(r.id)} className="rounded-full border border-[#e8a33d]/70 bg-[#fff6e6] px-3 py-1 text-sm text-[#9a6418]">{r.label} · {r.detail.split("：")[1]}</button>)}
          </div>
        </Section>
        {((n.img && n.img !== n.postImg) || n.scene) && <Section title="场景">
          {n.img && n.img !== n.postImg && <img src={n.img} alt="" className="w-full rounded-2xl" />}
          {n.scene && <div className="mt-2 text-[15px] text-[#3a3a3c]">🎬 {n.scene}</div>}
        </Section>}
        <Section title="更多">
          <div className="flex flex-wrap gap-2">
            <Pill href={`https://www.playphrase.me/#/search?q=${q}`}><Film size={16} />影视台词</Pill>
            <Pill href={`https://www.etymonline.com/word/${q}`}><BookOpen size={16} />etymonline</Pill>
          </div>
        </Section>
      </div>
    </div>
  )
}

function RootPage({ n, go }: { n: N; go: (id: string) => void }) {
  const fam = neighbors(n.id).map(byId)
  return (
    <div className="mx-auto max-w-xl pb-10 pt-14">
      <div className="px-5">
        <div className="mb-1 text-xs text-[#8e8e93]">{n.detail.startsWith("情景") ? `情景 · ${fam.length} 段对话` : `词根 · ${fam.length} 个家族成员`}</div>
        <h1 className="text-4xl font-bold text-[#b5781f]">{n.label}</h1>
        <div className="mt-2 text-lg text-[#3a3a3c]">{n.detail}</div>
        <div className="mt-6 text-sm text-[#8e8e93]">左右拖动转盘，点一张进入那个词</div>
      </div>
      <RootCarousel cards={fam.map((f) => ({ id: f.id, label: f.label, img: f.img, zh: short(f) }))} onPick={go} />
    </div>
  )
}

// Hark-style photo-card stack: the page is the top card; drag it and it tilts like a real card,
// throw it and it flies off while the next card rises from the pile behind.
function StackCard({ drag, onSwipe, children }: { drag: boolean; onSwipe: (d: number) => void; children: React.ReactNode }) {
  // Free 1:1 drag (no constraint pulling against the finger). Release past a quarter of the screen
  // or with a flick: the card keeps its own speed and flies off; otherwise it springs straight back.
  const x = useMotionValue(0)
  const rotate = useTransform(x, [-400, 0, 400], [-6, 0, 6])
  const armed = useRef(0)
  return (
    <motion.div drag={drag ? "x" : false} dragDirectionLock dragElastic={1} dragMomentum={false}
      style={{ x, rotate, transformOrigin: "50% 100%", touchAction: "pan-y", willChange: "transform" }}
      className="relative mx-3 mb-10 mt-[max(14px,env(safe-area-inset-top))] overflow-hidden rounded-[30px] bg-white shadow-[0_24px_60px_rgba(40,55,85,0.35),0_2px_6px_rgba(40,55,85,0.12)]"
      onDragStart={() => { unlock(); armed.current = 0; document.body.classList.add("swiping") }}
      onDrag={(_, i) => { const a = Math.abs(i.offset.x) > window.innerWidth * 0.25 ? Math.sign(i.offset.x) : 0; if (a !== armed.current) { armed.current = a; tick() } }}
      onDragEnd={(_, i) => {
        document.body.classList.remove("swiping")
        const W = window.innerWidth, v = i.velocity.x, o = i.offset.x
        const d = o < -W * 0.25 || v < -450 ? 1 : o > W * 0.25 || v > 450 ? -1 : 0
        if (!d) { animate(x, 0, { type: "spring", stiffness: 500, damping: 32, velocity: v }); return }
        animate(x, -d * W * 1.3, { type: "tween", ease: [0.2, 0.8, 0.3, 1], duration: 0.28 })
        onSwipe(d)
      }}>
      {children}
    </motion.div>
  )
}

// the pile behind the top card: the next two words, fanned like Hark's image stacks
function Pile({ ids }: { ids: string[] }) {
  return <div className="pointer-events-none fixed inset-x-0 top-0 h-[78vh]">
    {ids.map((id, k) => { const m = byId(id); return (
      <motion.div key={id} layout initial={false} animate={{ rotate: k ? 5 : -4, y: k ? 26 : 14, scale: k ? 0.9 : 0.95 }} transition={{ type: "spring", stiffness: 260, damping: 26 }}
        className="absolute inset-x-3 top-[max(14px,env(safe-area-inset-top))] bottom-0 overflow-hidden rounded-[30px] bg-white shadow-[0_18px_44px_rgba(40,55,85,0.28)]" style={{ zIndex: 2 - k }}>
        {m.img && <img src={m.img} alt="" className="h-full w-full object-cover opacity-90" />}
      </motion.div>) })}
  </div>
}

// Native iOS paging: three real pages side by side in a CSS scroll-snap strip (previous, current, next).
// The browser does the finger tracking and the flick physics; once a swipe settles on a neighbour,
// that word becomes current and the strip is re-centred before the next paint, so it never flickers.
// pull the card down from the top to go back home (✕ stays too)
function pullClose(collapse: () => void) {
  // pull down at the top, or push up past the bottom → card flies off and goes home (user 2026-12-01: 往上拨也可以回到主页)
  let y0 = -1, dy = 0, dir = 0, card: HTMLElement | null = null
  const atTop = (el: HTMLElement) => el.scrollTop <= 0, atBot = (el: HTMLElement) => el.scrollTop + el.clientHeight >= el.scrollHeight - 2
  return {
    onTouchStart: (e: React.TouchEvent<HTMLDivElement>) => { const el = e.currentTarget; y0 = e.touches[0].clientY; dy = 0; dir = 0; card = el.firstElementChild as HTMLElement },
    onTouchMove: (e: React.TouchEvent<HTMLDivElement>) => {
      if (y0 < 0 || !card) return; const el = e.currentTarget, d = e.touches[0].clientY - y0
      if (!dir) { if (d > 6 && atTop(el)) dir = 1; else if (d < -6 && atBot(el)) dir = -1; else if (Math.abs(d) > 6) { y0 = -1; return } else return }
      dy = dir > 0 ? Math.max(0, d) : Math.min(0, d)
      card.style.transition = "none"; card.style.transform = `translateY(${dy * 0.55}px) scale(${1 - Math.min(Math.abs(dy), 300) / 3000})`
    },
    onTouchEnd: () => { if (!card) return; const c = card; c.style.transition = "transform .3s cubic-bezier(.2,.9,.3,1)"; if (Math.abs(dy) > 120) { c.style.transform = `translateY(${dy > 0 ? window.innerHeight : -window.innerHeight}px)`; tick(); setTimeout(collapse, 180) } else c.style.transform = ""; y0 = -1; dy = 0; dir = 0 },
  }
}
function Pager({ id, setSel, go }: { id: string; setSel: (s: string) => void; go: (id: string) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const { collapse } = useExpandableScreen(); const pull = useMemo(() => pullClose(collapse), [collapse])
  setBlock(id); const i = Math.max(0, ORDER.indexOf(id)), L = ORDER.length
  const ids = [ORDER[(i - 1 + L) % L], id, ORDER[(i + 1) % L]]
  useLayoutEffect(() => { const b = box.current; if (b) b.scrollLeft = b.clientWidth }, [id])
  useEffect(() => {
    const b = box.current!; let t = 0, last = 1
    const settle = () => {
      const k = Math.round(b.scrollLeft / b.clientWidth)
      if (k !== 1) { tick(); setSel(ids[k]) }
    }
    const on = () => {
      const k = Math.round(b.scrollLeft / b.clientWidth); if (k !== last) { last = k }
      clearTimeout(t); t = window.setTimeout(settle, 90)
    }
    b.addEventListener("scroll", on, { passive: true })
    return () => { b.removeEventListener("scroll", on); clearTimeout(t) }
  }, [id])
  return (
    <div ref={box} className="pager absolute inset-0 flex overflow-x-auto overflow-y-hidden">
      {ids.map((w, k) => (
        <div key={w} {...pull} className="h-full w-full shrink-0 overflow-y-auto overscroll-contain px-3 pt-[max(14px,env(safe-area-inset-top))]" style={{ scrollSnapAlign: "center", scrollSnapStop: "always" }}>
          <div className="mb-10 overflow-hidden rounded-[30px] bg-white shadow-[0_18px_44px_rgba(40,55,85,0.28)]">
            {byId(w).type === "dialog" ? <DialogPage n={byId(w)} go={go} active={k === 1} /> : <WordPage n={byId(w)} go={go} active={k === 1} />}
            <div className="pb-6 text-center text-xs text-[#8e8e93]">‹ 左右滑切换 · {ORDER.indexOf(w) + 1}/{L} ›</div>
          </div>
        </div>
      ))}
    </div>
  )
}

function Screen({ sel, setSel }: { sel: string | null; setSel: (s: string) => void }) {
  const { expand, isExpanded } = useExpandableScreen()
  useEffect(() => { (window as any).__paused = isExpanded; window.dispatchEvent(new Event(isExpanded ? "page-open" : "page-close")) }, [isExpanded])
  useEffect(() => { (window as any).__open = (id: string) => { setSel(id); expand() } }, [expand])
  useEffect(() => { const id = new URLSearchParams(location.search).get("play"); if (id) history.replaceState(null, "", location.pathname); if (id && DATA.nodes.some((x) => x.id === id)) setTimeout(() => (window as any).__shimmer?.(id, true), 900) }, [])  // user 2026-12-01: always open on home

  const n = sel ? byId(sel) : null
  const [today, setToday] = useState<string | null>(() => todayPick())
  useEffect(() => { const r = () => setToday(todayPick()); ["play-updated", "hist-updated"].forEach((e) => window.addEventListener(e, r)); return () => ["play-updated", "hist-updated"].forEach((e) => window.removeEventListener(e, r)) }, [])
  const dir = useRef(1), thrown = useRef(false)
  const jump = (id: string) => { dir.current = 1; thrown.current = false; setSel(id) }
  const step = (d: number) => { if (!sel) return; const i = ORDER.indexOf(sel); dir.current = d; thrown.current = true; setSel(ORDER[(i + d + ORDER.length) % ORDER.length]) }
  return <>
    <div className="fixed bottom-0 right-0 z-10 flex justify-end pr-4 pb-[max(16px,env(safe-area-inset-bottom))]">
      <ExpandableScreenTrigger>
        <div className="rounded-full bg-white/80 px-4 py-2 text-xs font-medium text-[#1c1c1e] shadow-[0_6px_18px_rgba(40,55,85,0.2)] backdrop-blur">
          {today ? <span onClickCapture={() => setSel(today)}>今天学 <b>{byId(today).label}</b> ›</span> : n ? <>再看 <b>{n.label}</b></> : "点任意一个点"}
        </div>
      </ExpandableScreenTrigger>
    </div>
    <ExpandableScreenContent className="wall" closeButtonClassName="bg-white/80 text-[#1c1c1e] shadow-md backdrop-blur">
      {n && isExpanded && n.type !== "root" && <Pager id={n.id} setSel={setSel} go={jump} />}
      {n && isExpanded && n.type === "root" && <div className="relative z-10"><StackCard drag={false} onSwipe={step}><RootPage n={n} go={jump} /></StackCard></div>}
    </ExpandableScreenContent>
  </>
}

export default function App() {
  const [sel, setSel] = useState<string | null>(null)
  useEffect(() => { syncHist() }, [])
    const all = useMemo(() => DATA.nodes.map((n) => ({ id: n.id, label: n.label, type: n.type, img: n.img, hub: (n as any).hub, sub: n.type === "root" ? (n.detail.split("：")[1] || "").split("（")[0] : undefined })), [])
    // a hub shows at most SLOTS scene bubbles; the rest wait as next levels that replace finished ones
    const SLOTS = 4
    const bubbles = useMemo(() => { const seen: Record<string, number> = {}; return all.filter((b) => b.type !== "dialog" || (seen[b.hub] = (seen[b.hub] || 0) + 1) <= SLOTS) }, [all])
    const pool = useMemo(() => DLG.map((id) => all.find((b) => b.id === id)!).filter(Boolean), [all])
    const vis = useMemo(() => new Set(bubbles.map((b) => b.id)), [bubbles])
  return (
    <ExpandableScreen layoutId="word-card" triggerRadius="999px" contentRadius="28px" animationDuration={0.4}>
      <div className="wall pointer-events-none fixed inset-0" />
      <WatchGrid nodes={bubbles} pool={pool} neighbors={(id) => neighbors(id).filter((x) => vis.has(x))} links={DATA.links.map((l) => [sid(l.source), sid(l.target)] as [string, string]).filter(([a, b]) => vis.has(a) && vis.has(b))} onPick={(id) => (window as any).__open(id)} />
      <header className="pointer-events-none fixed inset-x-0 top-0 z-10 px-4 pt-[max(14px,env(safe-area-inset-top))]">
        <Score />
      </header>
      <MapListener nodes={DATA.nodes as any} />
      <Screen sel={sel} setSel={setSel} />
    </ExpandableScreen>
  )
}
