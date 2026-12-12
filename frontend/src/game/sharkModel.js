import { SHARKS } from './sharks.js'

// Ring mesh in model space (nose, height, width), with separate fin faces.
export function sharkMesh(id) {
  const hammer = id === 'hammer', tiger = id === 'tiger'
  const rings = [[-68,2,2],[-49,4,4],[-22,9,9],[4,tiger?17:13,tiger?16:12],[29,12,12],
    [46,7,hammer?23:7],[55,hammer?4:1,hammer?22:1]]
  const sides = 12, faces = [], hue = SHARKS[id].hue
  const point = ([x,h,w], j) => [x,h*Math.cos(j*2*Math.PI/sides),w*Math.sin(j*2*Math.PI/sides)]
  const add = (vertices,light) => faces.push({vertices: vertices.map(([x,y,z]) => [
    id === 'thresher' && x < -70 ? x - 8 : x,
    id === 'thresher' && x < -70 && y > 0 ? y * 1.6 : y * (['bull','white'].includes(id) ? 1.22 : 1),
    z * (id === 'blue' ? .75 : id === 'oceanic' ? 1.2 : 1),
  ]), color:'hsl('+hue+' 28% '+light+'%)'})
  for (let i=1;i<rings.length;i++) {
    for (let j=0;j<sides;j++) {
      const height = Math.cos((j+.5)*2*Math.PI/sides)
      const light = height < -.3 ? 76 : 49 + height*9 - (tiger && i%2===0 ? 12 : 0)
      add([point(rings[i-1],j),point(rings[i],j),point(rings[i],j+1),point(rings[i-1],j+1)],light)
    }
  }
  add(Array.from({length:sides},(_,j)=>point(rings.at(-1),j)),46)
  for (const side of [-1,1]) {
    add([[10,1,side*9],[-20,-5,side*35],[-10,0,side*9]],48)
    add([[37,4,side*(hammer?16:9)],[41,4,side*(hammer?19:8)],[39,7,side*(hammer?18:9)]],13)
  }
  add([[8,10,0],[-7,34,0],[-15,9,0]],48)
  add([[-61,2,0],[-84,28,0],[-74,6,0],[-66,0,0],[-80,-19,0],[-61,-2,0]],51)
  return faces
}
export function renderModel(ctx, mesh, angle) {
  ctx.clearRect(0,0,720,260)
  const c = Math.cos(angle), s = Math.sin(angle)
  const project = ([x,y,z]) => {
    const d = x*s+z*c
    return [365+(x*c-z*s)*3.4,135-(y*.94-d*.34)*3.4,d*.94+y*.34]
  }
  const faces = mesh.map(f => {
    const pts = f.vertices.map(project)
    return {pts,color:f.color,depth:pts.reduce((n,p)=>n+p[2],0)/pts.length}
  })
  faces.sort((a,b)=>a.depth-b.depth)
  for (const {pts,color} of faces) {
    ctx.beginPath()
    ctx.moveTo(pts[0][0],pts[0][1])
    for(const [x,y] of pts.slice(1)) ctx.lineTo(x,y)
    ctx.closePath()
    ctx.fillStyle = color
    ctx.fill()
  }
}
