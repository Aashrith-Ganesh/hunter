// Elliptical ledges in world coordinates. Fish can swim under the overhang.
export function createReefs(world) {
  const scale = Math.min(1.4, world.width / 650, world.height / 430)
  return [[.18,.32,46], [.48,.16,38], [.73,.49,52], [.34,.72,49], [.86,.84,35]].map(
    ([x,y,r]) => ({ x: x * world.width, y: y * world.height, rx: r * scale, ry: r * scale * .55 })
  )
}

export function underLedge(fish, reef) {
  return ((fish.x - reef.x) / reef.rx) ** 2 + ((fish.y - reef.y) / reef.ry) ** 2 <= 1
}

// Long sand ripples follow the shelves. Draw them below all swimming entities.
export function drawSeabed(ctx, reefs, camera) {
  for (const [i, reef] of reefs.entries()) {
    ctx.save()
    ctx.translate(reef.x - camera.x, reef.y - camera.y)
    ctx.scale(reef.rx, reef.ry)
    ctx.rotate((i % 3 - 1) * .16)
    ctx.lineWidth = .035
    for (let band = 0; band < 9; band++) {
      const y = (band - 4) * .52
      const x = -2.2 + .42 * Math.sin(i + band)
      ctx.strokeStyle = band % 2 ? '#163340' : '#122c3a'
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.bezierCurveTo(x + 1, y - .65, .6, y + .56, 2.3 - .3 * Math.cos(band), y - .07)
      ctx.stroke()
    }
    ctx.restore()
  }
}

// Profiles of fractured sandstone, drawn from the trench floor up to each lip.
const shelves = [
  ['#102330', [-1.16,-.18, -.73,-.89, .17,-1.12, .85,-.73, 1.13,-.12, .87,.81, .19,1.09, -.75,.78]],
  ['#1d4149', [-1.05,-.19, -.72,-.81, .15,-1, .8,-.7, 1,-.12, .75,.25, .12,.09, -.45,.42]],
  ['#507372', [-1.05,-.28, -.7,-.84, .15,-1, .8,-.7, .95,-.27, .61,-.08, .05,-.26, -.46,.11]],
  ['#759189', [-.9,-.42, -.66,-.83, .15,-1, .52,-.82, -.04,-.78, -.53,-.62]],
  ['#294e55', [-.93,.22, -.51,.52, .07,.21, .63,.4, 1.03,.03, .87,.72, .26,1, -.64,.85]],
  ['#456964', [-.93,.22, -.52,.41, .09,.11, .64,.28, 1.03,.03, .78,.46, .2,.62, -.53,.74]],
  ['#71918a', [-.54,.41, .09,.11, .64,.28, .89,.13, .63,.38, .1,.24]],
]

export function drawReefs(ctx, reefs, camera) {
  for (const [i, reef] of reefs.entries()) {
    ctx.save()
    ctx.translate(reef.x - camera.x, reef.y - camera.y)
    ctx.scale(reef.rx * (i % 2 ? -1 : 1), reef.ry)
    for (const [color, points] of shelves) {
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.moveTo(points[0], points[1])
      for (let j = 2; j < points.length; j += 2) ctx.lineTo(points[j], points[j + 1])
      ctx.closePath()
      ctx.fill()
    }
    // Clusters of branching sea fans, anchored along the back of the ledge.
    ctx.lineCap = 'round'
    for (let stem = 0; stem < 5; stem++) {
      const x = -.64 + stem * .29
      const tip = -.72 - .48 * Math.sin(i + stem) ** 2
      ctx.strokeStyle = ['#d78672','#67b9a2','#ccaa78'][i % 3]
      ctx.lineWidth = .055
      ctx.beginPath()
      ctx.moveTo(x, -.24)
      ctx.lineTo(x + .04, tip)
      ctx.moveTo(x + .02, -.57)
      ctx.lineTo(x - .12, -.75)
      ctx.lineTo(x - .14, -.92)
      ctx.moveTo(x + .03, tip + .24)
      ctx.lineTo(x + .15, tip + .05)
      ctx.stroke()
    }
    ctx.restore()
  }
}
