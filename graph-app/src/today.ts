// Progress + today's pick (user 2026-12-02: 外面随进度更新图片、自动推荐今天学哪个场景)
import { bestPct } from "@/components/role-play"
import { xBest } from "@/components/x-quiz"
import { readHist } from "@/history"
const nodes = () => ((window as any).GRAPH?.nodes || []) as { id: string; type: string; label: string }[]
export const progress = (id: string, type: string) => (type === "dialog" ? bestPct(id) : type === "recommended" ? xBest(id) : 0)
export const timesPlayed = (id: string) => readHist().plays.filter((p) => p.id === id).length
// first scene in order never played; once all are played, the weakest one (lowest best %)
export function todayPick(): string | null {
  const ds = nodes().filter((n) => n.type === "dialog")
  if (!ds.length) return null
  const un = ds.find((n) => !bestPct(n.id) && !timesPlayed(n.id))
  if (un) return un.id
  return ds.slice().sort((a, b) => bestPct(a.id) - bestPct(b.id))[0].id
}
