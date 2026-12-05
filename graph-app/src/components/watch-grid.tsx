import { note } from "@/feel"
import { unlock, plop, tick, ding } from "@/feel"
import { load, level } from "@/practice"
import { progress, todayPick } from "@/today"
import { useEffect, useMemo, useRef, useState } from "react"
const ICO: Record<string, HTMLImageElement> = {}
// toys load for ANY hub key (img/ico/<hub>.png small + img/ico/big/<hub>.webp big), so a new hub just needs its two files
const BIG: Record<string, HTMLImageElement> = {}
const toy = (k: string) => { if (!ICO[k]) { const im = new Image(); im.src = `img/ico/${k}.png`; ICO[k] = im; const b = new Image(); b.src = `img/ico/big/${k}.webp?v=2`; BIG[k] = b } }
if (typeof window !== "undefined") for (const k of ["airport", "restaurant", "cafe", "hotel", "taxi", "shop", "street", "health", "family"]) toy(k)

export type Bubble = { id: string; label: string; type: "root" | "learned" | "cognate" | "recommended" | "dialog"; sub?: string; img?: string }
const S = 92 // hex spacing (px) at full size
const SIZE = 82

// place nodes on a hex grid so that linked words land next to each other
function layout(nodes: Bubble[], nb: (id: string) => string[]) {
  const cells: [number, number][] = []
  for (let q = -8; q <= 8; q++) for (let r = -8; r <= 8; r++) if (Math.abs(q + r) <= 8) cells.push([q, r])
  const xy = ([q, r]: [number, number]) => [S * (q + r / 2), S * 0.866 * r]
  const deg = (id: string) => nb(id).length
  const start = [...nodes].sort((a, b) => deg(b.id) - deg(a.id))[0]
  const order: string[] = [], seen = new Set<string>()
  const queue = [start.id]
  const visit = () => { while (queue.length) { const id = queue.shift()!; if (seen.has(id)) continue; seen.add(id); order.push(id); nb(id).sort((a, b) => deg(b) - deg(a)).forEach((x) => queue.push(x)) } }
  visit(); nodes.forEach((n) => { if (!seen.has(n.id)) { queue.push(n.id); visit() } })
  const pos: Record<string, number[]> = {}, used = new Set<string>()
  for (const id of order) {
    const placedNb = nb(id).filter((x) => pos[x])
    let best: [number, number] = [0, 0], bestScore = Infinity
    for (const c of cells) {
      const k = c.join(); if (used.has(k)) continue
      const [x, y] = xy(c)
      let sc = Math.hypot(x, y) * (placedNb.length ? 0.15 : 1)
      for (const p of placedNb) sc += Math.hypot(x - pos[p][0], y - pos[p][1])
      if (sc < bestScore) { bestScore = sc; best = c }
    }
    used.add(best.join()); pos[id] = xy(best)
  }
  return pos
}

// two separate neural blocks: the etymology map, and the X recommendations off to the right
function layoutBlocks(nodes: Bubble[], nb: (id: string) => string[]) {
  const isX = (n: Bubble) => n.type === "recommended" || (n.type === "root" && nb(n.id).length > 0 && nb(n.id).every((x) => nodes.find((m) => m.id === x)?.type === "recommended"))
  const xs = nodes.filter(isX), main = nodes.filter((n) => !isX(n))
  const inG = (g: Bubble[]) => { const ids = new Set(g.map((n) => n.id)); return (id: string) => nb(id).filter((x) => ids.has(x)) }
  const A = main.length ? layout(main, inG(main)) : {}
  if (!xs.length) return A
  const B = layout(xs, inG(xs))
  const ext = (P: Record<string, number[]>) => Math.max(...Object.values(P).map(([x, y]) => Math.hypot(x, y)))
  const gap = (main.length ? ext(A) : 0) + ext(B) + S * 2.6
  for (const id in B) B[id] = [B[id][0] + gap, B[id][1]]
  return { ...A, ...B }
}

export function WatchGrid({ nodes, neighbors, links, onPick, pool = [] }: { nodes: Bubble[]; neighbors: (id: string) => string[]; links: [string, string][]; onPick: (id: string) => void; pool?: (Bubble & { hub?: string })[] }) {
  const cv = useRef<HTMLCanvasElement>(null), cvTop = useRef<HTMLCanvasElement>(null)
  const types = useMemo(() => Object.fromEntries(nodes.map((n) => [n.id, n.type])), [nodes])
  const pos = useMemo(() => layoutBlocks(nodes, neighbors), [nodes])
  const wrap = useRef<HTMLDivElement>(null)
  const els = useRef<Record<string, HTMLDivElement | null>>({})
  const st = useRef({ ox: 0, oy: 0, vx: 0, vy: 0, drag: false, lx: 0, ly: 0, lt: 0, moved: 0, pop: "" as string, popT: 0, cel: "" as string, celT: 0, sh: {} as Record<string, number>, bursts: [] as { id: string; t: number; big: boolean }[], press: "" as string, pk: 0, pt: 0, near: "" as string, nearT: 0, z: 1, pts: {} as Record<number, [number, number]>, pd: 0, pz: 1, lk: {} as Record<string, number>, hops: [] as { a: string; b: string; t: number }[], icons: [] as { id: string; k: string; t: number; r: number }[], parade: [] as { k: string; t: number }[] })
  const glow = useRef<Record<string, number>>({})
  // scene progress drawn on the bubbles: unplayed = faded, played = colour + best %, today's pick = green ring
  const todayRef = useRef<string | null>(null)
  const [prog, setProg] = useState<{ p: Record<string, number>; today: string | null }>({ p: {}, today: null })
  useEffect(() => {
    const read = () => setProg({ p: Object.fromEntries([...nodes, ...pool].map((n) => [n.id, progress(n.id, n.type)])), today: (todayRef.current = todayPick()) })
    read(); const evs = ["play-updated", "hist-updated", "storage"]; evs.forEach((e) => window.addEventListener(e, read))
    return () => evs.forEach((e) => window.removeEventListener(e, read))
  }, [nodes])
  // level slots (user 2026-12-04): a finished scene's bubble turns into the next unfinished scene of its hub
  const alias = useMemo(() => {
    const out: Record<string, Bubble> = {}, shown = new Set(nodes.map((n) => n.id))
    const hubs = [...new Set(pool.map((d) => d.hub))]
    for (const h of hubs) {
      const all = pool.filter((d) => d.hub === h), slots = all.filter((d) => shown.has(d.id))
      const queue = all.filter((d) => (prog.p[d.id] || 0) < 100 && !(shown.has(d.id)))
      for (const sl of slots) if ((prog.p[sl.id] || 0) >= 100 && queue.length) out[sl.id] = queue.shift()!
    }
    return out
  }, [prog, nodes, pool])
  const aliasRef = useRef(alias); aliasRef.current = alias
  useEffect(() => {
    const read = () => { const p = load(); glow.current = Object.fromEntries(nodes.map((n) => [n.id, level(p, n.id)])) }
    read(); window.addEventListener("practice", read); return () => window.removeEventListener("practice", read)
  }, [nodes])

  // open the map on where he left off: today's scene sits in the centre instead of always the first one
  useEffect(() => { const t = todayPick(); if (t && pos[t]) { st.current.ox = -pos[t][0]; st.current.oy = -pos[t][1] } }, [pos])
  useEffect(() => {
    const V = Object.values(pos), bx = [Math.min(...V.map((p) => p[0])), Math.max(...V.map((p) => p[0]))], by = [Math.min(...V.map((p) => p[1])), Math.max(...V.map((p) => p[1]))]
    let raf = 0
    const frame = () => {
      // a word page covers the map: stop drawing it so the page's swipe gets the whole GPU
      if ((window as any).__paused) { raf = requestAnimationFrame(frame); return }
      const s = st.current, W = window.innerWidth, H = window.innerHeight
      const R = Math.min(W, H) * 0.5
      if (!s.drag) {
        // Snap Grid (ui-moments): once the throw slows, the nearest bubble springs into the centre slot
        const snap = !!(s.near && pos[s.near] && s.z > 0.7 && Math.hypot(s.vx, s.vy) < 3)
        if (snap) {
          const tx = -pos[s.near][0], ty = -pos[s.near][1]
          s.vx += (tx - s.ox) * 0.05; s.vy += (ty - s.oy) * 0.05
        }
        const damp = snap ? 0.84 : 0.93
        s.ox += s.vx; s.oy += s.vy; s.vx *= damp; s.vy *= damp
        // rubber band back so the content never drifts off-screen
        // keep the view inside the box both blocks span
        const px = (-s.ox), py = (-s.oy)
        if (px < bx[0]) s.ox -= (px - bx[0]) * -0.12; else if (px > bx[1]) s.ox -= (px - bx[1]) * -0.12
        if (py < by[0]) s.oy -= (py - by[0]) * -0.12; else if (py > by[1]) s.oy -= (py - by[1]) * -0.12
      }
      // press: squish in fast, spring back out with a little overshoot
      if (s.drag && s.moved < 8 && s.press) s.pk += (1 - s.pk) * 0.35
      else if (s.press) { s.pt += 1; s.pk = Math.exp(-s.pt * 0.12) * Math.cos(s.pt * 0.45); if (s.pt > 60) { s.press = ""; s.pk = 0 } }
      const cx = W / 2, cy = H / 2 + 10
      let best = "", bd = 1e9
      const P: Record<string, [number, number, number]> = {}
      for (const id in pos) {
        const e = els.current[id]; if (!e) continue
        let x = (pos[id][0] + s.ox) * s.z, y = (pos[id][1] + s.oy) * s.z
        const d = Math.hypot(x, y)
        // true sphere: the flat grid is wrapped onto a ball (arc length = distance), seen head-on.
        // position follows sin(θ), size follows cos(θ) — the same foreshortening the eye sees on a globe.
        const th = Math.min(1.52, d / (R * 0.8))
        const pr = d > 0.001 ? (R * 0.8 * Math.sin(th)) / d : 1
        x *= pr; y *= pr
        const scale = Math.max(0.08, 1.12 * Math.cos(th) ** 1.15) * Math.min(1, 0.45 + 0.55 * s.z)
        const t = th
        let pop = 1
        // Breath Orb (ui-moments): every bubble slowly inhales and exhales, each on its own phase
        pop *= 1 + 0.045 * Math.sin((performance.now() / 8000) * 6.283 + (pos[id][0] * 0.013 + pos[id][1] * 0.021))
        if (s.press === id) pop *= 1 - 0.09 * s.pk
        // Like Burst (ui-moments): correct read squishes 1 → .7 → 1.28 → .95 → 1
        const lt = s.lk[id]
        if (lt) { const p = (performance.now() - lt) / 520; if (p < 1) { const K = [1, 0.7, 1.28, 0.95, 1], f = p * 4, i = Math.floor(f), u = f - i, e = u * u * (3 - 2 * u); pop *= K[i] + (K[i + 1] - K[i]) * e } else delete s.lk[id] }
        if (s.pop === id) { const p = (performance.now() - s.popT) / 380; pop = p < 1 ? 1 + 0.25 * Math.sin(p * Math.PI) : 1 }
        // treasure-chest glow from read-aloud practice; a fresh win shakes and blazes
        let lv = glow.current[id] || 0, jx = 0, jy = 0
        if (types[id] !== "root") lv = Math.max(lv, 0.12)
        if (s.cel === id) {
          const p = (performance.now() - s.celT) / 1600
          if (p < 1) { const a = 7 * (1 - p); jx = Math.sin(p * 70) * a; jy = Math.cos(p * 55) * a * 0.6; pop *= 1 + 0.18 * Math.sin(Math.min(1, p * 2) * Math.PI); lv = 1 + 0.8 * (1 - p) } else s.cel = ""
        }
        // today's scene hops twice every ~6s instead of a ring (user 2026-12-02: 绿圈有点丑，偶尔跳下就行)
        if (id === todayRef.current) { const c = (performance.now() % 6000) / 800; if (c < 1) { const h = Math.abs(Math.sin(c * Math.PI * 2)); jy -= 16 * h * (1 - 0.45 * Math.floor(c * 2)); pop *= 1 + 0.03 * h } }
        const shT = s.sh[id]
        if (shT) { const p = (performance.now() - shT) / 900; if (p < 1) lv = Math.max(lv, lv + 0.5 * Math.sin(p * Math.PI)); else delete s.sh[id] }
        // perf (2026-12-01 卡): box-shadow blur repaints are the heaviest thing here, so the idle faint glow is static,
        // only strong / active glows flicker, and every style is written only when its quantized value changes.
        const C = (e as any).__c || ((e as any).__c = {})
        let bs = ""
        if (lv > 0) {
          const f = lv >= 0.5 ? 0.72 + 0.28 * Math.sin(performance.now() / 1000 * (2.2 + lv) + x * 0.05) : 1
          const k = Math.round(lv * f * 20) / 20
          bs = `0 0 ${6 + 34 * k}px ${1 + 10 * k}px rgba(255,196,80,${Math.min(1, 0.15 + 0.6 * k).toFixed(2)}), inset 0 0 ${8 + 18 * k}px rgba(255,220,140,${(0.25 * k).toFixed(2)})`
        }
        if (C.bs !== bs) { e.style.boxShadow = bs; C.bs = bs }
        e.style.transform = `translate3d(${(cx + x + jx - SIZE / 2).toFixed(1)}px,${(cy + y + jy - SIZE / 2).toFixed(1)}px,0) scale(${(scale * pop).toFixed(3)})`
        const op = Math.max(0, Math.min(1, (1.5 - t) / 0.45)).toFixed(2); if (C.op !== op) { e.style.opacity = op; C.op = op }
        const fl = t > 0.9 ? `brightness(${(1 - (t - 0.9) * 0.6).toFixed(2)})` : ""; if (C.fl !== fl) { e.style.filter = fl; C.fl = fl }
        const zi = String(Math.round(scale * 100)); if (C.zi !== zi) { e.style.zIndex = zi; C.zi = zi }
        e.style.visibility = +op === 0 ? "hidden" : ""
        P[id] = [cx + x, cy + y, scale]
        if (d < bd) { bd = d; best = id }
      }
      if (best !== s.near) { const now2 = performance.now(); if (s.near && (s.drag || Math.hypot(s.vx, s.vy) > 0.5) && now2 - s.nearT > 70) { tick(); s.nearT = now2 } s.near = best }
      // network: lines between related words, with signal dots flowing along them
      const c = cv.current
      if (c) {
        const dpr = Math.min(2, window.devicePixelRatio || 1)
        if (c.width !== W * dpr || c.height !== H * dpr) { c.width = W * dpr; c.height = H * dpr }
        const g = c.getContext("2d")!; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H)
        // 2026-12-01 user: use the empty background — a huge faint toy crosses the whole screen (taxi drives right→left…)
        if (s.parade.length) {
          const tn = performance.now(); s.parade = s.parade.filter((o) => tn - o.t < 2800)
          for (const o of s.parade) {
            const im = BIG[o.k]?.complete && BIG[o.k].naturalWidth ? BIG[o.k] : ICO[o.k]; if (!im || !im.complete) continue
            // each toy has its own smooth move across the whole screen (no shaking); unknown/new hubs drive right→left
            const p = (tn - o.t) / 2800, e = p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2, sz = Math.max(W, H) * 0.7
            const ar = (im.naturalHeight || 1) / (im.naturalWidth || 1), w = ar > 1 ? sz / ar : sz, h = ar > 1 ? sz : sz * ar
            let x = W / 2, y = H / 2, rot = 0, sc = 1
            const across = () => { x = W + w / 2 - (W + w) * e }
            let flipY = 1, anchorBottom = false
            // places (hotel, restaurant, café, shop, pharmacy) flip up from the bottom edge like a card; vehicles travel; the rest have their own move
            const card = () => { anchorBottom = true; x = W / 2; y = H * 0.94; const q = Math.min(1, p / 0.32); flipY = q < 1 ? Math.sin(q * Math.PI * 0.62) / Math.sin(Math.PI * 0.62) : 1 }
            switch (o.k) {
              case "taxi": across(); y = H * 0.6; break                                       // drives right → left
              case "airport": across(); y = H * 0.8 - H * 0.55 * e; rot = 0.28; break           // takes off bottom-right → top-left
              case "hotel": case "restaurant": case "cafe": case "shop": case "health": card(); break
              case "street": { const q = Math.min(1, p / 0.45), f = 1 - (1 - q) ** 3; y = -h / 2 + (H * 0.5 + h / 2) * f; break } // pin drops in from the sky
              case "family": { const q = Math.min(1, p / 0.4); sc = q < 1 ? 1.12 * Math.sin(q * Math.PI * 0.6) / Math.sin(Math.PI * 0.6) : 1; break } // bottle pops in the middle
              default: card()                                                                  // new hubs: card flip by default
            }
            const a = 0.32 * Math.min(1, p / 0.15) * Math.min(1, (1 - p) / 0.2)
            g.save(); g.globalAlpha = a; g.translate(x, y); g.rotate(rot); g.scale(sc, sc * flipY); g.drawImage(im, -w / 2, anchorBottom ? -h : -h / 2, w, h); g.restore()
          }
        }
        const now = performance.now() / 1000
        links.forEach(([a, b], i) => {
          const A = P[a], B = P[b]; if (!A || !B) return
          const k = Math.min(A[2], B[2]); if (k < 0.2) return
          const hot = types[a] === "learned" || types[b] === "learned" || (types[a] === "dialog" && types[b] === "dialog")
          const col = "255,255,255"
          g.strokeStyle = `rgba(${col},${0.35 + 0.45 * k})`; g.lineWidth = 1 + 1.6 * k
          g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.stroke()
          for (let j = 0; j < 2; j++) {
            const t = (now * 0.35 + i * 0.37 + j * 0.5) % 1
            const x = A[0] + (B[0] - A[0]) * t, y = A[1] + (B[1] - A[1]) * t
            const r = 2 + 2.5 * k
            const gr = g.createRadialGradient(x, y, 0, x, y, r * 3)
            gr.addColorStop(0, `rgba(255,255,255,${0.95 * k})`); gr.addColorStop(1, `rgba(${col},0)`)
            g.fillStyle = gr; g.beginPath(); g.arc(x, y, r * 3, 0, 6.283); g.fill()
          }
        })
      }
      // treasure found: gold sparks fly out of the bubble
      if (c && s.bursts.length) {
        const g = c.getContext("2d")!, now = performance.now()
        s.bursts = s.bursts.filter((b) => now - b.t < (b.big ? 1800 : 1100))
        for (const b of s.bursts) {
          const A = P[b.id]; if (!A) continue
          const dur = b.big ? 1800 : 1100, p = (now - b.t) / dur, n = b.big ? 28 : 14
          const R0 = (SIZE / 2) * A[2]
          // Like Burst ring: scales .4 → 1.55 and fades out
          const rp = Math.min(1, (now - b.t) / (b.big ? 800 : 520))
          if (rp < 1) { const e = 1 - (1 - rp) ** 3; g.strokeStyle = `rgba(255,190,70,${0.9 * (1 - rp)})`; g.lineWidth = (b.big ? 5 : 3.5) * (1 - rp) + 0.5; g.beginPath(); g.arc(A[0], A[1], R0 * (0.4 + 1.15 * e) * (b.big ? 1.4 : 1), 0, 6.283); g.stroke() }
          for (let j = 0; j < n; j++) {
            const ang = (j / n) * 6.283 + (b.t % 1000) / 160 + j * 0.37
            const d = R0 + (b.big ? 110 : 60) * A[2] * (1 - (1 - p) ** 2) * (0.6 + 0.4 * ((j * 7) % 5) / 4)
            const x = A[0] + Math.cos(ang) * d, y = A[1] + Math.sin(ang) * d + p * p * 20
            const r = (b.big ? 3.2 : 2.4) * (1 - p) + 0.5
            g.fillStyle = `rgba(255,${200 + (j % 3) * 20},${90 + (j % 4) * 30},${1 - p})`
            g.beginPath(); g.moveTo(x, y - r * 2); g.lineTo(x + r * 0.6, y); g.lineTo(x, y + r * 2); g.lineTo(x - r * 0.6, y); g.closePath(); g.fill()
            g.beginPath(); g.moveTo(x - r * 2, y); g.lineTo(x, y + r * 0.6); g.lineTo(x + r * 2, y); g.lineTo(x, y - r * 0.6); g.closePath(); g.fill()
          }
        }
      }
      // light hopping between related bubbles: a glowing gold ball arcs from one to the next
      if (c && s.hops.length) {
        const g = c.getContext("2d")!, now = performance.now(), D = 360
        s.hops = s.hops.filter((h) => now - h.t < D + 200)
        for (const h of s.hops) {
          const A = P[h.a], B = P[h.b]; if (!A || !B) continue
          const p = Math.min(1, (now - h.t) / D)
          const L = Math.hypot(B[0] - A[0], B[1] - A[1]), lift = Math.min(18, 0.08 * L)
          for (let j = 7; j >= 0; j--) {
            const q = Math.max(0, p - j * 0.035), e = q < 0.5 ? 2 * q * q : 1 - (-2 * q + 2) ** 2 / 2
            const x = A[0] + (B[0] - A[0]) * e, y = A[1] + (B[1] - A[1]) * e - lift * 4 * e * (1 - e)
            const r = (j ? 5 - j * 0.55 : 6.5) * (now - h.t > D ? Math.max(0, 1 - (now - h.t - D) / 200) : 1)
            if (r <= 0) continue
            const gr = g.createRadialGradient(x, y, 0, x, y, r * 2.4)
            gr.addColorStop(0, `rgba(255,250,220,${j ? 0.55 - j * 0.06 : 1})`); gr.addColorStop(0.35, `rgba(255,200,80,${j ? 0.4 - j * 0.04 : 0.9})`); gr.addColorStop(1, "rgba(255,170,40,0)")
            g.fillStyle = gr; g.beginPath(); g.arc(x, y, r * 2.4, 0, 6.283); g.fill()
          }
        }
      }
      // a little toy (car, plane, cup…) pops out of the bubble the light lands on
      // toys draw on a canvas ABOVE the bubbles so nothing covers them (user 2026-12-01: 小玩具被挡住了)
      const ct = cvTop.current
      if (ct) { const dpr = Math.min(2, window.devicePixelRatio || 1); if (ct.width !== W * dpr || ct.height !== H * dpr) { ct.width = W * dpr; ct.height = H * dpr } const gt = ct.getContext("2d")!; gt.setTransform(dpr, 0, 0, dpr, 0, 0); gt.clearRect(0, 0, W, H) }
      if (ct && s.icons.length) {
        const g = ct.getContext("2d")!, now = performance.now(), D = 1400
        s.icons = s.icons.filter((o) => now - o.t < D)
        for (const o of s.icons) {
          const A = P[o.id], im = ICO[o.k]; if (!A || !im || !im.complete) continue
          const p = (now - o.t) / D
          const sp = Math.min(1, p / 0.28), sc = sp < 1 ? 1.25 * Math.sin(sp * Math.PI * 0.62) / Math.sin(Math.PI * 0.62) : 1 + 0.08 * Math.exp(-(p - 0.28) * 9) * Math.cos((p - 0.28) * 40)
          const rise = (SIZE * 0.5 * A[2] + 26) * (1 - (1 - Math.min(1, p / 0.35)) ** 3) + p * 18
          const sz = 64 * Math.max(0.6, A[2]) * sc, a = p > 0.72 ? 1 - (p - 0.72) / 0.28 : 1
          g.save(); g.globalAlpha = Math.max(0, a); g.translate(A[0] + o.r * 14 * p, A[1] - rise); g.rotate(o.r * 0.35 * Math.sin(p * 9) * (1 - p))
          g.shadowColor = "rgba(40,55,85,0.35)"; g.shadowBlur = 12; g.shadowOffsetY = 6
          g.drawImage(im, -sz / 2, -sz / 2, sz, sz); g.restore()
        }
      }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    const el = wrap.current!
    const pinch = () => { const s = st.current, v = Object.values(s.pts); return v.length >= 2 ? Math.hypot(v[0][0] - v[1][0], v[0][1] - v[1][1]) : 0 }
    const down = (e: PointerEvent) => { unlock(); const s = st.current; s.pts[e.pointerId] = [e.clientX, e.clientY]
      if (Object.keys(s.pts).length >= 2) { s.pd = pinch(); s.pz = s.z; s.press = ""; s.moved = 99; el.setPointerCapture(e.pointerId); return } s.press = (document.elementsFromPoint(e.clientX, e.clientY).find((x) => (x as HTMLElement).dataset?.id) as HTMLElement | undefined)?.dataset.id || ""; s.pk = 0; s.pt = 0; s.drag = true; s.moved = 0; s.vx = s.vy = 0; s.lx = e.clientX; s.ly = e.clientY; s.lt = performance.now(); el.setPointerCapture(e.pointerId) }
    const move = (e: PointerEvent) => {
      const s = st.current; if (!s.drag) return
      if (s.pts[e.pointerId]) s.pts[e.pointerId] = [e.clientX, e.clientY]
      if (Object.keys(s.pts).length >= 2) { const d = pinch(); if (s.pd > 0) s.z = Math.max(0.3, Math.min(1.5, s.pz * d / s.pd)); s.vx = s.vy = 0; s.moved = 99; return }
      const dx = e.clientX - s.lx, dy = e.clientY - s.ly, now = performance.now(), dt = Math.max(1, now - s.lt)
      s.ox += dx / s.z; s.oy += dy / s.z; s.moved += Math.abs(dx) + Math.abs(dy)
      s.vx = (dx / dt) * 16 / s.z; s.vy = (dy / dt) * 16 / s.z; s.lx = e.clientX; s.ly = e.clientY; s.lt = now
    }
    const up = (e: PointerEvent) => {
      const s = st.current; delete s.pts[e.pointerId]
      if (Object.keys(s.pts).length === 1) { const [p] = Object.values(s.pts); s.lx = p[0]; s.ly = p[1]; s.lt = performance.now(); return }
      s.drag = false
      if (performance.now() - s.lt > 80) { s.vx = s.vy = 0 }
      if (s.moved < 8) {
        const hit = (document.elementsFromPoint(e.clientX, e.clientY).find((x) => (x as HTMLElement).dataset?.id) as HTMLElement | undefined)?.dataset.id
        if (hit) {
          // glide the tapped bubble to the centre, pop it, then open
          s.vx = s.vy = 0; s.pop = hit; s.popT = performance.now()
          const tx = -pos[hit][0], ty = -pos[hit][1], fx = s.ox, fy = s.oy, t0 = performance.now()
          const glide = () => { const p = Math.min(1, (performance.now() - t0) / 320), k = 1 - (1 - p) ** 3; s.ox = fx + (tx - fx) * k; s.oy = fy + (ty - fy) * k; s.vx = s.vy = 0; if (p < 1) requestAnimationFrame(glide) }
          glide(); plop()
          setTimeout(() => onPick(aliasRef.current[hit]?.id || hit), 340)
        }
      }
    }
    ;(window as any).__shimmer = (id: string, found?: boolean) => { const s = st.current; s.sh[id] = performance.now(); if (found) { s.bursts.push({ id, t: performance.now(), big: false }); s.lk[id] = performance.now(); ding() } }
    ;(window as any).__hop = (ids: string[]) => {
      // light lands on each related bubble in turn: burst + squish + a rising note, then hops on
      const s = st.current; const list = ids.filter((id) => pos[id]).slice(0, 7)
      // the map rolls with the light, so a bubble off-screen slides into view as the light reaches it
      const roll = (id: string, ms: number) => { const tx = -pos[id][0], ty = -pos[id][1], fx = s.ox, fy = s.oy, t0 = performance.now(); const go = () => { const p = Math.min(1, (performance.now() - t0) / ms), e = p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2; s.ox = fx + (tx - fx) * e; s.oy = fy + (ty - fy) * e; s.vx = s.vy = 0; if (p < 1) requestAnimationFrame(go) }; go() }
      // 2026-12-01 user: rolling through every bubble was dizzying → roll only to the closest scene and stop,
      // then pulses run out along the links to the related ones, which just pop a bubble where they are (no rolling)
      const pop = (id: string, k: number) => { const t = performance.now(); s.sh[id] = t; s.lk[id] = t; s.bursts.push({ id, t, big: false }); note(k) }
      const [a0, ...rest] = list; if (!a0) return
      const far = Math.hypot(pos[a0][0] + s.ox, pos[a0][1] + s.oy) > 40
      if (far && (window as any).__lastAnchor !== a0) roll(a0, 420)
      ;(window as any).__lastAnchor = a0
      const T = far ? 430 : 0
      setTimeout(() => {
        pop(a0, 0); const n = nodes.find((x) => x.id === a0) as any, key = a0.startsWith("root:") ? a0.slice(5) : n?.hub; if (key) { toy(key); s.icons.push({ id: a0, k: key, t: performance.now(), r: Math.random() * 2 - 1 }); if (!s.parade.some((o) => o.k === key)) s.parade.push({ k: key, t: performance.now() }) }
        rest.forEach((id, k) => setTimeout(() => { s.hops.push({ a: a0, b: id, t: performance.now() }); setTimeout(() => pop(id, k + 1), 360) }, 120 + k * 70))
      }, T)
    }
    ;(window as any).__celebrate = (id: string) => {
      const s = st.current; if (!pos[id]) return
      s.vx = s.vy = 0
      const tx = -pos[id][0], ty = -pos[id][1], fx = s.ox, fy = s.oy, t0 = performance.now()
      const glide = () => { const p = Math.min(1, (performance.now() - t0) / 700), k = 1 - (1 - p) ** 3; s.ox = fx + (tx - fx) * k; s.oy = fy + (ty - fy) * k; s.vx = s.vy = 0; if (p < 1) requestAnimationFrame(glide); else { s.cel = id; s.celT = performance.now(); s.bursts.push({ id, t: performance.now(), big: true }); ding() } }
      glide()
    }
    el.addEventListener("pointerdown", down); el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up)
    return () => { cancelAnimationFrame(raf); el.removeEventListener("pointerdown", down); el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up) }
  }, [pos])

  return (
    <div ref={wrap} className="fixed inset-0 touch-none select-none overflow-hidden">
      <canvas ref={cv} className="pointer-events-none absolute inset-0 h-full w-full" />
      {nodes.map((o) => { const n = { ...(alias[o.id] || o), id: o.id }, pid = alias[o.id]?.id || o.id; return (
        <div key={o.id} data-id={o.id} ref={(r) => { els.current[n.id] = r }}
          style={{ width: SIZE, height: SIZE, willChange: "transform" }}
          className={"absolute left-0 top-0 flex flex-col items-center justify-center overflow-hidden rounded-full text-center shadow-[0_10px_24px_rgba(40,55,85,0.28)] " +
            (n.type === "root" ? "bg-white/90 ring-1 ring-white"
              : n.type === "recommended" && !n.img ? "bg-gradient-to-br from-[#ff9a8b] via-[#ff6b81] to-[#c86dd7] ring-[3px] ring-white"
              : "bg-white ring-[3px] ring-white")}>
          {n.img && <img key={pid} src={n.img} alt="" draggable={false} style={n.type === "dialog" && !prog.p[pid] && prog.today !== pid ? { filter: "grayscale(0.85) brightness(1.08)", opacity: 0.75 } : undefined} className="pointer-events-none absolute inset-0 h-full w-full object-cover" />}
          {n.img && <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/60 via-black/5 to-transparent" />}
          <div className="pointer-events-none absolute inset-0 rounded-full bg-[radial-gradient(circle_at_32%_20%,rgba(255,255,255,0.38),rgba(255,255,255,0.06)_28%,transparent_46%)] shadow-[inset_0_1.5px_1px_rgba(255,255,255,0.45),inset_0_-10px_18px_rgba(0,0,0,0.35)]" />
          <div data-id={n.id} className={"relative px-1 font-semibold leading-tight " + (n.type === "root" ? "text-[17px] text-[#1c1c1e]" : n.type === "recommended" && !n.img ? "text-[12px] text-white drop-shadow" : "mt-8 text-[12px] text-white drop-shadow")}>{n.label}</div>
          {alias[o.id] && <div className="pointer-events-none absolute bottom-[13%] rounded-full bg-[#34c759] px-1.5 text-[9px] font-bold leading-[14px] text-white shadow">新关</div>}
          {n.type === "root" && n.sub && <div data-id={n.id} className="relative text-[10px] text-[#b5781f]">{n.sub}</div>}
          {(n.type === "dialog" || n.type === "recommended") && prog.p[pid] > 0 && <div className={"pointer-events-none absolute top-[14%] rounded-full px-1.5 text-[10px] font-bold leading-[16px] shadow " + (prog.p[pid] >= 70 ? "bg-[#ffd25a] text-[#7a4b00]" : "bg-white/90 text-[#3a3a3c]")}>{prog.p[pid]}%</div>}
        </div>
      ) })}
      <canvas ref={cvTop} className="pointer-events-none absolute inset-0 z-[1000] h-full w-full" />
    </div>
  )
}
