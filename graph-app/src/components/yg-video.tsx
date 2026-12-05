import { useEffect, useRef, useState } from "react"

// YouGlish widget: real people saying the word, US accent, plays on open
let ready: Promise<any> | null = null
let seq = 0
function loadYG() {
  if (!ready) ready = new Promise((res) => {
    ;(window as any).onYouglishAPIReady = () => res((window as any).YG)
    const s = document.createElement("script"); s.src = "https://youglish.com/public/emb/widget.js"; s.async = true
    document.head.appendChild(s)
  })
  return ready
}

export function YGVideo({ q }: { q: string }) {
  const box = useRef<HTMLDivElement>(null)
  const [state, setState] = useState<"loading" | "ok" | "none">("loading")
  useEffect(() => {
    let w: any, dead = false
    loadYG().then((YG) => {
      if (dead || !box.current) return
      box.current.innerHTML = ""
      // the widget looks its host up by id, so the host must have one
      const el = document.createElement("div"); el.id = "yg-w-" + ++seq; box.current.appendChild(el)
      w = new YG.Widget(el.id, {
        width: box.current.clientWidth, autoStart: 1, components: 8 + 16 + 64,
        backgroundColor: "#1b1b22", textColor: "#9aa0b4", titleColor: "#c9cbd6", captionColor: "#ffffff",
        linkColor: "#7aa2f7", queryColor: "#e8a33d", keywordColor: "#e8a33d", markerColor: "#e8a33d", captionSize: 18,
        panelsBackgroundColor: "#22222a", videoQuality: "medium",
        events: {
          onFetchDone: (e: any) => setState(e.totalResult ? "ok" : "none"),
          onPlayerReady: () => { try { w.play() } catch {} },
        },
      })
      w.fetch(q, "english", "us")
      setTimeout(() => setState((s) => (s === "loading" ? "ok" : s)), 6000)
    })
    return () => { dead = true; try { w?.close() } catch {}; if (box.current) box.current.innerHTML = "" }
  }, [q])
  return (
    <div className="overflow-hidden rounded-2xl bg-[#1b1b22] ring-1 ring-white/10">
      <div ref={box} className="min-h-[200px] w-full" />
      {state === "loading" && <div className="-mt-[120px] h-[120px] text-center text-sm text-neutral-500">正在找真人读 {q} 的片段…</div>}
      {state === "none" && <div className="p-4 text-sm text-neutral-400">没找到 {q} 的视频片段</div>}
    </div>
  )
}
