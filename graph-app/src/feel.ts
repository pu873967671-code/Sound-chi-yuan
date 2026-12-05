// Tactile layer: tiny synthesized sounds (Web Audio, no files) + haptics.
// iOS Safari has no navigator.vibrate; toggling a hidden <input switch> gives a real Taptic tick on iOS 18+.
let ac: AudioContext | null = null
let lbl: HTMLLabelElement | null = null
export function unlock() {
  if (!ac) { const C = (window as any).AudioContext || (window as any).webkitAudioContext; if (C) ac = new C() }
  if (ac && ac.state === "suspended") ac.resume()
  if (!lbl) {
    lbl = document.createElement("label"); const i = document.createElement("input")
    i.type = "checkbox"; i.setAttribute("switch", ""); lbl.appendChild(i)
    lbl.style.cssText = "position:fixed;left:-99px;top:0;opacity:0;pointer-events:none"; document.body.appendChild(lbl)
  }
}
export function haptic(ms = 8) {
  if (navigator.vibrate) navigator.vibrate(ms)
  else lbl?.click()
}
function tone(f0: number, f1: number, dur: number, vol: number, at = 0, type: OscillatorType = "sine") {
  if (!ac) return
  const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain()
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur)
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur + 0.02)
}
// soft bubble plop on tap
export const plop = () => { tone(520, 260, 0.09, 0.18); haptic(8) }
// faint detent as a new bubble slides into the centre
export const tick = () => { tone(1500, 1200, 0.025, 0.035, 0, "triangle"); haptic(4) }
// glint: a word was heard correctly (finding treasure)
export const glint = () => { tone(1760, 1760, 0.18, 0.07); tone(2637, 2637, 0.22, 0.05, 0.05); haptic(10) }
// ding: THE fixed "read it right" sound. A soft kalimba-like pluck (C6 then G6): pure sine body with a
// long gentle decay, a quick bright overtone for the "tine" attack, no harsh triangle edges.
function pluck(f: number, at: number, vol: number) {
  tone(f, f, 0.7, vol, at)
  tone(f * 2, f * 2, 0.22, vol * 0.18, at)
  tone(f * 4.2, f * 4.2, 0.06, vol * 0.08, at)
}
export const ding = () => {
  unlock()
  pluck(1047, 0, 0.26); pluck(1568, 0.1, 0.24)
  haptic(12)
}
// treasure opened: bright rising arpeggio with a sparkle tail
export const win = () => {
  ;[1047, 1319, 1568, 2093].forEach((f, i) => tone(f, f, 0.5, 0.09, i * 0.08))
  for (let i = 0; i < 6; i++) tone(3000 + i * 400, 3000 + i * 400, 0.12, 0.025, 0.35 + i * 0.05)
  haptic(20); setTimeout(() => haptic(20), 120); setTimeout(() => haptic(30), 260)
}
// glass card sliding past: a short filtered-noise swish
export const whoosh = () => {
  if (!ac) return
  const t = ac.currentTime, n = Math.floor(ac.sampleRate * 0.28), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0)
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.sin((i / n) * Math.PI)
  const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain()
  src.buffer = b; f.type = "bandpass"; f.Q.value = 1.2; f.frequency.setValueAtTime(700, t); f.frequency.exponentialRampToValueAtTime(2600, t + 0.25)
  g.gain.value = 0.12; src.connect(f).connect(g).connect(ac.destination); src.start(t); haptic(6)
}

// hop note: one pluck per bubble the light lands on, climbing a pentatonic scale
const PENTA = [784, 880, 1047, 1175, 1319, 1568, 1760, 2093]
export const note = (i: number) => { unlock(); pluck(PENTA[Math.min(i, PENTA.length - 1)], 0, 0.24); haptic(10) }
