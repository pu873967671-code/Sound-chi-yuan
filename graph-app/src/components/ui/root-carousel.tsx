// Adapted from cult-ui three-d-carousel (MIT): cylinder of a root's word family, drag to spin, tap to open.
import { useAnimation, useMotionValue, useTransform, motion } from "motion/react"
import { useRef } from "react"

export type CarouselCard = { id: string; label: string; img?: string; zh?: string }

export function RootCarousel({ cards, onPick }: { cards: CarouselCard[]; onPick: (id: string) => void }) {
  const controls = useAnimation()
  const faceWidth = 150
  const faceCount = Math.max(cards.length, 6)
  const cylinderWidth = faceWidth * faceCount
  const radius = cylinderWidth / (2 * Math.PI)
  const rotation = useMotionValue(0)
  const transform = useTransform(rotation, (v) => `rotate3d(0, 1, 0, ${v}deg)`)
  const dragged = useRef(false)

  return (
    <div className="relative h-[300px] w-full overflow-hidden"
      style={{ perspective: "1000px", transformStyle: "preserve-3d" }}>
      <div className="flex h-full items-center justify-center">
        <motion.div
          drag="x"
          dragElastic={0}
          dragConstraints={{ left: 0, right: 0 }}
          className="relative flex h-full origin-center cursor-grab justify-center active:cursor-grabbing"
          style={{ transform, rotateY: rotation, width: cylinderWidth, transformStyle: "preserve-3d" }}
          onDragStart={() => { dragged.current = true }}
          onDrag={(_, info) => rotation.set(rotation.get() + info.delta.x * 0.25)}
          onDragEnd={(_, info) => {
            controls.start({ rotateY: rotation.get() + info.velocity.x * 0.05,
              transition: { type: "spring", stiffness: 100, damping: 30, mass: 0.1 } })
            setTimeout(() => { dragged.current = false }, 50)
          }}
          animate={controls}
        >
          {cards.map((c, i) => (
            <div key={c.id}
              className="absolute flex h-full origin-center items-center justify-center p-2"
              style={{ width: faceWidth, transform: `rotateY(${i * (360 / faceCount)}deg) translateZ(${radius}px)`, backfaceVisibility: "hidden" }}
              onClick={() => { if (!dragged.current) onPick(c.id) }}>
              <div className="w-full overflow-hidden rounded-2xl bg-white shadow-[0_10px_24px_rgba(40,55,85,0.25)] ring-1 ring-black/5">
                {c.img ? <img src={c.img} alt="" draggable={false} className="pointer-events-none aspect-[4/5] w-full object-cover" />
                  : <div className="aspect-[4/5] w-full" />}
                <div className="px-2 py-1.5 text-center">
                  <div className="text-sm font-semibold text-[#1c1c1e]">{c.label}</div>
                  {c.zh && <div className="truncate text-[11px] text-[#8e8e93]">{c.zh}</div>}
                </div>
              </div>
            </div>
          ))}
        </motion.div>
      </div>
    </div>
  )
}
