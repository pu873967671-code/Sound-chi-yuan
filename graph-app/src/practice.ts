// Read-aloud progress, kept on the device. w = times the word was heard, s = sentence read through.
type P = Record<string, { w: number; s: boolean }>
const KEY = "practice-v1"
export const load = (): P => { try { return JSON.parse(localStorage.getItem(KEY) || "{}") } catch { return {} } }
export const save = (p: P) => localStorage.setItem(KEY, JSON.stringify(p))
// 0..1 glow: faint after one read, growing with repeats, full once the sentence is done
export const level = (p: P, id: string) => { const r = p[id]; if (!r) return 0; return r.s || r.w >= NEED ? 1 : 0 }
export const NEED = 1
export function hit(id: string, kind: "w" | "s") {
  const p = load(); const r = p[id] || { w: 0, s: false }
  const before = r.s || r.w >= NEED
  if (kind === "w") r.w++; else r.s = true
  p[id] = r; save(p)
  const done = r.s || r.w >= NEED
  window.dispatchEvent(new Event("practice"))
  return { ...r, fresh: done && !before }
}
