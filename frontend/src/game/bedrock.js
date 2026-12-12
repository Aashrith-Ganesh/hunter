// Build a world-space relief map once. The distance between the two nearest
// warped rock-cell boundaries controls cliff depth, shadow and exposed strata.
export function createBedrock(world) {
  const canvas = document.createElement('canvas')
  const scale = Math.min(.85, 1450 / Math.max(world.width, world.height))
  canvas.width = Math.max(1, Math.ceil(world.width * scale))
  canvas.height = Math.max(1, Math.ceil(world.height * scale))
  const ctx = canvas.getContext('2d')
  const pixels = ctx?.createImageData(canvas.width, canvas.height)
  if (!pixels?.data) return null
  const seeds = []
  let seed = 28437
  function rand() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  for (let j = -1; j <= 4; j++) {
    for (let i = -1; i <= 5; i++) {
      seeds.push({ x: (i + rand() * .8) / 5, y: (j + rand() * .8) / 4, tint: rand() })
    }
  }
  const w = canvas.width, h = canvas.height
  const cracks = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = x / w, v = y / h
      const a = u + .016 * Math.sin(v * 35 + u * 16) + .003 * Math.sin(v * 114)
      const b = v + .016 * Math.sin(u * 51 - v * 7)
      let d1 = Infinity, d2 = Infinity, rock
      for (const s of seeds) {
        const d = (a - s.x) ** 2 + ((b - s.y) * .77) ** 2
        if (d < d1) { d2 = d1; d1 = d; rock = s }
        else if (d < d2) d2 = d
      }
      const gap = Math.sqrt(d2) - Math.sqrt(d1)
      const index = y * w + x
      cracks[index] = gap < .009
      const depth = Math.min(1, Math.max(0, (gap - .004) / .026))
      const face = (rock.x - a) + (rock.y - b) > 0 ? 1 : -.55
      const ledge = depth < 1 ? face * (5 + Math.floor(depth * 5) * 2) : 0
      const grain = (rand() - .5) * 6 + 2 * Math.sin(480 * b + 20 * Math.sin(19 * a))
      const light = depth * (17 + rock.tint * 12) + ledge + grain
      const p = index * 4
      pixels.data[p] = 7 + light * .86
      pixels.data[p+1] = 22 + light * 1.23
      pixels.data[p+2] = 34 + light
      pixels.data[p+3] = 255
    }
  }
  ctx.putImageData(pixels, 0, 0)
  return { canvas, world, cracks }
}

export function inCrevice(bed, fish) {
  if (!bed) return false
  const { width, height } = bed.canvas
  const x = Math.min(width - 1, Math.max(0, Math.floor(fish.x / bed.world.width * width)))
  const y = Math.min(height - 1, Math.max(0, Math.floor(fish.y / bed.world.height * height)))
  return !!bed.cracks[y * width + x]
}
