// Mathe-Rennen — OutRun-style maths arcade (DE). WonderTrail chrome + canvas road.
// Answers drive tempo vs bot; typed Enter + MC; digits never trigger 1–4 while typing.
// Car stays planted (soft bob only — no shake / piano-key bounce).

const MR_ROUNDS = 8
const MR_GOAL = 10
const MR_BONUS_MS = 3000
const MR_SKILLS = ['Addition', 'Subtraktion', 'Multiplikation', 'Division']

function mrMakeQuestion(band) {
  const skill = pick(MR_SKILLS)
  let a, b, q, ans
  if (skill === 'Addition') {
    a = rand(band === 0 ? 2 : 10, band === 0 ? 12 : band === 1 ? 40 : 80)
    b = rand(band === 0 ? 2 : 10, band === 0 ? 12 : band === 1 ? 40 : 80)
    q = a + ' + ' + b
    ans = a + b
  } else if (skill === 'Subtraktion') {
    a = rand(band === 0 ? 8 : 20, band === 0 ? 20 : band === 1 ? 60 : 120)
    b = rand(1, Math.max(1, Math.floor(a * 0.85)))
    q = a + ' − ' + b
    ans = a - b
  } else if (skill === 'Multiplikation') {
    a = rand(2, band === 0 ? 5 : band === 1 ? 9 : 12)
    b = rand(2, band === 0 ? 5 : band === 1 ? 9 : 12)
    q = a + ' × ' + b
    ans = a * b
  } else {
    b = rand(2, band === 0 ? 5 : band === 1 ? 9 : 12)
    ans = rand(2, band === 0 ? 6 : band === 1 ? 10 : 12)
    a = b * ans
    q = a + ' ÷ ' + b
  }
  const choices = new Set([ans])
  while (choices.size < 4) {
    const d = rand(1, Math.max(3, Math.floor(Math.abs(ans) * 0.2) + 2))
    choices.add(Math.max(0, ans + (Math.random() < 0.5 ? -d : d)))
  }
  return { skill, q, ans, choices: shuffle([...choices]) }
}

function mrBeep(freq, dur, type, gain) {
  if (!data.sound) return
  try {
    ac = ac || new AudioContext()
    if (ac.state === 'suspended') void ac.resume()
    const t = ac.currentTime, osc = ac.createOscillator(), amp = ac.createGain()
    osc.type = type || 'square'
    osc.frequency.value = freq
    amp.gain.setValueAtTime(gain || 0.04, t)
    amp.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    osc.connect(amp)
    amp.connect(ac.destination)
    osc.start(t)
    osc.stop(t + dur + 0.02)
  } catch {}
}

function mathRacingGame() {
  const band = level
  let round = 0, asked = 0, correct = 0, score = 0, streak = 0, bestStreak = 0
  let racePlayer = 0, raceBot = 0, raceStreak = 0, earlyBonuses = 0
  let answered = false, over = false, question = null
  let choicesVisible = false, bonusWindow = false
  let choiceTimer = 0, choiceCountdown = 0, raf = 0, resizeObs = null
  let stage = null

  const youVal = h('strong', { class: 'sbVal' }, '0/10')
  const botVal = h('strong', { class: 'sbVal' }, '0/10')
  const scoreVal = h('strong', { class: 'sbVal' }, '0')
  const streakVal = h('strong', { class: 'sbVal' }, '0')
  const skillLabel = h('span', { class: 'sbSkill' }, 'Mathe-Rennen')
  const expr = h('span', { class: 'sbExpr' }, '…')
  const answerInput = h('input', {
    class: 'sbInput',
    type: 'text',
    inputmode: 'numeric',
    autocomplete: 'off',
    'aria-label': 'Ergebnis eingeben'
  })
  const bonusCue = h('div', { class: 'sbBonus' },
    h('span', { class: 'sbTimer' }, '3'),
    h('span', null, 'Bonus! Tippe jetzt für ', h('b', null, 'Doppelpunkte')))
  const choices = h('div', { class: 'sbChoices', role: 'group', 'aria-label': 'Antwortmöglichkeiten' })
  const feedback = h('p', { class: 'sbFeedback', role: 'status' }, 'Richtig tippen vor der Auswahl = Doppelpunkte.')
  const roundHint = h('span', { class: 'sbRound' }, 'Aufgabe 1/' + MR_ROUNDS)
  const comboBanner = h('div', { class: 'sbCombo', 'aria-hidden': 'true' })
  const canvas = h('canvas', { class: 'mrCanvas', 'aria-label': 'Rennstrecke: Asphalt, Markierungen und Autos' })

  const hud = h('div', { class: 'sbHud' },
    h('div', { class: 'sbPill sbLaser' }, h('small', null, 'Du'), youVal),
    h('div', { class: 'sbPill sbPoints' }, h('small', null, 'Punkte'), scoreVal),
    h('div', { class: 'sbPill sbStreak' }, h('small', null, 'Serie'), streakVal),
    h('div', { class: 'sbPill' }, h('small', null, 'Bot'), botVal),
    h('div', { class: 'sbVersus', title: 'Später: Versus' },
      h('span', null, 'Du'), h('b', null, 'VS'), h('span', { class: 'sbMuted' }, 'P2'), h('small', null, 'bald')),
    skillLabel)

  const playfield = h('div', { class: 'sbPlay mrPlay' }, canvas, comboBanner)
  const cockpit = h('div', { class: 'sbCockpit' },
    h('div', { class: 'sbEquation' }, expr, answerInput),
    h('div', { class: 'sbAnswerZone' }, bonusCue, choices),
    feedback,
    h('div', { class: 'sbHints' },
      h('span', null, 'Tippen + Enter · 1–4 nur ohne Tippfokus · Richtig = Tempo'),
      roundHint))

  const run = h('div', { class: 'sbRun mrRun' }, hud, playfield, cockpit)

  function syncHud() {
    youVal.textContent = racePlayer + '/' + MR_GOAL
    botVal.textContent = raceBot + '/' + MR_GOAL
    scoreVal.textContent = String(score)
    streakVal.textContent = String(streak)
  }

  function clearChoiceDelay() {
    clearTimeout(choiceTimer)
    clearInterval(choiceCountdown)
    choiceTimer = 0
    choiceCountdown = 0
  }

  function revealChoices() {
    if (over || answered) return
    clearChoiceDelay()
    choicesVisible = true
    bonusWindow = false
    bonusCue.classList.remove('on')
    choices.classList.add('show')
    feedback.className = 'sbFeedback'
    feedback.textContent = 'Auswahl frei — normale Punkte.'
  }

  function startChoiceDelay() {
    clearChoiceDelay()
    choicesVisible = false
    bonusWindow = true
    choices.classList.remove('show')
    bonusCue.classList.add('on')
    let left = 3
    bonusCue.querySelector('.sbTimer').textContent = String(left)
    feedback.className = 'sbFeedback bonus'
    feedback.textContent = 'Bonus-Fenster: Ergebnis tippen = Doppelpunkte!'
    choiceCountdown = setInterval(() => {
      left -= 1
      bonusCue.querySelector('.sbTimer').textContent = String(Math.max(0, left))
      if (left <= 0) {
        clearInterval(choiceCountdown)
        choiceCountdown = 0
      }
    }, 1000)
    choiceTimer = setTimeout(revealChoices, MR_BONUS_MS)
  }

  function flashCombo(n) {
    comboBanner.textContent = 'COMBO ×' + n + '!'
    comboBanner.classList.add('show')
    mrBeep(700, 0.07, 'square', 0.035)
    later(850, () => comboBanner.classList.remove('show'))
  }

  function raceProjectNear(t, w, h, curveAmt) {
    const tt = Math.max(0, Math.min(1, t))
    const y = h * 0.40 + tt * (h * 0.60)
    const sc = 0.06 + Math.pow(tt, 1.25) * 0.94
    const roadW = sc * w * 0.50
    const x = w * 0.5 + curveAmt * Math.pow(1 - tt, 1.7) * w * 0.42
    return { x, y, scale: sc, roadW, t: tt }
  }

  function drawRaceCar(ctx, x, y, scale, color, rival) {
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(scale, scale)
    ctx.fillStyle = 'rgba(25,57,86,0.28)'
    ctx.beginPath()
    ctx.ellipse(0, 12, 36, 7, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.moveTo(-30, 6)
    ctx.lineTo(-24, -8)
    ctx.lineTo(6, -14)
    ctx.lineTo(32, -2)
    ctx.lineTo(28, 10)
    ctx.lineTo(-26, 12)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = rival ? '#365376' : '#193956'
    ctx.beginPath()
    ctx.moveTo(-6, 0)
    ctx.lineTo(0, -11)
    ctx.lineTo(16, -9)
    ctx.lineTo(14, 2)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = '#20334a'
    ctx.fillRect(-26, 8, 13, 6)
    ctx.fillRect(12, 7, 13, 6)
    ctx.fillStyle = rival ? '#41c6ed' : '#ff7042'
    ctx.fillRect(24, -2, 10, 6)
    if (!rival) {
      ctx.fillStyle = '#ffe08a'
      ctx.beginPath()
      ctx.arc(4, -4, 3, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  }

  function fitCanvas() {
    const wrap = playfield
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const w = Math.max(280, wrap.clientWidth || 320)
    const h = Math.max(160, wrap.clientHeight || 220)
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
    canvas.style.width = '100%'
    canvas.style.height = '100%'
    const ctx = canvas.getContext('2d')
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    if (stage) {
      stage.w = w
      stage.h = h
      stage.ctx = ctx
    }
    return { ctx, w, h }
  }

  function drawRacingFrame() {
    if (!stage || over) return
    const st = stage, ctx = st.ctx, w = st.w, h = st.h
    st.tick++

    // Smooth speed — no jitter spikes
    st.speed += (st.targetSpeed - st.speed) * 0.06
    if (st.boost > 0) { st.speed += 0.08; st.boost-- }
    if (st.turbo > 0) { st.speed += 0.18; st.turbo-- }
    st.speed = Math.max(0.9, Math.min(12, st.speed))
    st.dist += st.speed

    // Soft curve wander
    if (st.tick % 120 === 0) st.curveTarget = (Math.random() - 0.5) * 0.9
    st.curveVel += (st.curveTarget - st.curve) * 0.0025
    st.curveVel *= 0.94
    st.curve += st.curveVel
    st.carXTarget = -st.curve * 0.35
    st.carX += (st.carXTarget - st.carX) * 0.08

    const horizon = h * 0.40

    // WonderTrail soft paper / teal sky (not dark cockpit)
    const sky = ctx.createLinearGradient(0, 0, 0, horizon)
    sky.addColorStop(0, '#7ec8d4')
    sky.addColorStop(0.55, '#b7e4ea')
    sky.addColorStop(1, '#fff3d6')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, w, horizon)

    ctx.beginPath()
    ctx.arc(w * 0.78, horizon * 0.42, Math.min(w, h) * 0.055, 0, Math.PI * 2)
    ctx.fillStyle = '#ffc857'
    ctx.fill()

    // Soft paper clouds
    ctx.fillStyle = 'rgba(255,251,239,0.45)'
    ctx.beginPath()
    ctx.ellipse(w * 0.22, horizon * 0.35, w * 0.16, horizon * 0.12, 0, 0, Math.PI * 2)
    ctx.ellipse(w * 0.55, horizon * 0.22, w * 0.12, horizon * 0.08, 0, 0, Math.PI * 2)
    ctx.fill()

    const hillPeriod = w * 1.35
    const hillScroll = (st.dist * 0.15) % hillPeriod
    function drawHillLayer(color, amp, speedMul, yBase) {
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.moveTo(-hillPeriod, horizon)
      for (let rep = -1; rep <= 2; rep++) {
        const base = rep * hillPeriod - hillScroll * speedMul
        for (let i = 0; i <= 24; i++) {
          const hx = base + (i / 24) * hillPeriod
          const hy = yBase - Math.sin(i * 0.55) * amp - Math.sin(i * 0.2) * amp * 0.35
          ctx.lineTo(hx, hy)
        }
      }
      ctx.lineTo(w + hillPeriod, horizon)
      ctx.lineTo(w + hillPeriod, horizon + 2)
      ctx.lineTo(-hillPeriod, horizon + 2)
      ctx.closePath()
      ctx.fill()
    }
    drawHillLayer('#5fb786', h * 0.09, 0.55, horizon)
    drawHillLayer('#93d660', h * 0.055, 0.85, horizon)

    ctx.fillStyle = '#c4a574'
    ctx.fillRect(0, horizon, w, h - horizon)

    const STRIPS = 48
    const pts = []
    for (let i = 0; i <= STRIPS; i++) {
      const t = i / STRIPS
      const p = raceProjectNear(t, w, h, st.curve)
      const worldZ = st.dist + (1 - t) * (1 - t) * 420
      pts.push({ ...p, t, worldZ })
    }

    for (let i = 0; i < STRIPS; i++) {
      const a = pts[i], b = pts[i + 1]
      const stripe = Math.floor(a.worldZ / 28) % 2 === 0

      ctx.fillStyle = stripe ? '#b8a078' : '#a89068'
      ctx.beginPath()
      ctx.moveTo(a.x - a.roadW * 1.55, a.y)
      ctx.lineTo(b.x - b.roadW * 1.55, b.y)
      ctx.lineTo(b.x + b.roadW * 1.55, b.y)
      ctx.lineTo(a.x + a.roadW * 1.55, a.y)
      ctx.closePath()
      ctx.fill()

      ctx.fillStyle = stripe ? '#545c75' : '#464e66'
      ctx.beginPath()
      ctx.moveTo(a.x - a.roadW, a.y)
      ctx.lineTo(b.x - b.roadW, b.y)
      ctx.lineTo(b.x + b.roadW, b.y)
      ctx.lineTo(a.x + a.roadW, a.y)
      ctx.closePath()
      ctx.fill()

      const edgeW = Math.max(2, a.roadW * 0.045)
      ctx.fillStyle = '#fff9e8'
      ctx.beginPath()
      ctx.moveTo(a.x - a.roadW, a.y)
      ctx.lineTo(b.x - b.roadW, b.y)
      ctx.lineTo(b.x - b.roadW + edgeW * (b.roadW / a.roadW), b.y)
      ctx.lineTo(a.x - a.roadW + edgeW, a.y)
      ctx.closePath()
      ctx.fill()
      ctx.beginPath()
      ctx.moveTo(a.x + a.roadW, a.y)
      ctx.lineTo(b.x + b.roadW, b.y)
      ctx.lineTo(b.x + b.roadW - edgeW * (b.roadW / a.roadW), b.y)
      ctx.lineTo(a.x + a.roadW - edgeW, a.y)
      ctx.closePath()
      ctx.fill()

      // Rumble shoulders
      ctx.fillStyle = stripe ? '#ff7042' : '#fff9e8'
      const rum = Math.max(2, a.roadW * 0.07)
      ctx.beginPath()
      ctx.moveTo(a.x - a.roadW - rum, a.y)
      ctx.lineTo(b.x - b.roadW - rum * (b.roadW / a.roadW), b.y)
      ctx.lineTo(b.x - b.roadW, b.y)
      ctx.lineTo(a.x - a.roadW, a.y)
      ctx.closePath()
      ctx.fill()
      ctx.beginPath()
      ctx.moveTo(a.x + a.roadW + rum, a.y)
      ctx.lineTo(b.x + b.roadW + rum * (b.roadW / a.roadW), b.y)
      ctx.lineTo(b.x + b.roadW, b.y)
      ctx.lineTo(a.x + a.roadW, a.y)
      ctx.closePath()
      ctx.fill()

      if (stripe) {
        const cw = Math.max(2, a.roadW * 0.035)
        ctx.fillStyle = '#ffc857'
        ctx.beginPath()
        ctx.moveTo(a.x - cw, a.y)
        ctx.lineTo(b.x - cw * (b.roadW / a.roadW), b.y)
        ctx.lineTo(b.x + cw * (b.roadW / a.roadW), b.y)
        ctx.lineTo(a.x + cw, a.y)
        ctx.closePath()
        ctx.fill()
      }
    }

    ctx.strokeStyle = 'rgba(255,251,239,0.35)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(0, horizon)
    ctx.lineTo(w, horizon)
    ctx.stroke()

    // Roadside posts — seamless Z wrap
    const postPeriod = 18 * 40
    const drawPosts = st.posts.map(p => {
      let z = p.z - (st.dist % postPeriod)
      if (z < 0) z += postPeriod
      return { z, side: p.side }
    }).sort((a, b) => b.z - a.z)

    drawPosts.forEach(p => {
      const t = 1 - Math.min(1, p.z / 520)
      if (t < 0.02 || t > 0.98) return
      const pr = raceProjectNear(t, w, h, st.curve)
      const px = pr.x + p.side * pr.roadW * 1.22
      const ph = 10 + pr.scale * 70
      const pw = Math.max(2, pr.scale * 7)
      ctx.fillStyle = '#fff9e8'
      ctx.fillRect(px - pw * 0.5, pr.y - ph, pw, ph)
      ctx.fillStyle = p.side < 0 ? '#ff7042' : '#2aa39a'
      ctx.fillRect(px - pw * 0.7, pr.y - ph, pw * 1.4, pw * 1.2)
    })

    // Bot car on road surface
    const lead = (raceBot - racePlayer) * 0.055
    const botT = Math.max(0.18, Math.min(0.62, 0.42 + lead))
    const bot = raceProjectNear(botT, w, h, st.curve)
    drawRaceCar(ctx, bot.x, bot.y - 2, 0.45 + bot.scale * 0.9, '#41c6ed', true)

    // Player car — planted; tiny smooth bob only (not speed-linked shiver)
    const bob = Math.sin(st.tick * 0.07) * 1.1
    const carY = h * 0.875 + bob
    const carX = w * 0.5 + st.carX * w * 0.12
    drawRaceCar(ctx, carX, carY, 1.2, '#ff7042', false)

    // Tempo chip — soft paper card
    ctx.fillStyle = 'rgba(255,251,239,0.88)'
    ctx.strokeStyle = '#c5ddd8'
    ctx.lineWidth = 2
    roundRect(ctx, 10, 10, 148, 50, 12)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#50677a'
    ctx.font = '700 11px Fredoka,sans-serif'
    ctx.fillText('TEMPO', 20, 28)
    ctx.fillStyle = '#c47a12'
    ctx.font = '700 18px Fredoka,sans-serif'
    ctx.fillText(String(Math.round(30 + st.speed * 12)), 20, 50)
    ctx.fillStyle = '#08786e'
    ctx.font = '700 11px Fredoka,sans-serif'
    ctx.fillText('DU ' + racePlayer + '/' + MR_GOAL, 82, 28)
    ctx.fillStyle = '#50677a'
    ctx.fillText('BOT ' + raceBot + '/' + MR_GOAL, 82, 48)
    if (st.turbo > 0) {
      ctx.fillStyle = '#ff7042'
      ctx.font = '800 18px Fredoka,sans-serif'
      ctx.fillText('TURBO!', w * 0.5 - 38, horizon + 30)
    }

    raf = requestAnimationFrame(drawRacingFrame)
  }

  function roundRect(ctx, x, y, rw, rh, r) {
    const rad = Math.min(r, rw / 2, rh / 2)
    ctx.beginPath()
    ctx.moveTo(x + rad, y)
    ctx.arcTo(x + rw, y, x + rw, y + rh, rad)
    ctx.arcTo(x + rw, y + rh, x, y + rh, rad)
    ctx.arcTo(x, y + rh, x, y, rad)
    ctx.arcTo(x, y, x + rw, y, rad)
    ctx.closePath()
  }

  function stopStage() {
    if (raf) cancelAnimationFrame(raf)
    raf = 0
    if (resizeObs) { resizeObs.disconnect(); resizeObs = null }
    stage = null
  }

  function initStage() {
    stopStage()
    const { ctx, w, h } = fitCanvas()
    stage = {
      ctx, w, h,
      tick: 0, dist: 0, speed: 2.4, targetSpeed: 2.4,
      curve: 0, curveTarget: 0, curveVel: 0,
      boost: 0, turbo: 0,
      carX: 0, carXTarget: 0,
      posts: []
    }
    for (let i = 0; i < 40; i++) {
      stage.posts.push({ z: i * 18, side: i % 2 === 0 ? -1 : 1 })
    }
    resizeObs = new ResizeObserver(() => fitCanvas())
    resizeObs.observe(playfield)
    raf = requestAnimationFrame(drawRacingFrame)
    syncHud()
  }

  function isTyping() {
    return document.activeElement === answerInput
  }

  function raceDone() {
    return racePlayer >= MR_GOAL || raceBot >= MR_GOAL
  }

  function nextQuestion() {
    if (over) return
    if (raceDone() || round >= MR_ROUNDS) { endMission(); return }
    answered = false
    question = mrMakeQuestion(band)
    skillLabel.textContent = question.skill + ' · Mathe-Rennen'
    expr.textContent = question.q + ' ='
    roundHint.textContent = 'Aufgabe ' + (round + 1) + '/' + MR_ROUNDS
    answerInput.value = ''
    answerInput.disabled = false
    choices.replaceChildren()
    question.choices.forEach((n, i) => {
      const b = btn(String(n), () => submitAnswer(n, b), 'sbChoice', 'Antwort ' + (i + 1))
      choices.append(b)
    })
    syncHud()
    startChoiceDelay()
    later(40, () => { if (!over) answerInput.focus({ preventScroll: true }) })
  }

  function applyCorrect(early) {
    correct++
    streak++
    bestStreak = Math.max(bestStreak, streak)
    let pts = 8 + (band + 1) * 2 + Math.min(8, streak)
    if (early) {
      pts *= 2
      earlyBonuses++
      mrBeep(880, 0.08, 'square', 0.04)
      later(70, () => mrBeep(1175, 0.12, 'triangle', 0.035))
    } else {
      mrBeep(660, 0.08, 'square', 0.035)
      later(70, () => mrBeep(880, 0.1, 'square', 0.03))
    }
    score += pts
    raceStreak++
    const step = raceStreak >= 3 ? 2 : 1
    if (raceStreak >= 3) {
      raceStreak = 0
      if (stage) stage.turbo = 45
    }
    racePlayer = Math.min(MR_GOAL, racePlayer + step)
    if (stage) {
      stage.targetSpeed = 2.2 + racePlayer * 0.55 + (early ? 0.8 : 0)
      stage.boost = 30
    }
    if (Math.random() < 0.4) raceBot = Math.min(MR_GOAL, raceBot + 1)
    if (streak >= 3) flashCombo(streak)
    feedback.className = early ? 'sbFeedback bonus' : 'sbFeedback ok'
    feedback.textContent = early
      ? ('Bonus! Doppelpunkte (+' + pts + '). Tempo hoch!')
      : ('Richtig! +' + pts + ' · Vorsprung ' + (racePlayer - raceBot))
    pop(true)
  }

  function applyWrong() {
    streak = 0
    raceStreak = 0
    // No CSS shake — keep the car planted
    mrBeep(180, 0.16, 'triangle', 0.05)
    raceBot = Math.min(MR_GOAL, raceBot + 1)
    if (stage) stage.targetSpeed = Math.max(0.8, stage.targetSpeed * 0.65)
    feedback.className = 'sbFeedback bad'
    feedback.textContent = 'Daneben — Bot rückt vor. Richtig war ' + question.ans + '.'
    pop(false)
  }

  function submitAnswer(n, el) {
    if (answered || over || !question) return
    if (el && !choicesVisible) return
    answered = true
    asked++
    const early = bonusWindow && !choicesVisible
    clearChoiceDelay()
    bonusCue.classList.remove('on')
    choices.classList.add('show')
    const ok = Number(n) === question.ans
    Array.from(choices.children).forEach(c => {
      c.disabled = true
      if (Number(c.textContent) === question.ans) c.classList.add('correct')
    })
    if (el && !ok) el.classList.add('wrong')
    answerInput.disabled = true
    if (ok) applyCorrect(early)
    else applyWrong()
    syncHud()
    round++
    const done = raceDone()
    later(ok ? (early ? 1000 : 850) : 1250, () => {
      if (done || round >= MR_ROUNDS) endMission()
      else nextQuestion()
    })
  }

  function endMission() {
    if (over) return
    over = true
    clearChoiceDelay()
    stopStage()
    const won = racePlayer >= MR_GOAL && racePlayer > raceBot
    const lead = racePlayer - raceBot
    const msg = won
      ? ('Sieg! Du ' + racePlayer + ' · Bot ' + raceBot + ' · Serie ' + bestStreak)
      : lead > 0
        ? ('Gute Runde! Vorsprung ' + lead + ' · ' + correct + '/' + asked + ' richtig')
        : ('Gute Runde! Bot ' + raceBot + ' · Du ' + racePlayer + ' · ' + correct + '/' + asked + ' richtig')
    finish(msg, correct, asked)
  }

  function onKey(e) {
    if (over || !run.isConnected) return
    if (e.key === 'Enter' && isTyping()) {
      e.preventDefault()
      const v = answerInput.value.trim()
      if (v !== '' && !Number.isNaN(Number(v))) submitAnswer(Number(v), null)
      return
    }
    if (isTyping()) {
      if (['1', '2', '3', '4'].includes(e.key)) e.stopPropagation()
      return
    }
    if (choicesVisible && ['1', '2', '3', '4'].includes(e.key)) {
      const b = choices.children[+e.key - 1]
      if (b && !b.disabled) b.click()
    }
  }

  scene([run])
  document.addEventListener('keydown', onKey)
  cleanup = () => {
    clearChoiceDelay()
    stopStage()
    document.removeEventListener('keydown', onKey)
  }
  later(0, () => {
    if (!run.isConnected) return
    initStage()
    nextQuestion()
  })
}

Object.assign(boardActivities, { mathracing: mathRacingGame })
