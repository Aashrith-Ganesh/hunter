// renderer.js — all canvas drawing. No simulation math, no internal state.
// Every function takes a canvas context + game state and draws one thing.
//
// World entities (fish, shark, particles) are drawn through the camera via
// worldToScreen. The minimap is drawn on its own separate canvas.

// worldToScreen (camera.js) is deliberately NOT called in the per-fish loop
// below (ROADMAP.md O11): its whole body is `x: worldX - camera.x, y:
// worldY - camera.y`, so drawSchool inlines that same arithmetic as two
// scalars instead of allocating a {x,y} object per fish per draw frame. Any
// change to camera.js's transform math must be mirrored here.
// No boids constants needed here: the shark nose is authored at local x = 28
// (= SHARK_MOUTH_OFFSET). Sprite colours come from the active theme
// (constants/theme.js). The joystick is intentionally invisible (Session 8),
// so there is no joystick drawing.
import { SHARKS } from './sharks.js'
import { inCrevice } from './bedrock.js'
import { theme } from '../constants/theme.js'

// Heading helper: prefer an explicit angle (predator uses one with a jitter
// threshold), else derive from velocity.
function headingOf(entity) {
  if (typeof entity.angle === 'number') return entity.angle
  return Math.atan2(entity.vy, entity.vx)
}

// Solid navy fill across the visible canvas. The camera is clamped inside the
// world, so the viewport always lies within world bounds — filling the canvas
// fills the world region on screen (DESIGN.md colors.background).
export function drawBackground(ctx, viewport, theme) {
  ctx.fillStyle = theme.background
  ctx.fillRect(0, 0, viewport.width, viewport.height)
}

// Resolved once at module load (ACTIVE_THEME is a build-time constant), so the
// per-fish draw path reads plain locals, same as when these were literals.
const FISH_FLEE_COLOR = theme.fish.flee // within FLEE_RADIUS of the predator
const FISH_FLEE_TAIL = theme.fish.fleeTail
// Glow: a bright halo, deliberately LIGHTER than the teal body so it reads as a
// distinct glow (a same-teal halo around a teal fish was near-invisible).
const FISH_GLOW_COLOR = theme.fish.glow
const FISH_GLOW_BLUR = 14 // shadowBlur px

// One fish, drawn at (x, y) facing `angle`. Coordinate-agnostic: the game passes
// screen coords (camera-transformed), the tutorial passes canvas coords.
//
// Small reef fish with a forked tail, dark mask and bright flank.
function patch(ctx, color, points) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(points[0], points[1])
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1])
  ctx.closePath()
  ctx.fill()
}

export function drawFish(ctx, x, y, angle, isFleeing, glow = true) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)

  if (isFleeing && glow) {
    ctx.shadowColor = FISH_GLOW_COLOR
    ctx.shadowBlur = FISH_GLOW_BLUR
  } else {
    ctx.shadowBlur = 0
  }

  patch(ctx, isFleeing ? FISH_FLEE_TAIL : '#eab96d', [-4,0,-11,-4,-9,0,-11,4])
  patch(ctx, isFleeing ? FISH_FLEE_COLOR : '#ffc875', [8,0,5,-3,1,-5,-3,-5,-2,-3,-6,0,-3,3,1,4,5,3])
  ctx.shadowBlur = 0
  patch(ctx, '#284655', [1,-4,3,-3,2,3,0,4])
  patch(ctx, '#fff3cb', [-4,0,0,2,5,1,2,3,-2,2])
  ctx.fillStyle = '#112637'
  ctx.beginPath()
  ctx.arc(5, -.8, .95, 0, Math.PI * 2)
  ctx.fill()

  ctx.restore()
}

// Draw the whole school through the camera. Colours each fish by whether it is
// within `detectRadius` (the current difficulty's FLEE_RADIUS) of the predator.
export function drawSchool(ctx, fishList, camera, predator, detectRadius, bed = null) {
  const fr2 = detectRadius * detectRadius
  for (const fish of fishList) {
    const sx = fish.x - camera.x
    const sy = fish.y - camera.y
    const dx = fish.x - predator.x
    const dy = fish.y - predator.y
    const isFleeing = dx * dx + dy * dy < fr2
    if (inCrevice(bed, fish)) ctx.globalAlpha = .27
    drawFish(ctx, sx, sy, headingOf(fish), isFleeing) // glow always on when fleeing
    ctx.globalAlpha = 1
  }
}

// Predator, drawn at (x, y) facing `angle`. Coordinate-agnostic like drawFish
// (game passes screen coords, tutorial passes canvas coords). The sharp nose sits
// at local x = 28 = SHARK_MOUTH_OFFSET, so the visual front tip lands exactly on
// the catch point (camera is 1:1).
//
// A hammerhead seen from above, with swept pectorals and a crescent tail.
export function drawShark(ctx, x, y, angle, id = 'hammer') {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.shadowColor = theme.shark.glow
  ctx.shadowBlur = 5
  if (id !== 'hammer') {
    const tiger = id === 'tiger'
    patch(ctx, SHARKS[id].color, [28,0,18,-5,7,-7,-6,-5,-14,-16,-12,-5,-21,-2,-32,-11,-28,-2,-23,0,-31,10,-21,2,-11,4,-14,16,-2,6,12,6,22,3])
    ctx.shadowBlur = 0
    patch(ctx, tiger ? '#f1cb93' : '#badbf1', [27,0,14,-3,-12,-2,-18,0,10,0,19,2])
    if (tiger) for (const x of [-8,-3,2,7]) patch(ctx,'#654b40',[x,-4,x+3,-4,x+1,2])
    ctx.fillStyle = '#152c39'
    for (const side of [-1,1]) {
      ctx.beginPath()
      ctx.arc(18,side*3,1.1,0,Math.PI*2)
      ctx.fill()
    }
    ctx.restore()
    return
  }
  patch(ctx, '#749fa9', [28,0,27,-10,23,-12,20,-11,20,-5,9,-6,-3,-5,-13,-17,-12,-9,-8,-3,-22,-1,-32,-10,-29,-3,-25,0,-30,7,-31,10,-21,2,-8,3,-13,15,-10,15,0,5,10,6,20,5,20,11,24,12,27,9])
  ctx.shadowBlur = 0
  patch(ctx, '#aec9c6', [28,0,26,-9,23,-10,23,-3,12,-4,-5,-2,-20,0,11,-1,23,2,24,10,26,8])
  patch(ctx, '#355765', [10,0,-7,-2,-11,0,-5,2])
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#102934'
    ctx.beginPath()
    ctx.arc(24, side * 9, 1.35, 0, Math.PI * 2)
    ctx.fill()
    for (const gill of [12, 15, 18]) {
      patch(ctx, '#42636f', [gill,side*3,gill-1,side*5,gill-2,side*5])
    }
  }
  ctx.restore()
}

// Minimap on its own small canvas. Reads its size from ctx.canvas. Shows the
// whole world as a dark rectangle with white fish dots + an accent shark dot.
export function drawMinimap(ctx, fishList, predator, world, theme) {
  const w = ctx.canvas.width
  const h = ctx.canvas.height
  const sx = w / world.width
  const sy = h / world.height

  ctx.clearRect(0, 0, w, h)
  ctx.fillStyle = theme.minimap.background
  ctx.fillRect(0, 0, w, h)
  ctx.strokeStyle = theme.minimap.border
  ctx.lineWidth = 1
  ctx.strokeRect(0.5, 0.5, w - 1, h - 1)

  ctx.fillStyle = theme.minimap.fish
  for (const fish of fishList) {
    ctx.fillRect(fish.x * sx - 1, fish.y * sy - 1, 2, 2)
  }

  ctx.fillStyle = theme.minimap.predator
  ctx.beginPath()
  ctx.arc(predator.x * sx, predator.y * sy, 3, 0, Math.PI * 2)
  ctx.fill()
}
