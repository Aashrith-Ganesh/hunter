import { useEffect, useRef, useState } from 'react'
import { SHARKS } from '../game/sharks.js'
import { fishEffects } from '../game/schoolDefense.js'
import { sharkMesh, renderModel } from '../game/sharkModel.js'

const species = Object.keys(SHARKS)
export default function SharkDock({ fleet, onSelect, onClose }) {
  const [index, setIndex] = useState(() => species.indexOf(fleet.selected))
  const ref = useRef(null)
  const id = species[index], shark = SHARKS[id]
  const owned = fleet.owned.includes(id), selected = fleet.selected === id
  useEffect(() => {
    const ctx = ref.current.getContext('2d'), mesh = sharkMesh(id)
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    let frame
    const rotate = time => {
      renderModel(ctx, mesh, reduce ? .4 : .4 + time * .00055)
      if (!reduce) frame = requestAnimationFrame(rotate)
    }
    rotate(0)
    return () => cancelAnimationFrame(frame)
  }, [id])
  return <dialog open aria-label="Shark dock" className="shark-dock">
    <div className="dock-inner">
      <header><h2>Shark dock</h2><button autoFocus onClick={onClose}>Back</button></header>
      <p className="dock-wallet">{fleet.coins} coins <span>· 1 coin per 5 catches in a hunt</span></p>
      <article className="dock-specimen" style={{'--species':shark.color}}>
        <div className="dock-turntable">
          <button aria-label="Previous shark" onClick={()=>setIndex((index+species.length-1)%species.length)}>‹</button>
          <canvas ref={ref} width="720" height="260" role="img" aria-label={shark.name+' 3D model'} />
          <button aria-label="Next shark" onClick={()=>setIndex((index+1)%species.length)}>›</button>
        </div>
        <section aria-live="polite"><small>Tier {index + 1} / {species.length}</small><h3>{shark.name}</h3><p>{shark.perk}</p>
          <h4>{shark.ability}</h4><p>{shark.effect}</p>
          <h4>Fish defenses</h4><p>{fishEffects(shark.tier, false).join(' · ')} · pursuit illusions</p>
          <h4>Pursuit boat</h4><p>{['Nets, spear lanes, bait', shark.tier >= 3 && 'wake rings', shark.tier >= 6 && 'crossing lanes'].filter(Boolean).join(' · ')}. {shark.tier > 0 && `Chase +${Math.round(shark.tier*5/165*100)}%; recasts in ${(2.4-.09*shark.tier).toFixed(1)}s.`}</p></section>
        <button disabled={selected || (!owned && fleet.coins < shark.price)} onClick={()=>onSelect(id)}>
          {selected ? 'Equipped' : owned ? 'Equip' : 'Unlock · '+shark.price+' coins'}
        </button>
      </article>
    </div>
  </dialog>
}
