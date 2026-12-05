// Play history: kept on the device and synced to the site's KV store (/api/hist).
export type Miss = { n: number; ok: number; last: number; fixed: boolean; picks: Record<string, string> }
export type Hist = { plays: { id: string; pct: number; t: number; src?: string }[]; lines: Record<string, Miss> }
const KEY = "hist-v1"
export const readHist = (): Hist => { try { return { plays: [], lines: {}, ...JSON.parse(localStorage.getItem(KEY) || "{}") } } catch { return { plays: [], lines: {} } } }
const put = (h: Hist) => { try { localStorage.setItem(KEY, JSON.stringify(h)); window.dispatchEvent(new Event("hist-updated")) } catch {} }
function merge(a: Hist, b: Hist): Hist {
  const seen = new Set<string>(), plays = [...(a.plays || []), ...(b.plays || [])].sort((x, y) => y.t - x.t).filter((p) => { const k = p.id + p.t; if (seen.has(k)) return false; seen.add(k); return true }).slice(0, 50)
  const lines: Record<string, Miss> = { ...(a.lines || {}) }
  for (const [k, m] of Object.entries(b.lines || {})) { const o = lines[k]; lines[k] = !o ? m : { n: Math.max(o.n, m.n), ok: Math.max(o.ok, m.ok), last: Math.max(o.last, m.last), fixed: (o.last >= m.last ? o : m).fixed, picks: { ...o.picks, ...m.picks } } }
  return { plays, lines }
}
let timer: any
const push = () => { clearTimeout(timer); timer = setTimeout(() => { fetch("/api/hist", { method: "POST", body: JSON.stringify(readHist()) }).catch(() => {}) }, 800) }
const save = (h: Hist) => { put(h); push() }
export async function syncHist() {
  try { const r = await fetch("/api/hist", { cache: "no-store" }); if (!r.ok) return; const m = merge(await r.json(), readHist()); put(m); push() } catch {}
}
export function logMiss(id: string, i: number, en: string, why: string) {
  const h = readHist(), k = `${id}:${i}`, m = h.lines[k] || { n: 0, ok: 0, last: 0, fixed: false, picks: {} }
  m.n++; m.last = Date.now(); m.fixed = false; m.picks[en] = why; h.lines[k] = m; save(h)
}
export function logHit(id: string, i: number) {
  const h = readHist(), k = `${id}:${i}`, m = h.lines[k]; if (!m) return
  m.ok++; m.fixed = true; m.last = Date.now(); save(h)
}
export function logPlay(id: string, pct: number) { const h = readHist(); h.plays = [{ id, pct, t: Date.now() }, ...h.plays].slice(0, 50); save(h) }
