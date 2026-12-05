// Connected speech: arcs under linked word pairs + the linked chunks' IPA (like teaching cards).
export type Link = [number, string][]
export function Linked({ text, link, light }: { text: string; link?: Link; light?: boolean }) {
  if (!link || !link.length) return <>{text}</>
  const w = text.split(" ")
  const on = new Set(link.map(([j]) => j))
  const arc = light ? "#ffffff" : "#1e88e5"
  const groups: number[][] = []
  w.forEach((_, i) => { if (i > 0 && on.has(i - 1)) groups[groups.length - 1].push(i); else groups.push([i]) })
  return (
    <span className="block">
      <span className="block pb-2">
        {groups.map((g, gi) => (
          <span key={gi}><span className="whitespace-nowrap">
            {g.map((i, k) => (
              <span key={i}>
                {k > 0 && <span className="relative inline-block h-0 w-[0.32em] align-baseline"><svg viewBox="0 0 20 12" className="absolute left-1/2 top-[0.22em] h-[0.42em] w-[1.1em] -translate-x-1/2 overflow-visible"><path d="M2 1 Q10 14 18 1" fill="none" stroke={arc} strokeWidth="3" strokeLinecap="round" /></svg></span>}
                {w[i]}
              </span>
            ))}
          </span>{gi < groups.length - 1 ? " " : ""}</span>
        ))}
      </span>
      <span className={"block text-[13px] font-medium tracking-wide " + (light ? "text-[#cfe6ff]" : "text-[#1e88e5]")}>{link.map(([, ipa]) => `/${ipa}/`).join(" ")}</span>
    </span>
  )
}
