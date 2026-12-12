// Tutorial.jsx — first-play three-slide overlay. UI only, no game logic.
//
// Shown once on first ever visit (gated by hunter_tutorial_seen in App), and
// re-triggerable via the start screen's "How to play" link. Swipeable, skippable;
// on dismiss it marks hunter_tutorial_seen so it never auto-shows again.
//
// Each slide has a small canvas illustration drawn in the same visual style as
// the game — reusing drawFish/drawShark from the renderer (no duplicated art).

import { useEffect, useRef, useState } from 'react'
import { theme } from '../constants/theme.js'
import { drawFish, drawShark } from '../game/renderer.js'
import { useCompactViewport } from '../hooks/useCompactViewport.js'

const COMPACT_ILLUSTRATION_SCALE = 0.7 // ROADMAP.md B5 — CSS display size only;
// the canvas keeps drawing at full resolution (see the draw effect below), so
// this just asks the browser to display the same bitmap smaller. Illustration
// draw functions are untouched.

const TUTORIAL_KEY = 'hunter_tutorial_seen'
const SWIPE_THRESHOLD = 40 // px of horizontal travel to count as a swipe
const TEAL = '#00BCD4'

const SLIDES = [
  {
    title: 'Predator Instinct',
    body: 'Fish scatter the moment they sense you and hide under coral ledges. Catch them as they emerge and track schools on the minimap.',
    w: 200,
    h: 120,
  },
  {
    title: 'On the Prowl',
    body: 'On mobile, drag the joystick (pick its side in Settings) with one thumb and tap your ability with the other. On desktop, follow the mouse and press Space or click for your ability.',
    w: 260,
    h: 130,
  },
  {
    title: '60 Seconds',
    body: 'Hunt for 60 seconds and earn 1 coin per 5 catches. Pick Easy, Normal, or Hardcore on the start screen, or launch Screensaver mode.',
    w: 120,
    h: 120,
  },
  {
    title: 'Shark Dock & 10 Sharks',
    body: 'Spend coins in the Shark Dock to unlock 10 sharks from Hammerhead to Great white, each with a unique perk and active power.',
    w: 220,
    h: 120,
  },
  {
    title: 'Boat Pursuit & Defenses',
    body: 'Fish fight back with boosts, slows, stuns, distortion, and illusions. Enable Boat pursuit to dodge orange nets, red spear lanes, purple bait, wake rings, and crossing lanes.',
    w: 220,
    h: 120,
  },
]

// --- Slide illustrations (canvas, game visual style) ------------------------

// Slide 1: a small white school with a dark shark approaching from the right.
function drawSchoolScene(ctx, w, h) {
  ctx.clearRect(0, 0, w, h)
  const fish = [
    [46, 44], [68, 38], [90, 46], [42, 62], [66, 60],
    [92, 62], [52, 80], [78, 82], [102, 74],
  ]
  for (const [x, y] of fish) drawFish(ctx, x, y, Math.PI * 0.98, false)
  // Shark faces left toward the school AND stays right-side up (dorsal fin up).
  // The sprite is vertically asymmetric, so a 180° rotation would point the nose
  // left but flip it upside down; a horizontal mirror points it left with the
  // dorsal fin still on top — matching how the shark reads in gameplay.
  ctx.save()
  ctx.translate(168, 60)
  ctx.scale(-1, 1)
  drawShark(ctx, 0, 0, 0)
  ctx.restore()
}

// Slide 2 shows BOTH control schemes side by side: the invisible mobile joystick
// (left) and desktop mouse-follow (right), so the shark's controls read the same
// on either device. Each panel reuses the same simple canvas primitives.

// The invisible joystick made visible — base ring, offset knob, teal arrow.
function drawJoystick(ctx, cx, cy) {
  // Base ring
  ctx.strokeStyle = 'rgba(255,255,255,0.4)'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.arc(cx, cy, 30, 0, Math.PI * 2)
  ctx.stroke()
  // Knob, pushed toward upper-right
  const kx = cx + 14
  const ky = cy - 14
  ctx.fillStyle = 'rgba(255,255,255,0.6)'
  ctx.beginPath()
  ctx.arc(kx, ky, 13, 0, Math.PI * 2)
  ctx.fill()
  // Direction arrow (teal)
  ctx.strokeStyle = TEAL
  ctx.fillStyle = TEAL
  ctx.lineWidth = 2
  const ax = kx + 18
  const ay = ky - 18
  ctx.beginPath()
  ctx.moveTo(kx + 6, ky - 6)
  ctx.lineTo(ax, ay)
  ctx.stroke()
  ctx.beginPath() // arrowhead
  ctx.moveTo(ax, ay)
  ctx.lineTo(ax - 8, ay + 2)
  ctx.lineTo(ax - 2, ay + 8)
  ctx.closePath()
  ctx.fill()
}

// A classic pointer cursor with its tip (hotspot) at (x, y).
function drawCursor(ctx, x, y) {
  ctx.save()
  ctx.translate(x, y)
  ctx.fillStyle = '#FFFFFF'
  ctx.strokeStyle = 'rgba(0,0,0,0.55)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.lineTo(0, 15)
  ctx.lineTo(4, 11)
  ctx.lineTo(7, 17)
  ctx.lineTo(9.5, 16)
  ctx.lineTo(6.5, 10)
  ctx.lineTo(12, 10)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  ctx.restore()
}

// Desktop scheme: the shark chases the mouse cursor. A small shark points at a
// cursor, with a dotted teal trail between them showing the follow.
function drawMouseFollow(ctx, cx, cy) {
  const sx = cx - 18 // shark, lower-left of the panel
  const sy = cy + 12
  const curX = cx + 26 // cursor tip, upper-right
  const curY = cy - 20
  const angle = Math.atan2(curY - sy, curX - sx)

  // Dotted trail from just ahead of the shark's nose to the cursor.
  const nose = 28 * 0.62
  const nx = sx + Math.cos(angle) * nose
  const ny = sy + Math.sin(angle) * nose
  ctx.strokeStyle = TEAL
  ctx.lineWidth = 2
  ctx.setLineDash([3, 4])
  ctx.beginPath()
  ctx.moveTo(nx, ny)
  ctx.lineTo(curX - 3, curY + 4)
  ctx.stroke()
  ctx.setLineDash([])

  // Shark, scaled down, nose pointed at the cursor.
  ctx.save()
  ctx.translate(sx, sy)
  ctx.scale(0.62, 0.62)
  drawShark(ctx, 0, 0, angle)
  ctx.restore()

  drawCursor(ctx, curX, curY)
}

// Slide 2: both control panels + small labels.
function drawControlsScene(ctx, w, h) {
  ctx.clearRect(0, 0, w, h)
  const cy = h / 2 - 8
  drawJoystick(ctx, w * 0.27, cy)
  drawMouseFollow(ctx, w * 0.72, cy)
  // Labels
  ctx.fillStyle = '#64748b'
  ctx.font = '11px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('Touch', w * 0.27, h - 12)
  ctx.fillText('Mouse', w * 0.72, h - 12)
}

// Slide 3: a circular countdown arc that drains over 4s and loops, 60 -> 57.
function drawTimerScene(ctx, w, h, elapsed) {
  ctx.clearRect(0, 0, w, h)
  const cx = w / 2
  const cy = h / 2
  const r = 40
  const period = 4
  const t = elapsed % period
  const frac = 1 - t / period
  // Faint full ring
  ctx.strokeStyle = 'rgba(255,255,255,0.15)'
  ctx.lineWidth = 6
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.stroke()
  // Depleting teal arc from the top, clockwise
  ctx.strokeStyle = TEAL
  ctx.lineWidth = 6
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2)
  ctx.stroke()
  // Countdown number
  ctx.fillStyle = TEAL
  ctx.font = 'bold 26px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(String(60 - Math.floor(t)), cx, cy + 1)
}

// Slide 4: coins + sharks with active ability ring.
function drawFleetScene(ctx, w, h) {
  ctx.clearRect(0, 0, w, h)
  // Golden coin
  const cx = 48
  const cy = h / 2
  ctx.fillStyle = '#facc15'
  ctx.beginPath()
  ctx.arc(cx, cy, 20, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#ca8a04'
  ctx.lineWidth = 3
  ctx.stroke()
  ctx.fillStyle = '#854d0e'
  ctx.font = 'bold 16px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('¢', cx, cy + 1)

  // Teal ability aura + shark
  const sx = 144
  const sy = h / 2
  ctx.strokeStyle = TEAL
  ctx.lineWidth = 2
  ctx.setLineDash([4, 4])
  ctx.beginPath()
  ctx.arc(sx, sy, 36, 0, Math.PI * 2)
  ctx.stroke()
  ctx.setLineDash([])
  ctx.save()
  ctx.translate(sx, sy)
  drawShark(ctx, 0, 0, 0)
  ctx.restore()
}

// Slide 5: orange net, red spear lane, purple bait, and shark weaving past.
function drawPursuitScene(ctx, w, h) {
  ctx.clearRect(0, 0, w, h)
  // Red spear lane
  ctx.strokeStyle = 'rgba(248, 113, 113, 0.75)'
  ctx.lineWidth = 6
  ctx.beginPath()
  ctx.moveTo(24, 24)
  ctx.lineTo(w - 24, 24)
  ctx.stroke()

  // Orange net circle
  ctx.strokeStyle = '#fb923c'
  ctx.lineWidth = 2.5
  ctx.setLineDash([5, 4])
  ctx.beginPath()
  ctx.arc(62, 74, 22, 0, Math.PI * 2)
  ctx.stroke()
  ctx.setLineDash([])

  // Purple bait orb
  ctx.fillStyle = '#c084fc'
  ctx.beginPath()
  ctx.arc(172, 82, 9, 0, Math.PI * 2)
  ctx.fill()

  // Shark dodging in the center
  ctx.save()
  ctx.translate(116, 66)
  ctx.scale(0.85, 0.85)
  drawShark(ctx, 0, 0, -0.25)
  ctx.restore()
}

export default function Tutorial({ onDone, fullscreen = true, onEnterFullscreen }) {
  const [fullscreenDone, setFullscreenDone] = useState(() => fullscreen || !onEnterFullscreen)
  const [index, setIndex] = useState(0)
  const [touchStartX, setTouchStartX] = useState(null)
  const canvasRef = useRef(null)
  const isLast = index === SLIDES.length - 1
  // Compact layout for constrained heights (landscape phones, ROADMAP.md
  // B5/O24) — this is the first-run screen, so the worst place for a clipped
  // Next/Play button.
  const isCompact = useCompactViewport()

  useEffect(() => {
    if (fullscreen) setFullscreenDone(true)
  }, [fullscreen])

  // Draw the active slide's illustration. Slide 3 animates via rAF (cleaned up).
  useEffect(() => {
    if (!fullscreenDone) return undefined
    const canvas = canvasRef.current
    if (!canvas) return undefined
    const { w, h } = SLIDES[index]
    const dpr = window.devicePixelRatio || 1
    canvas.width = w * dpr
    canvas.height = h * dpr
    const ctx = canvas.getContext('2d')
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    if (index === 0) {
      drawSchoolScene(ctx, w, h)
      return undefined
    }
    if (index === 1) {
      drawControlsScene(ctx, w, h)
      return undefined
    }
    if (index === 3) {
      drawFleetScene(ctx, w, h)
      return undefined
    }
    if (index === 4) {
      drawPursuitScene(ctx, w, h)
      return undefined
    }
    let raf
    const start = performance.now()
    const loop = (now) => {
      drawTimerScene(ctx, w, h, (now - start) / 1000)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [index, fullscreenDone])

  const dismiss = () => {
    localStorage.setItem(TUTORIAL_KEY, 'true')
    onDone()
  }
  const enterFullscreenFirst = () => {
    onEnterFullscreen?.()
    setFullscreenDone(true)
  }
  const skip = () => {
    onEnterFullscreen?.()
    dismiss()
  }
  const next = () => (isLast ? dismiss() : setIndex((i) => i + 1))
  const prev = () => setIndex((i) => Math.max(0, i - 1))

  const onTouchStart = (e) => {
    if (!fullscreenDone) return
    setTouchStartX(e.changedTouches[0].clientX)
  }
  const onTouchEnd = (e) => {
    if (!fullscreenDone || touchStartX === null) return
    const dx = e.changedTouches[0].clientX - touchStartX
    if (dx <= -SWIPE_THRESHOLD) next()
    else if (dx >= SWIPE_THRESHOLD) prev()
    setTouchStartX(null)
  }

  const slide = SLIDES[index]
  // Display size only (B5) — canvas.width/height in the draw effect above
  // stays at the slide's full resolution regardless of this.
  const displayW = isCompact ? Math.round(slide.w * COMPACT_ILLUSTRATION_SCALE) : slide.w
  const displayH = isCompact ? Math.round(slide.h * COMPACT_ILLUSTRATION_SCALE) : slide.h

  return (
    // Root is a scroll container (B6 fallback), same pattern as EndScreen;
    // compact mode below is what keeps this from actually being needed at
    // 393px in practice. Swipe handlers stay here since they only read touch
    // coordinates, not scroll position.
    <div
      className="absolute inset-0 z-20 overflow-y-auto overscroll-contain"
      style={{ background: theme.background }}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      <div
        className={`flex min-h-full flex-col items-center justify-center px-6 text-center ${
          isCompact ? 'gap-3 py-4' : 'gap-8'
        }`}
      >
        {/* Skip — top-right, offset past the safe-area inset (B3) */}
        <button
          onClick={skip}
          className="absolute [right:calc(1rem_+_var(--safe-right))] [top:calc(1rem_+_var(--safe-top))] rounded-lg border border-slate-700 px-3 py-1.5 text-sm font-semibold text-slate-300 transition active:scale-95"
        >
          Skip
        </button>

        {!fullscreenDone ? (
          <>
            <svg
              viewBox="0 0 24 24"
              className={isCompact ? 'h-12 w-12' : 'h-16 w-16'}
              fill="none"
              stroke={theme.accent}
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" />
            </svg>
            <div className={`flex flex-col items-center ${isCompact ? 'gap-1.5' : 'gap-3'}`}>
              <h2
                className={`font-bold ${isCompact ? 'text-xl' : 'text-3xl sm:text-4xl'}`}
                style={{ color: theme.accent }}
              >
                Go Full Screen
              </h2>
              <p className={`max-w-sm text-slate-300 ${isCompact ? 'text-sm' : 'text-base'}`}>
                Hunter plays best in full screen. Tap below to enter full screen before viewing the instructions.
              </p>
            </div>
            <button
              onClick={enterFullscreenFirst}
              className={`rounded-xl px-10 font-bold text-slate-900 transition active:scale-95 ${
                isCompact ? 'py-2 text-base' : 'py-3 text-lg'
              }`}
              style={{ backgroundColor: theme.accent }}
            >
              Enter Full Screen
            </button>
          </>
        ) : (
          <>
            <canvas ref={canvasRef} style={{ width: displayW, height: displayH }} aria-hidden="true" />
            <div className={`flex flex-col items-center ${isCompact ? 'gap-1.5' : 'gap-3'}`}>
              <h2
                className={`font-bold ${isCompact ? 'text-xl' : 'text-3xl sm:text-4xl'}`}
                style={{ color: theme.accent }}
              >
                {slide.title}
              </h2>
              <p className={`max-w-sm text-slate-300 ${isCompact ? 'text-sm' : 'text-base'}`}>
                {slide.body}
              </p>
            </div>

            {/* Slide dots */}
            <div className="flex items-center gap-2">
              {SLIDES.map((_, i) => (
                <span
                  key={i}
                  className="h-2 w-2 rounded-full transition"
                  style={{ backgroundColor: i === index ? theme.accent : '#334155' }}
                />
              ))}
            </div>

            <button
              onClick={next}
              className={`rounded-xl px-12 font-bold text-slate-900 transition active:scale-95 ${
                isCompact ? 'py-2 text-base' : 'py-3 text-lg'
              }`}
              style={{ backgroundColor: theme.accent }}
            >
              {isLast ? 'Play' : 'Next'}
            </button>
          </>
        )}
      </div>
    </div>
  )
}
