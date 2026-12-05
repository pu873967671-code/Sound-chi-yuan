// Pre-recorded natural voices (gpt-4o-mini-tts) with system speech as fallback.
let el: HTMLAudioElement | null = null
const A = () => (el ||= Object.assign(new Audio(), { preload: "auto" }))
let unlocked = false
// iOS 16.4+: "ambient" = follows the silent switch and the media volume keys; the mic needs "play-and-record"
// (call-like routing). Switch back as soon as listening stops so sound is not stuck in loud call mode.
let mics = 0
const sess = (t: string) => { try { const s = (navigator as any).audioSession; if (s && s.type !== t) s.type = t } catch {} }
export function micOn() { mics++; sess("play-and-record") }
export function micOff() { mics = Math.max(0, mics - 1); if (!mics) setTimeout(() => !mics && sess("ambient"), 300) }
if (typeof window !== "undefined") sess("ambient")
const SIL = "data:audio/mpeg;base64,SUQzBAAAAAAAIlRTU0UAAAAOAAADTGF2ZjYxLjcuMTAzAAAAAAAAAAAAAAD/83DAAAAAAAAAAAAASW5mbwAAAA8AAAAIAAAD+gBHR0dHR0dHR0dHR0diYmJiYmJiYmJiYmJ8fHx8fHx8fHx8fHx8lpaWlpaWlpaWlpaWsbGxsbGxsbGxsbGxscvLy8vLy8vLy8vLy+Xl5eXl5eXl5eXl5eX///////////////8AAAAATGF2YzYxLjE5AAAAAAAAAAAAAAAAJALUAAAAAAAAA/rLK5WzAAAAAAAAAAAAAAAAAP/zQMQAAAADSAAAAABMQU1FMy4xMDBVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NCxFsAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NAxKQAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80LEowAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80DEpAAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQsSjAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQMSkAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NCxKMAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV"
// iOS only lets an Audio element play after it played once inside a tap. Unlock on the first touch anywhere,
// so lines can still auto-play later when the game is started by voice (no tap at that moment).
export function unlockVoice(_src?: string) {
  if (unlocked) return
  try { const a = A(); a.muted = false; a.src = SIL; const p = a.play(); p?.then(() => { unlocked = true }).catch(() => {}) } catch {}
}
if (typeof window !== "undefined") for (const ev of ["pointerdown", "touchend", "click"]) window.addEventListener(ev, () => unlockVoice(), { capture: true })
function tts(t: string, done?: () => void) {
  const u = new SpeechSynthesisUtterance(t); u.lang = "en-US"; u.rate = 0.9
  const v = speechSynthesis.getVoices().find((v) => v.lang === "en-US"); if (v) u.voice = v
  let f = false; const fin = () => { if (!f) { f = true; done?.() } }
  u.onend = fin; setTimeout(fin, 900 + t.length * 70)
  speechSynthesis.cancel(); speechSynthesis.speak(u)
}
// Each call owns a token: a newer line silences the older one, and the older one's callbacks
// (AbortError from an interrupted play(), its timer) can no longer fall back to robotic speech (user 2026-12-01: 旧语音蹦出来重叠).
let tok = 0
export function play(src: string | undefined, text: string, done?: () => void) {
  const me = ++tok
  speechSynthesis.cancel()
  if (!src) return tts(text, () => { if (me === tok) done?.() })
  const a = A()
  let f = false; const fin = () => { if (!f && me === tok) { f = true; a.onended = null; done?.() } }
  const fallback = () => { if (!f && me === tok && !a.currentTime) { f = true; tts(text, done) } }
  a.onended = fin; a.onerror = () => { if (me === tok && a.error && a.error.code !== 1) fallback() }
  a.pause(); a.muted = false; a.src = src; a.currentTime = 0
  a.play().catch((e: any) => { if (e?.name !== "AbortError") setTimeout(fallback, 400) })
  // safety net only for a stalled clip: wait for the real duration once it is known
  const guard = () => { if (me !== tok || f) return; const d = a.duration; if (isFinite(d) && d > 0 && a.currentTime < d - 0.05 && !a.paused) setTimeout(guard, 500); else fin() }
  setTimeout(guard, 1500 + text.length * 120)
}
export function playAll(srcs: string[], texts: string[]) {
  let i = 0; const next = () => { if (i < texts.length) { const k = i++; play(srcs[k], texts[k], () => setTimeout(next, 250)) } }
  next()
}
