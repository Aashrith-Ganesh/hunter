import { theme } from '../constants/theme.js'
import { GAME_DURATION, LOW_TIME_THRESHOLD } from '../constants/boids.js'
import { formatTime } from '../utils/time.js'

export default function HUD({ score, timeLeft, difficulty, onPause, shark, power, activate, tiger, abilitySide }) {
  const clockColor = timeLeft <= LOW_TIME_THRESHOLD ? theme.hud.timerLow : theme.accent

  return (
    <div className="hunt-hud pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between select-none">
      <div className="hunt-readout">
        <span className="hunt-label">Catch · {difficulty}</span>
        <strong className="block text-2xl leading-tight tabular-nums">{score}</strong>
      </div>
      <button type="button" className={`hunt-readout pointer-events-auto ability-control ${abilitySide ? "ability-mobile ability-" + abilitySide : ""}`} onPointerDown={e => {
          if (e.pointerType === 'touch' || e.pointerType === 'pen') {
            e.preventDefault()
            activate()
          }
        }} onClick={activate} disabled={power.cooldown > 0}>
        <span className="hunt-label">{power.active ? 'Active' : power.cooldown ? power.cooldown + 's' : 'Ready · tap / space'}</span>
        {shark.ability}
        {tiger && <small>Bloodthirst +{power.stacks * 5}%</small>}
      </button>
      <div className="flex items-start gap-2">
        <div className="hunt-readout relative overflow-hidden">
          <span className="hunt-label">Time left</span>
          <strong className="block text-2xl leading-tight tabular-nums" style={{ color: clockColor }}>
            {formatTime(timeLeft)}
          </strong>
          <span aria-hidden="true" className="hunt-clock-track">
            <span className="block h-full origin-left" style={{
              background: clockColor,
              transform: `scaleX(${timeLeft / GAME_DURATION})`,
            }} />
          </span>
        </div>
        <button type="button" aria-label="Pause game" onClick={onPause}
          className="hunt-pause pointer-events-auto flex items-center justify-center gap-1">
          <span aria-hidden="true" /><span aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}
