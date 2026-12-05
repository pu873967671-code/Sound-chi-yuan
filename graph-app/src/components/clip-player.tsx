import { useEffect, useRef, useState } from "react"
import { Volume2, VolumeX, SkipForward, RotateCcw } from "lucide-react"
import CLIPS from "@/clips.json"

type Clip = { video: string; start: number; caption: string; term?: string }
let api: Promise<any> | null = null
function loadYT() {
  if (!api) api = new Promise((res) => {
    if ((window as any).YT?.Player) return res((window as any).YT)
    ;(window as any).onYouTubeIframeAPIReady = () => res((window as any).YT)
    const s = document.createElement("script"); s.src = "https://www.youtube.com/iframe_api"; document.head.appendChild(s)
  })
  return api
}
let seq = 0

// A small inline player: muted autoplay (iOS rule), loops the few seconds around the word, tap to hear it.
export function ClipPlayer({ word, clipKey }: { word: string; clipKey?: string }) {
  const clips: Clip[] = (CLIPS as any)[(clipKey || word).toLowerCase()] || []
  const [i, setI] = useState(0)
  const [muted, setMuted] = useState(true)
  const box = useRef<HTMLDivElement>(null)
  const p = useRef<any>(null)
  const c = clips[i]
  const from = c ? Math.max(0, Math.floor(c.start) - 1) : 0, to = from + 8

  useEffect(() => {
    if (!c) return
    let dead = false, timer: any
    loadYT().then((YT) => {
      if (dead || !box.current) return
      box.current.innerHTML = ""; const el = document.createElement("div"); el.id = "yt-" + ++seq; box.current.appendChild(el)
      p.current = new YT.Player(el.id, {
        width: "100%", height: "100%", videoId: c.video,
        playerVars: { playsinline: 1, autoplay: 1, mute: 1, controls: 0, disablekb: 1, fs: 0, rel: 0, modestbranding: 1, iv_load_policy: 3, start: from, end: to },
        events: {
          onReady: (e: any) => { if (!muted) e.target.unMute(); else e.target.mute(); e.target.seekTo(from, true); e.target.playVideo() },
          onStateChange: (e: any) => { if (e.data === 0) { e.target.seekTo(from, true); e.target.playVideo() } },
        },
      })
      // belt and braces loop in case "end" is ignored
      timer = setInterval(() => { const t = p.current?.getCurrentTime?.(); if (t && t > to) p.current.seekTo(from, true) }, 400)
    })
    return () => { dead = true; clearInterval(timer); try { p.current?.destroy() } catch {}; p.current = null }
  }, [word, clipKey, i])

  if (!c) return null
  const sound = () => { const pl = p.current; if (!pl) return; if (muted) { pl.unMute(); pl.setVolume(100); pl.seekTo(from, true); pl.playVideo() } else pl.mute(); setMuted(!muted) }
  const hw = (c.term || word).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  const parts = c.caption.split(new RegExp(`(${hw})`, "i"))
  return (
    <div className="overflow-hidden rounded-2xl bg-[#f2f2f7] ring-1 ring-black/5">
      <div className="relative aspect-video w-full bg-black">
        <div ref={box} className="absolute inset-0 [&_iframe]:h-full [&_iframe]:w-full" />
        {/* the overlay keeps taps away from YouTube's own UI (which would go fullscreen) */}
        <button onClick={sound} className="absolute inset-0 flex items-end justify-center bg-transparent pb-3">
          {muted && <span className="flex items-center gap-2 rounded-full bg-black/75 px-4 py-2 text-sm font-medium text-white"><VolumeX size={16} />点一下听声音</span>}
        </button>
      </div>
      <div className="flex items-center gap-2 px-3 py-2.5">
        <div className="flex-1 text-[15px] leading-snug text-[#1c1c1e]">
          {parts.map((t, k) => t.toLowerCase() === (c.term || word).toLowerCase() ? <b key={k} className="text-[#b5781f]">{t}</b> : t)}
        </div>
        <button onClick={() => { p.current?.seekTo(from, true); p.current?.playVideo() }} className="rounded-full bg-white p-2 text-[#1c1c1e] shadow-sm active:scale-95"><RotateCcw size={16} /></button>
        {!muted && <button onClick={sound} className="rounded-full bg-white p-2 text-[#1c1c1e] shadow-sm active:scale-95"><Volume2 size={16} /></button>}
        {clips.length > 1 && <button onClick={() => setI((i + 1) % clips.length)} className="flex items-center gap-1 rounded-full bg-white px-2.5 py-2 text-xs text-[#1c1c1e] shadow-sm active:scale-95"><SkipForward size={14} />{i + 1}/{clips.length}</button>}
      </div>
    </div>
  )
}
