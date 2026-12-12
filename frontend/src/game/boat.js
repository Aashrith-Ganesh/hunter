const NET_RADIUS = 39
const WARNING_SECONDS = 1.4
const TILE = 64

export function createBoat(world, history = [], tier = 0) {
  return {
    world, tier, casts: 0, x: world.width / 2, y: world.height * .15, angle: Math.PI / 2,
    cooldown: 2.5, attack: null, lastAttack: null, previousAttack: null, tile: null, trail: history.slice(-96),
  }
}

// Learn transitions between arena tiles. If a route repeats, anticipate its
// most frequent recent exit. On unfamiliar routes, follow the last tile step.
export function forecast(boat, shark) {
  const col = Math.floor(shark.x / TILE)
  const row = Math.floor(shark.y / TILE)
  const key = col + ',' + row
  if (key !== boat.tile) {
    if (boat.tile !== null) {
      boat.trail.push({ from: boat.tile, col: col - boat.col, row: row - boat.row })
      if (boat.trail.length > 96) boat.trail.shift()
    }
    boat.tile = key
    boat.col = col
    boat.row = row
    const votes = new Map()
    let best = 0
    boat.step = boat.trail.at(-1)
    for (const step of boat.trail) {
      if (step.from !== key) continue
      const dir = step.col + ',' + step.row
      const count = (votes.get(dir) || 0) + 1
      votes.set(dir, count)
      if (count >= best) {
        best = count
        boat.step = step
      }
    }
  }
  return {
    x: Math.max(0, Math.min(boat.world.width, shark.x + TILE * Math.sign(boat.step?.col || 0))),
    y: Math.max(0, Math.min(boat.world.height, shark.y + TILE * Math.sign(boat.step?.row || 0))),
  }
}

export function advanceBoat(boat, shark, seconds, fish = []) {
  const next = forecast(boat, shark)
  const dx = next.x - boat.x
  const dy = next.y - boat.y
  const distance = Math.hypot(dx, dy)
  if (distance > 1) {
    const fraction = Math.min(1, seconds * (165 + 5 * boat.tier) / distance)
    boat.x += dx * fraction
    boat.y += dy * fraction
    boat.angle = Math.atan2(dy, dx)
  }
  const attack = boat.attack
  if (attack) {
    attack.remaining -= seconds
    const sx = shark.x - attack.x
    const sy = shark.y - attack.y
    if (attack.kind === 'bait') {
      // Nearby fish converge on the lure, tempting the player into its ring.
      for (const f of fish) {
        const dx = attack.x - f.x
        const dy = attack.y - f.y
        const d = Math.hypot(dx, dy)
        if (d > 0 && d < 135) {
          const pull = Math.min(1, seconds * 95 / d)
          f.x += dx * pull
          f.y += dy * pull
        }
      }
      if (attack.remaining <= 3 && Math.hypot(sx, sy) <= 20) return true
    }
    if (attack.remaining > 0) return false
    const radius = Math.hypot(sx, sy)
    const captured = attack.kind === 'wake' ? radius >= 28 && radius <= 57
      : attack.kind === 'cross' ? Math.min(Math.abs(sx), Math.abs(sy)) <= 9 && Math.max(Math.abs(sx), Math.abs(sy)) <= 67
      : attack.kind === 'net' ? Math.hypot(sx, sy) <= NET_RADIUS
      : attack.kind === 'spear' && Math.abs(attack.vertical ? sx : sy) <= 10 &&
        Math.abs(attack.vertical ? sy : sx) <= 82
    boat.attack = null
    boat.cooldown = 2.4 - .09 * boat.tier
    return captured
  }
  boat.cooldown -= seconds
  if (boat.cooldown <= 0 && distance < 200) {
    const nearbyFish = fish.some(f => Math.hypot(f.x - next.x, f.y - next.y) < 135)
    const choices = boat.step ? ['spear', 'net'] : ['net', 'spear']
    if (nearbyFish) choices.unshift('bait')
    let kind = choices.find(k => k !== boat.lastAttack && k !== boat.previousAttack)
      || choices.find(k => k !== boat.lastAttack)
    boat.casts++
    if (boat.tier >= 3 && boat.casts % 3 === 0) kind = 'wake'
    if (boat.tier >= 6 && boat.casts % 4 === 0) kind = 'cross'
    boat.previousAttack = boat.lastAttack
    boat.lastAttack = kind
    boat.attack = { ...next, kind, vertical: Math.abs(boat.step?.row || 0) > Math.abs(boat.step?.col || 0),
      remaining: kind === 'bait' ? 4 : WARNING_SECONDS }
  }
  return false
}

export function drawBoat(ctx, boat, camera) {
  ctx.save()
  ctx.translate(-camera.x, -camera.y)
  if (boat.attack?.kind === 'wake' || boat.attack?.kind === 'cross') {
    const a = boat.attack
    ctx.save()
    ctx.translate(a.x, a.y)
    ctx.fillStyle = 'rgba(245,161,111,.36)'
    ctx.strokeStyle = '#ffc295'
    if (a.kind === 'wake') {
      ctx.beginPath()
      ctx.arc(0,0,57,0,2*Math.PI)
      ctx.moveTo(28,0)
      ctx.arc(0,0,28,0,2*Math.PI,true)
      ctx.fill('evenodd')
      ctx.stroke()
    } else {
      ctx.fillRect(-67,-9,134,18)
      ctx.fillRect(-9,-67,18,134)
      ctx.strokeRect(-67,-9,134,18)
      ctx.strokeRect(-9,-67,18,134)
    }
    ctx.restore()
  }
  if (boat.attack?.kind === 'net') {
    const { x, y, remaining } = boat.attack
    ctx.save()
    ctx.translate(x, y)
    ctx.beginPath()
    ctx.arc(0, 0, NET_RADIUS, 0, 2 * Math.PI)
    ctx.fillStyle = 'rgba(255,154,87,.16)'
    ctx.fill()
    ctx.strokeStyle = '#ffb174'
    ctx.lineWidth = 2
    ctx.stroke()
    ctx.clip()
    ctx.rotate(.6)
    ctx.lineWidth = .7
    ctx.beginPath()
    for (let k = -40; k <= 40; k += 9) {
      ctx.moveTo(k,-40); ctx.lineTo(k,40)
      ctx.moveTo(-40,k); ctx.lineTo(40,k)
    }
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(0,0,NET_RADIUS * remaining / WARNING_SECONDS,0,Math.PI * 2)
    ctx.lineWidth = 2
    ctx.stroke()
    ctx.restore()
  }
  if (boat.attack?.kind === 'spear') {
    const a = boat.attack
    ctx.save()
    ctx.translate(a.x, a.y)
    if (a.vertical) ctx.rotate(Math.PI / 2)
    ctx.fillStyle = 'rgba(255,103,124,.28)'
    ctx.fillRect(-82,-10,164,20)
    ctx.strokeStyle = '#ff98a4'
    ctx.strokeRect(-82,-10,164,20)
    const tip = 80 - 150 * a.remaining / WARNING_SECONDS
    ctx.beginPath()
    ctx.moveTo(tip - 16, 0)
    ctx.lineTo(tip, 0)
    ctx.lineTo(tip - 6, -4)
    ctx.moveTo(tip, 0)
    ctx.lineTo(tip - 6, 4)
    ctx.stroke()
    ctx.restore()
  }
  if (boat.attack?.kind === 'bait') {
    const a = boat.attack
    ctx.save()
    ctx.translate(a.x,a.y)
    ctx.beginPath()
    ctx.arc(0,0,20,0,2*Math.PI)
    ctx.fillStyle = 'rgba(210,146,244,.22)'
    ctx.fill()
    ctx.strokeStyle = a.remaining > 3 ? '#cfb7ed' : '#ff96cf'
    ctx.stroke()
    ctx.fillStyle = '#f4c4ea'
    ctx.rotate(Math.PI / 4)
    ctx.fillRect(-4,-4,8,8)
    ctx.restore()
  }
  ctx.translate(boat.x, boat.y)
  ctx.rotate(boat.angle)
  ctx.strokeStyle = 'rgba(170,223,222,.5)'
  ctx.lineWidth = 2
  for (const side of [-1, 1]) {
    ctx.beginPath()
    ctx.moveTo(-8, side * 9)
    ctx.quadraticCurveTo(-22, side * 12, -40, side * 16)
    ctx.stroke()
  }
  ctx.beginPath()
  ctx.moveTo(27,0)
  ctx.quadraticCurveTo(15,-14,-23,-10)
  ctx.lineTo(-23,10)
  ctx.quadraticCurveTo(15,14,27,0)
  ctx.fillStyle = '#bc744d'
  ctx.fill()
  ctx.strokeStyle = '#f0d8af'
  ctx.stroke()
  ctx.fillStyle = '#f4dab2'
  ctx.fillRect(-5,-7,17,14)
  ctx.fillStyle = '#37596a'
  ctx.fillRect(5,-6,5,12)
  ctx.fillRect(-26,-4,6,8)
  ctx.restore()
}
