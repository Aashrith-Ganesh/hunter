// App.jsx — screen router + game orchestrator.
//
// Screen states: start -> playing -> paused -> end. The <canvas> is always
// mounted (behind the UI) so input listeners and its 2D context persist across
// state changes; React screens render as overlays on top of it.
//
// The game loop (onFrameUpdate/onFrameDraw) runs entirely on refs and the
// canvas — it never calls setState except on meaningful events (catch -> score,
// each whole second -> timer). This is the React/Canvas boundary from SPEC.md.

import { useCallback, useEffect, useRef, useState } from 'react'

import { defend, defenseState, replenish } from './game/schoolDefense.js'
import SharkDock from './components/SharkDock.jsx'
import { SHARKS, readFleet, storeFleet, equip, sharkRound, trackPass, useAbility, pullFish } from './game/sharks.js'
import StartScreen from './components/StartScreen.jsx'
import AttractBackground from './components/AttractBackground.jsx'
import EndScreen from './components/EndScreen.jsx'
import { LeaderboardOverlay } from './components/Leaderboard.jsx'
import PauseScreen from './components/PauseScreen.jsx'
import Tutorial from './components/Tutorial.jsx'
import { Settings } from './components/Settings.jsx'
import { RotationToast } from './components/RotationToast.jsx'
import ScreensaverLayer from './components/ScreensaverLayer.jsx'
import { sector, readMemory, learnRound } from './game/adaptation.js'
import { createBedrock } from './game/bedrock.js'
import { JOYSTICK_RADIUS, JOYSTICK_KNOB_RADIUS } from './constants/boids.js'
import { createBoat, advanceBoat, drawBoat, forecast } from './game/boat.js'
import { drawSeabed, createReefs, drawReefs } from './game/reef.js'
import HUD from './components/HUD.jsx'
import Minimap from './components/Minimap.jsx'

import { useBoids } from './hooks/useBoids.js'
import { useInput } from './hooks/useInput.js'
import { useFullscreen } from './hooks/useFullscreen.js'
import { useGameLoop } from './hooks/useGameLoop.js'
import { useSound } from './hooks/useSound.js'
import { useWakeLock } from './hooks/useWakeLock.js'
import { isTouchDevice } from './utils/platform.js'

import { updateCamera, worldToScreen } from './game/camera.js'
import { drawBackground, drawFish, drawSchool, drawShark, drawMinimap } from './game/renderer.js'
import { spawnParticles, updateParticlesInPlace, drawParticles } from './game/particles.js'
import { stepPredatorInto, resolveCatches } from './game/predator.js'
import { isNewPersonalBest } from './utils/personalBest.js'
import { catchPoints } from './utils/scoring.js'
import { theme } from './constants/theme.js'
import {
  FISH_COUNT,
  WORLD_WIDTH_MULTIPLIER,
  WORLD_HEIGHT_MULTIPLIER,
  GAME_DURATION,
  SHARK_SPEED,
  DIFFICULTY_SETTINGS,
  DEFAULT_DIFFICULTY,
  SHAKE_FRAMES,
  SHAKE_OFFSET,
  MINIMAP_VIEWPORT_FRACTION,
  GRACE_PERIOD,
  MAX_DEVICE_PIXEL_RATIO,
} from './constants/boids.js'

const DIFFICULTY_KEY = 'hunter_difficulty'
const TUTORIAL_KEY = 'hunter_tutorial_seen'

export default function App() {
  const [screen, setScreen] = useState('start') // start | playing | paused | end
  // First-play tutorial overlay (shown over the start screen). Auto-shows once
  // on first visit; re-triggerable via the start screen's "How to play" link.
  const [showTutorial, setShowTutorial] = useState(
    () => localStorage.getItem(TUTORIAL_KEY) !== 'true',
  )
  const [showSettings, setShowSettings] = useState(false)
  const [showLeaderboard, setShowLeaderboard] = useState(false)
  // Screensaver mode: start screen with every control hidden, fullscreen where
  // available. An explicit flag set only by its button, NOT derived from
  // document.fullscreenElement: quitGame() calls exit() un-awaited, so deriving
  // it would flash the start screen UI-less on return from a round (and leave
  // it stuck that way if the exit were refused). LEARNINGS.md 4.6.
  const [screensaver, setScreensaver] = useState(false)
  const stateRef = useRef('start')
  const setGameState = useCallback((s) => {
    stateRef.current = s
    setScreen(s)
    setScreensaver(false) // a mode of the start screen; never survives leaving it
  }, [])

  // Difficulty scales fish flee behavior (not shark speed). Persisted; the flee
  // settings are locked into fleeSettingsRef at game start so they can't change
  // mid-game.
  const [difficulty, setDifficulty] = useState(() => {
    const stored = localStorage.getItem(DIFFICULTY_KEY)
    return stored && DIFFICULTY_SETTINGS[stored] ? stored : DEFAULT_DIFFICULTY
  })
  const selectDifficulty = useCallback((d) => {
    if (!DIFFICULTY_SETTINGS[d]) return
    setDifficulty(d)
    localStorage.setItem(DIFFICULTY_KEY, d)
  }, [])
  const fleeSettingsRef = useRef(DIFFICULTY_SETTINGS[DEFAULT_DIFFICULTY])
  // Round's difficulty, locked at game start — same reasoning as
  // fleeSettingsRef, and required for the same structural reason (Session 22
  // Bug 1): onFrameUpdate is memoized once for the component's whole
  // lifetime (movePredator/tickBoids never change identity), so endGame —
  // called from inside it — closes over whichever `difficulty` existed on
  // the FIRST render, forever. Reading difficultyRef.current instead (set
  // fresh in startGame, which DOES track live difficulty via its own deps)
  // avoids that stale-closure read entirely, rather than trying to widen
  // onFrameUpdate's deps and fight its memoization.
  const difficultyRef = useRef(difficulty)
  // Glow on fleeing fish is permanent (Session 15 removed the toggle) — the
  // renderer applies it unconditionally, so there's no glow state here.

  // Canvas + minimap elements
  const canvasRef = useRef(null)
  const minimapRef = useRef(null)
  const cameraRef = useRef(null)
  const [minimapSize, setMinimapSize] = useState({ width: 0, height: 0 })
  const dprRef = useRef(1) // devicePixelRatio — HiDPI backing-store scale
  const viewportRef = useRef({ width: 0, height: 0 }) // viewport in CSS pixels

  // Simulation state (refs). `tickBoids` advances the school one frame using
  // the current predator (already updated by movePredator each frame).
  const { fishRef, predatorRef, worldRef, init, update: tickBoids } = useBoids()

  // Game refs that must not trigger re-renders each frame
  const scoreRef = useRef(0)
  const catchCountRef = useRef(0)
  const [pursuit, setPursuit] = useState(false)
  const routeRef = useRef(null)
  const bedRef = useRef(null)
  const memoryRef = useRef(null)
  const catchesRef = useRef(null)
  const [stickSide, setStickSide] = useState(() => localStorage.getItem('hunter_stick_side') === 'right' ? 'right' : 'left')
  const [fleet, setFleet] = useState(readFleet)
  const [dock, setDock] = useState(false)
  const defenseRef = useRef(defenseState('hammer'))
  const refillRef = useRef(0)
  const roundRef = useRef(sharkRound('hammer'))
  const [power, setPower] = useState({ cooldown: 0, active: false, stacks: 0 })
  const syncPower = () => {
    const r = roundRef.current
    const next = { cooldown: Math.ceil(r.cooldown), active: r.active > 0, stacks: r.stacks }
    setPower(p => p.cooldown === next.cooldown && p.active === next.active && p.stacks === next.stacks ? p : next)
  }
  function activate() {
    if (stateRef.current !== 'playing') return
    useAbility(roundRef.current)
    syncPower()
  }
  const boatRef = useRef(null)
  const reefsRef = useRef([])
  const timeLeftRef = useRef(GAME_DURATION)
  const lastSecondRef = useRef(GAME_DURATION)
  const particlesRef = useRef([])
  const shakeRef = useRef(0)
  // Catches are disabled during a brief grace period at game start (Fix 3).
  const graceRef = useRef(true)
  const graceTimerRef = useRef(null)

  // HUD display state (synced only on events)
  const [displayScore, setDisplayScore] = useState(0)
  const [displayTime, setDisplayTime] = useState(GAME_DURATION)

  // End-screen data
  const [endData, setEndData] = useState({ score: 0, personalBest: 0, isNewPB: false })

  // Input + fullscreen
  const { inputPosRef, joystickRef, baseCenter } = useInput(canvasRef, cameraRef, stickSide)
  const handleFullscreenExit = useCallback(() => {
    // System/back-gesture fullscreen exit during play -> pause.
    if (stateRef.current === 'playing') pauseGame()
    // Esc / back gesture while in the screensaver -> leave the mode too. In real
    // fullscreen the browser consumes Esc itself, so this event is the signal.
    setScreensaver(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const { enter, exit, isFullscreen } = useFullscreen(handleFullscreenExit)

  // Screensaver entry. Fullscreen WITHOUT the landscape lock, so a portrait
  // phone can still be a screensaver. The flag is set first and regardless of
  // whether fullscreen is granted: where it isn't (iPhone Safari has no
  // Fullscreen API; desktop may refuse), the mode still hides the UI and the
  // keydown-Esc / tap-to-exit paths below are the way out. enter() is called
  // synchronously so requestFullscreen stays inside the click's user gesture.
  const enterScreensaver = useCallback(async () => {
    setScreensaver(true)
    await enter({ lockOrientation: false })
  }, [enter])
  const exitScreensaver = useCallback(() => {
    setScreensaver(false)
    exit()
  }, [exit])
  // Keep a phone's screen on while it's a screensaver. Touch devices only: on
  // desktop it would hold the monitor on and suppress the OS idle lock for as
  // long as the mode is left running.
  useWakeLock(screensaver && isTouchDevice())

  // Sound (HTML5 Audio). Kept in a ref so the rAF loop can trigger SFX without
  // re-subscribing; the lifecycle handlers use it too.
  const sound = useSound()
  const soundRef = useRef(sound)
  soundRef.current = sound

  // Size the main canvas backing store for HiDPI: CSS pixels * devicePixelRatio.
  // The 2D context is scaled (in onFrameDraw) so all drawing + game coordinates
  // stay in CSS pixels. Re-run on init and on any resize / fullscreen change.
  // DPR is clamped (ROADMAP.md O8) — the art is flat fills, not fine detail,
  // so a DPR above MAX_DEVICE_PIXEL_RATIO buys negligible visual quality for
  // a large pixel-count cost on high-DPR phones.
  const sizeCanvas = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DEVICE_PIXEL_RATIO)
    const cssW = canvas.offsetWidth || window.innerWidth
    const cssH = canvas.offsetHeight || window.innerHeight
    canvas.width = Math.round(cssW * dpr)
    canvas.height = Math.round(cssH * dpr)
    dprRef.current = dpr
    viewportRef.current = { width: cssW, height: cssH }
  }, [])

  // --- Predator movement -----------------------------------------------------
  // Math lives in game/predator.js (extracted Session 18 for unit testing) —
  // this is just ref glue, identical to the previous inline implementation.
  // Mutates predatorRef.current in place (ROADMAP.md O11) instead of
  // allocating a new object every frame; safe because nothing reads a
  // pre-move snapshot of the predator later in the same tick (tickBoids runs
  // AFTER this and is meant to see the post-move position, exactly as
  // before, when this replaced predatorRef.current outright).
  const movePredator = useCallback((dt) => {
    stepPredatorInto(predatorRef.current, predatorRef.current, inputPosRef.current, worldRef.current, dt * (SHARKS[roundRef.current.id].speed + roundRef.current.stacks * .05))
  }, [predatorRef, worldRef, inputPosRef])

  // --- Per-frame update ------------------------------------------------------
  // dt = frame-normalized delta (motion), dtSeconds = wall-clock (timer).
  const onFrameUpdate = useCallback((dt, dtSeconds) => {
    const r = roundRef.current
    const previousCooldown = Math.ceil(r.cooldown)
    const wasActive = r.active > 0
    r.cooldown = Math.max(0, r.cooldown - dtSeconds)
    r.active = Math.max(0, r.active - dtSeconds)
    if (Math.ceil(r.cooldown) !== previousCooldown || wasActive !== (r.active > 0)) syncPower()
    const defense = defenseRef.current
    defend(defense, fishRef.current, predatorRef.current, boatRef.current, dtSeconds)
    const action = r.active > 0 ? SHARKS[r.id].action : ''
    const effect = defense.remaining > 0 && !(action === 'guard' && defense.kind !== 'boost') ? defense.kind : ''
    movePredator(dt * (effect === 'stun' ? 0 : effect === 'slow' ? .72 : action === 'dash' ? 1.35 : 1))
    if (!boatRef.current) forecast(routeRef.current, predatorRef.current)
    if (boatRef.current && action !== 'shock' && advanceBoat(boatRef.current, predatorRef.current, dtSeconds, fishRef.current)) {
      endGame(boatRef.current.lastAttack)
      return
    }
    const schoolPace = (1 + defense.tier * .10) * (effect === 'boost' ? 1.4 : 1)
    tickBoids(dt * schoolPace * (action === 'slow' || action === 'shock' ? .82 : 1), fleeSettingsRef.current.FLEE_WEIGHT * (1 + .10 * defense.tier), fleeSettingsRef.current.FLEE_RADIUS * (1 + .08 * defense.tier), memoryRef.current.danger)

    if (action === 'pull') pullFish(fishRef.current, predatorRef.current, dtSeconds)
    cameraRef.current = updateCamera(predatorRef.current, worldRef.current, viewportRef.current)

    // Catch detection (disabled during the spawn grace period — Fix 3).
    // Math lives in game/predator.js (extracted Session 18 for unit testing).
    if (!graceRef.current) {
      const { survivors, caught } = resolveCatches(fishRef.current, predatorRef.current, reefsRef.current, bedRef.current)
      const stacks = r.stacks
      trackPass(r, predatorRef.current, survivors, caught.length)
      if (stacks !== r.stacks) syncPower()
      if (caught.length > 0) {
        const coins = Math.floor((catchCountRef.current + caught.length) / 5) - Math.floor(catchCountRef.current / 5)
        catchCountRef.current += caught.length
        if (coins) {
          const wallet = readFleet()
          setFleet(storeFleet({ ...wallet, coins: wallet.coins + coins }))
        }
        for (const f of caught) {
          catchesRef.current[sector(f, worldRef.current)]++
          particlesRef.current = particlesRef.current.concat(spawnParticles(f.x, f.y))
        }
        const ptsPerCatch = catchPoints(
          difficultyRef.current,
          GAME_DURATION - timeLeftRef.current,
          memoryRef.current?.rounds ?? 0,
        )
        scoreRef.current += caught.length * ptsPerCatch
        fishRef.current = survivors
        shakeRef.current = SHAKE_FRAMES
        soundRef.current.playCatch() // after grace (catch block is grace-gated)
        setDisplayScore(scoreRef.current) // event-driven state sync
      }
    }

    // Mutates + compacts particlesRef.current in place (ROADMAP.md O11)
    // instead of allocating a new array and a spread-copied object per
    // particle every frame; each particle's advance only reads its own
    // previous state, so unlike boids there's no snapshot-ordering hazard.
    updateParticlesInPlace(particlesRef.current, dt)

    // Timer uses wall-clock seconds (unchanged). Sync display on second boundaries.
    timeLeftRef.current -= dtSeconds
    const whole = Math.max(0, Math.ceil(timeLeftRef.current))
    if (whole !== lastSecondRef.current) {
      lastSecondRef.current = whole
      setDisplayTime(whole)
      if (whole > 0 && whole % 5 === 0) saveLearning()
    }

    refillRef.current += dtSeconds
    if (refillRef.current >= 1) {
      refillRef.current %= 1
      replenish(fishRef.current, Math.min(FISH_COUNT[difficultyRef.current], fishRef.current.length + 1), predatorRef.current, worldRef.current)
    }
    if (timeLeftRef.current <= 0) {
      endGame()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [movePredator, tickBoids])

  // --- Per-frame draw --------------------------------------------------------
  const onFrameDraw = useCallback(() => {
    const canvas = canvasRef.current
    const cam = cameraRef.current
    if (!canvas || !cam) return
    const ctx = canvas.getContext('2d')
    const dpr = dprRef.current
    const vp = viewportRef.current

    // Base transform carries the HiDPI scale; all drawing below is in CSS pixels.
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, vp.width, vp.height)

    // Background fills the whole viewport first so screen shake never exposes a gap.
    drawBackground(ctx, vp, theme)

    ctx.save()
    if (shakeRef.current > 0) {
      ctx.translate(
        (Math.random() * 2 - 1) * SHAKE_OFFSET,
        (Math.random() * 2 - 1) * SHAKE_OFFSET,
      )
      shakeRef.current -= 1
    }
    const bed = bedRef.current
    if (bed) ctx.drawImage(bed.canvas, -cam.x, -cam.y, bed.world.width, bed.world.height)
    drawSeabed(ctx, reefsRef.current, cam)
    const distortion = !(roundRef.current.active > 0 && SHARKS[roundRef.current.id].action === 'guard') && defenseRef.current.kind === 'distort' && defenseRef.current.remaining > 0
    ctx.save()
    if (distortion) {
      const ripple = Math.sin(12 * defenseRef.current.remaining)
      ctx.transform(1, .009 * ripple, -.012 * ripple, 1, 0, 0)
    }
    drawSchool(ctx, fishRef.current, cam, predatorRef.current, fleeSettingsRef.current.FLEE_RADIUS, bed)
    for (const e of defenseRef.current.echoes) {
      ctx.globalAlpha = .95
      const fleeing = Math.hypot(e.x - predatorRef.current.x, e.y - predatorRef.current.y) < fleeSettingsRef.current.FLEE_RADIUS
      drawFish(ctx, e.x - cam.x, e.y - cam.y, e.angle, fleeing)
      ctx.globalAlpha = 1
    }
    ctx.restore()
    drawReefs(ctx, reefsRef.current, cam)
    const ss = worldToScreen(predatorRef.current.x, predatorRef.current.y, cam)
    if (roundRef.current.active > 0) {
      ctx.beginPath()
      ctx.arc(ss.x, ss.y, SHARKS[roundRef.current.id].action === 'pull' ? 80 : 39, 0, Math.PI * 2)
      ctx.strokeStyle = SHARKS[roundRef.current.id].color
      ctx.lineWidth = 1.5
      ctx.stroke()
    }
    drawShark(ctx, ss.x, ss.y, predatorRef.current.angle, roundRef.current.id)
    drawParticles(ctx, particlesRef.current, cam)
    if (boatRef.current) drawBoat(ctx, boatRef.current, cam)
    ctx.restore()

    if (isTouchDevice()) {
      const center = baseCenter(vp)
      const stick = joystickRef.current
      ctx.save()
      ctx.lineWidth = 2
      for (const [x, y, radius, fill] of [
        [center.x, center.y, JOYSTICK_RADIUS, 'rgba(10,33,47,.58)'],
        [center.x + stick.dx, center.y + stick.dy, JOYSTICK_KNOB_RADIUS, stick.active ? '#6cdae2' : '#52899b'],
      ]) {
        ctx.beginPath()
        ctx.arc(x, y, radius, 0, Math.PI * 2)
        ctx.fillStyle = fill
        ctx.strokeStyle = '#a1d3d6'
        ctx.fill()
        ctx.stroke()
      }
      ctx.restore()
    }

    // Minimap on its own canvas (no shake).
    const mm = minimapRef.current
    if (mm) {
      drawMinimap(mm.getContext('2d'), fishRef.current, predatorRef.current, worldRef.current, theme)
    }
  }, [fishRef, predatorRef, worldRef, stickSide])

  const { start, stop } = useGameLoop(onFrameUpdate, onFrameDraw)

  // --- Game lifecycle --------------------------------------------------------
  const startGame = useCallback(async () => {
    soundRef.current.playAmbient() // unlock audio inside the Play gesture, start ambient

    // Lock the difficulty's fish-flee settings for this game (selector is
    // start-screen only). Shark speed is constant (SHARK_SPEED) in all modes.
    fleeSettingsRef.current = DIFFICULTY_SETTINGS[difficulty]
    // Lock the difficulty itself too — endGame() reads this ref rather than
    // the live `difficulty` state (Bug 1 — see difficultyRef's declaration).
    difficultyRef.current = difficulty

    await enter() // fullscreen + landscape lock (best effort)

    sizeCanvas() // HiDPI backing store + viewportRef (CSS pixels)
    const vp = viewportRef.current

    const world = {
      width: vp.width * WORLD_WIDTH_MULTIPLIER,
      height: vp.height * WORLD_HEIGHT_MULTIPLIER,
    }
    const count = FISH_COUNT[difficulty]
    roundRef.current = sharkRound(readFleet().selected)
    defenseRef.current = defenseState(roundRef.current.id)
    refillRef.current = 0
    syncPower()
    memoryRef.current = readMemory()
    catchesRef.current = Array(16).fill(0)
    if (!bedRef.current || bedRef.current.world.width !== world.width || bedRef.current.world.height !== world.height) {
      bedRef.current = createBedrock(world)
    }
    routeRef.current = createBoat(world, memoryRef.current.trail, defenseRef.current.tier)
    boatRef.current = pursuit ? routeRef.current : null
    reefsRef.current = createReefs(world)
    init(count, world)

    // Minimap sized to ~15% viewport width, proportional to world aspect.
    const mmW = Math.round(vp.width * MINIMAP_VIEWPORT_FRACTION)
    const mmH = Math.round(mmW * (world.height / world.width))
    setMinimapSize({ width: mmW, height: mmH })

    // Reset game refs.
    scoreRef.current = 0
    catchCountRef.current = 0
    timeLeftRef.current = GAME_DURATION
    lastSecondRef.current = GAME_DURATION
    particlesRef.current = []
    shakeRef.current = 0
    inputPosRef.current = { x: world.width / 2, y: world.height / 2 }
    cameraRef.current = updateCamera(predatorRef.current, world, vp)

    // Spawn grace period: disable catches so the school scatters first (Fix 3).
    graceRef.current = true
    clearTimeout(graceTimerRef.current)
    graceTimerRef.current = setTimeout(() => { graceRef.current = false }, GRACE_PERIOD)

    setDisplayScore(0)
    setDisplayTime(GAME_DURATION)
    setGameState('playing')
    start()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enter, init, start, setGameState, sizeCanvas, difficulty, pursuit])

  // Ambient keeps looping seamlessly across start <-> playing <-> paused; only a
  // game-over stops it (endGame). So pause/resume/quit don't touch the ambient.
  function pauseGame() {
    stop()
    setGameState('paused')
  }

  const resumeGame = useCallback(async () => {
    await enter()
    setGameState('playing')
    start()
  }, [enter, start, setGameState])

  const quitGame = useCallback(() => {
    if (stateRef.current === 'paused') saveLearning()
    stop()
    try {
      window.screen?.orientation?.unlock?.()
    } catch {
      // Unlock unavailable — ignore.
    }
    setGameState('start')
  }, [stop, setGameState])

  // Keep the app in fullscreen across all screens on any user gesture
  // (unless the user explicitly clicked an exit button or pressed Escape).
  useEffect(() => {
    const onGesture = (e) => {
      if (document.fullscreenElement) return
      if (e.type === 'keydown' && e.key === 'Escape') return
      const target = e.target instanceof Element ? e.target : null
      if (target?.closest('[aria-label="Exit fullscreen"], [aria-label="Exit screensaver"]')) return
      enter({ lockOrientation: stateRef.current === 'playing' })
    }
    document.addEventListener('click', onGesture)
    document.addEventListener('keydown', onGesture)
    return () => {
      document.removeEventListener('click', onGesture)
      document.removeEventListener('keydown', onGesture)
    }
  }, [enter])

  // Recompute from the immutable round-start profile. Repeated checkpoints
  // replace this round's contribution without counting the same catches twice.
  function saveLearning() {
    if (memoryRef.current) learnRound(memoryRef.current, catchesRef.current, routeRef.current)
  }

  function endGame(captured = false) {
    saveLearning()
    stop()
    try {
      window.screen?.orientation?.unlock?.()
    } catch {
      // Unlock unavailable — ignore.
    }
    soundRef.current.stopAmbient()
    // Per-difficulty PB — modes are incomparable, so each has its own key. The
    // old global hunter_pb is retired (never read or written). Default 0, so a
    // score only counts as a new PB when it beats the matching difficulty's best.
    // Reads difficultyRef, NOT the live `difficulty` state — see its
    // declaration for why (Session 22 Bug 1: endGame is called from a
    // permanently-memoized closure that would otherwise freeze `difficulty`
    // at whatever it was on App's first render).
    const pbKey = `hunter_pb_${boatRef.current ? 'pursuit_' : ''}${difficultyRef.current}`
    const currentPB = parseInt(localStorage.getItem(pbKey) || '0', 10)
    const score = scoreRef.current
    const isNewPB = isNewPersonalBest(score, currentPB)
    if (isNewPB) localStorage.setItem(pbKey, String(score))
    // Game-over tone always; on a new PB, follow it with a congrats sting.
    soundRef.current.playEnd()
    if (isNewPB) setTimeout(() => soundRef.current.playCongrats(), 800)
    setEndData({ captured, score, personalBest: isNewPB ? score : currentPB, isNewPB })
    setGameState('end')
  }

  // Escape pauses on desktop (also covers the case where fullscreen was denied).
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape' && stateRef.current === 'playing') pauseGame()
      if (e.code === 'Space' && stateRef.current === 'playing' && e.target?.tagName !== 'BUTTON') {
        e.preventDefault()
        if (!e.repeat) activate()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Esc leaves screensaver mode. In real fullscreen the browser handles Esc
  // before the page sees it (fullscreenchange above covers that); this listener
  // is for the windowed fallback (fullscreen refused/unavailable), so desktop
  // users are never stranded on a control-less screen.
  useEffect(() => {
    if (!screensaver) return undefined
    const onKey = (e) => {
      if (e.key === 'Escape') exitScreensaver()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [screensaver, exitScreensaver])

  // Pause on visibilitychange, independent of the fullscreen-exit pause above
  // (ROADMAP.md O21/A2). The fullscreen path is the only mobile pause trigger
  // today, and it depends on the back/app-switch gesture firing
  // `fullscreenchange` — true in a browser tab, not guaranteed in a real
  // `standalone` PWA session where the app may already be fullscreen or the
  // gesture may background it directly. visibilitychange fires either way, so
  // this is a second, independent path to the same pauseGame(), not a
  // replacement — whichever fires first wins; the other is then a no-op
  // (pauseGame only acts while stateRef.current === 'playing'). It also
  // shrinks A2's exposure: if the round is paused before a giant frame gap
  // can occur, the dtSeconds clamp (useGameLoop.js) never needs to fire.
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.hidden && stateRef.current === 'playing') pauseGame()
    }
    const checkpoint = () => {
      if (['playing', 'paused'].includes(stateRef.current)) saveLearning()
    }
    const onHidden = () => {
      if (document.hidden) checkpoint()
      onVisibilityChange()
    }
    document.addEventListener('visibilitychange', onHidden)
    window.addEventListener('pagehide', checkpoint)
    return () => {
      document.removeEventListener('visibilitychange', onHidden)
      window.removeEventListener('pagehide', checkpoint)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Re-apply HiDPI sizing when the viewport changes (incl. entering/exiting
  // fullscreen). World dimensions stay fixed (GDD.md) — only the backing store
  // and the CSS-pixel viewport used by the camera are refreshed (Fix 2).
  useEffect(() => {
    const onResize = () => {
      if (stateRef.current === 'playing' || stateRef.current === 'paused') sizeCanvas()
    }
    window.addEventListener('resize', onResize)
    document.addEventListener('fullscreenchange', onResize)
    return () => {
      window.removeEventListener('resize', onResize)
      document.removeEventListener('fullscreenchange', onResize)
    }
  }, [sizeCanvas])

  // Ambient loop on the start screen (and seamlessly onward — playAmbient never
  // restarts a loop that's already running). Fires on every entry to 'start'.
  useEffect(() => {
    if (screen === 'start') soundRef.current.playAmbient()
  }, [screen])

  // Autoplay unlock: browsers block audio before any user gesture, so a fresh
  // page load can't start the ambient on its own. The first interaction anywhere
  // resumes it (idempotent — playAmbient no-ops if already playing or audio off).
  useEffect(() => {
    const unlock = () => soundRef.current.playAmbient()
    window.addEventListener('pointerdown', unlock, { once: true })
    window.addEventListener('keydown', unlock, { once: true })
    return () => {
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
    }
  }, [])

  // Dev-only test hook: expose live game refs for browser verification.
  // Vite replaces import.meta.env.DEV with false in production and strips this.
  useEffect(() => {
    if (import.meta.env.DEV) {
      window.__hunter = {
        stateRef,
        scoreRef,
        timeLeftRef,
        shakeRef,
        predatorRef,
        fishRef,
        worldRef,
        cameraRef,
        inputPosRef,
        joystickRef,
        fleeSettingsRef,
        sharkSpeed: SHARK_SPEED,
      }
    }
  }, [predatorRef, fishRef, worldRef, inputPosRef])

  const isGameView = screen === 'playing' || screen === 'paused'
  // The screensaver button is only offered on the bare start screen.
  const overlayOpen = showLeaderboard || showSettings || showTutorial

  return (
    <div className="relative h-full w-full overflow-hidden">
      {/* Always-mounted game canvas (keeps its 2D context + listeners across
          screens), but hidden whenever we're not actively playing/paused so the
          frozen game never shows behind the start/end/tutorial overlays. The
          body's navy (#0a1628) backs those screens. */}
      <canvas
        ref={canvasRef}
        className="absolute inset-0 block h-full w-full"
        style={{ visibility: isGameView ? 'visible' : 'hidden' }}
      />

      {isGameView && <Minimap raised={isTouchDevice()} left={isTouchDevice() && stickSide === 'right'} ref={minimapRef} width={minimapSize.width} height={minimapSize.height} />}
      {screen === 'playing' && (
        <HUD abilitySide={isTouchDevice() ? (stickSide === 'right' ? 'left' : 'right') : null} score={displayScore} timeLeft={displayTime} difficulty={difficulty} onPause={pauseGame} shark={SHARKS[roundRef.current.id]} power={power} activate={activate} tiger={roundRef.current.id === 'tiger'} />
      )}

      {/* Attract mode — autonomous Boids sim behind the start-screen UI. Mounted
          only on the start screen, so it stops on play and restarts on return.
          Rendered before StartScreen so it layers underneath (pointer-events-none).
          Stays mounted through screensaver mode (only the UI above it is hidden),
          so entering/exiting never remounts it and reseeds the scene. */}
      {screen === 'start' && <AttractBackground />}
      {screen === 'start' && screensaver && <ScreensaverLayer onExit={exitScreensaver} />}
      {screen === 'start' && !screensaver && dock && <SharkDock fleet={fleet} onClose={() => setDock(false)} onSelect={id => setFleet(storeFleet(equip(readFleet(), id)))} />}
      {screen === 'start' && !screensaver && !dock && (
        <StartScreen
          pursuit={pursuit}
          onDock={() => setDock(true)}
          fleet={fleet}
          onSelectPursuit={setPursuit}
          onPlay={startGame}
          onLeaderboard={() => setShowLeaderboard(true)}
          onHowToPlay={() => {
            enter({ lockOrientation: false })
            setShowTutorial(true)
          }}
          onOpenSettings={() => setShowSettings(true)}
          fullscreen={isFullscreen}
          onFullscreen={() => isFullscreen ? exit() : enter({ lockOrientation: false })}
          onScreensaver={overlayOpen ? undefined : enterScreensaver}
          audioOn={sound.audioOn}
          onToggleAudio={sound.toggleAudio}
          difficulty={difficulty}
          onSelectDifficulty={selectDifficulty}
        />
      )}
      {/* Leaderboard overlay — start screen (opened by the Leaderboard button). */}
      {screen === 'start' && showLeaderboard && (
        <LeaderboardOverlay difficulty={difficulty} onClose={() => setShowLeaderboard(false)} />
      )}
      {/* Portrait rotation hint — start screen only, touch + portrait, once/session. */}
      {screen === 'start' && !screensaver && <RotationToast />}
      {/* Settings — over the start screen, below the tutorial (z-order). */}
      {screen === 'start' && showSettings && (
        <Settings
          stickSide={stickSide}
          onStickSide={side => { setStickSide(side); localStorage.setItem('hunter_stick_side', side) }}
          onClose={() => setShowSettings(false)}
          audioOn={sound.audioOn}
          onToggleAudio={sound.toggleAudio}
        />
      )}
      {/* First-play tutorial — over the start screen only (top of the stack). */}
      {screen === 'start' && showTutorial && (
        <Tutorial
          fullscreen={isFullscreen}
          onEnterFullscreen={() => enter({ lockOrientation: false })}
          onDone={() => setShowTutorial(false)}
        />
      )}
      {screen === 'paused' && (
        <PauseScreen
          onResume={resumeGame}
          onQuit={quitGame}
          audioOn={sound.audioOn}
          onToggleAudio={sound.toggleAudio}
        />
      )}
      {screen === 'end' && (
        <EndScreen
          pursuit={pursuit}
          captured={endData.captured}
          score={endData.score}
          personalBest={endData.personalBest}
          isNewPB={endData.isNewPB}
          difficulty={difficulty}
          onPlayAgain={startGame}
          onMenu={quitGame}
        />
      )}
    </div>
  )
}
