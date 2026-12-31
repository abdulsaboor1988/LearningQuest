// Weltraumkampf — flagship maths arcade mode (DE). WonderTrail chrome + canvas stage.
// Answers power lasers; typed Enter + MC; digits never trigger 1–4 while typing.

const SB_ROUNDS = 8
const SB_BONUS_MS = 3000
const SB_SKILLS = ['Addition', 'Subtraktion', 'Multiplikation', 'Division']

function sbMakeQuestion(band) {
  const skill = pick(SB_SKILLS)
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

function sbBeep(freq, dur, type, gain) {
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

function spaceBattleGame() {
  const band = level
  let round = 0, asked = 0, correct = 0, score = 0, hits = 0, streak = 0, bestStreak = 0, wave = 1
  let answered = false, over = false, question = null
  let choicesVisible = false, bonusWindow = false, earlyBonuses = 0
  let choiceTimer = 0, choiceCountdown = 0, raf = 0, resizeObs = null
  let stage = null

  const laserVal = h('strong', { class: 'sbVal' }, '1')
  const scoreVal = h('strong', { class: 'sbVal' }, '0')
  const streakVal = h('strong', { class: 'sbVal' }, '0')
  const waveVal = h('strong', { class: 'sbVal' }, '1')
  const skillLabel = h('span', { class: 'sbSkill' }, 'Weltraumkampf')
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
  const roundHint = h('span', { class: 'sbRound' }, 'Aufgabe 1/' + SB_ROUNDS)
  const comboBanner = h('div', { class: 'sbCombo', 'aria-hidden': 'true' })
  const canvas = h('canvas', { class: 'sbCanvas', 'aria-label': 'Spielfeld: bewegen und tippen zum Feuern' })

  const hud = h('div', { class: 'sbHud' },
    h('div', { class: 'sbPill sbLaser' }, h('small', null, 'Laser'), laserVal),
    h('div', { class: 'sbPill sbPoints' }, h('small', null, 'Punkte'), scoreVal),
    h('div', { class: 'sbPill sbStreak' }, h('small', null, 'Serie'), streakVal),
    h('div', { class: 'sbPill' }, h('small', null, 'Welle'), waveVal),
    h('div', { class: 'sbVersus', title: 'Später: Versus' },
      h('span', null, 'Du'), h('b', null, 'VS'), h('span', { class: 'sbMuted' }, 'P2'), h('small', null, 'bald')),
    skillLabel)

  const playfield = h('div', { class: 'sbPlay' }, canvas, comboBanner)
  const cockpit = h('div', { class: 'sbCockpit' },
    h('div', { class: 'sbEquation' }, expr, answerInput),
    h('div', { class: 'sbAnswerZone' }, bonusCue, choices),
    feedback,
    h('div', { class: 'sbHints' },
      h('span', null, 'Tippen + Enter · 1–4 nur ohne Tippfokus · Leertaste feuern'),
      roundHint))

  const run = h('div', { class: 'sbRun' }, hud, playfield, cockpit)

  function syncHud() {
    laserVal.textContent = String(stage ? stage.ammo : 0)
    scoreVal.textContent = String(score)
    streakVal.textContent = String(streak)
    waveVal.textContent = wave + '/6'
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
    choiceTimer = setTimeout(revealChoices, SB_BONUS_MS)
  }

  function flashCombo(n) {
    comboBanner.textContent = 'COMBO ×' + n + '!'
    comboBanner.classList.add('show')
    sbBeep(700, 0.07, 'square', 0.035)
    later(850, () => comboBanner.classList.remove('show'))
  }

  function spawnBurst(x, y, color) {
    if (!stage) return
    for (let i = 0; i < 10; i++) {
      stage.particles.push({
        x, y,
        vx: (Math.random() - 0.5) * 5,
        vy: (Math.random() - 0.5) * 5 - 1,
        life: 18 + rand(0, 10),
        color
      })
    }
  }

  function spawnWave() {
    if (!stage) return
    const n = Math.min(7, 3 + wave)
    stage.enemies = []
    for (let i = 0; i < n; i++) {
      stage.enemies.push({
        x: 40 + i * ((stage.w - 80) / Math.max(1, n - 1)),
        y: 48 + Math.random() * 50,
        dx: (Math.random() < 0.5 ? -1 : 1) * (0.35 + Math.random() * 0.45 + wave * 0.05),
        r: 16 + Math.random() * 8,
        hue: i % 2,
        alive: true,
        phase: Math.random() * 6
      })
    }
  }

  function fire() {
    if (!stage || over) return
    if (stage.ammo <= 0) {
      feedback.className = 'sbFeedback bad'
      feedback.textContent = 'Kein Laser! Erst eine Aufgabe richtig lösen.'
      sbBeep(180, 0.12, 'triangle', 0.04)
      return
    }
    stage.ammo--
    stage.bullets.push({ x: stage.shipX, y: stage.h * 0.78, vy: -9 })
    syncHud()
    sbBeep(420, 0.05, 'sawtooth', 0.03)
  }

  function drawShip(ctx, x, y, tick) {
    ctx.save()
    ctx.translate(x, y)
    const flame = 10 + Math.sin(tick * 0.4) * 4
    ctx.fillStyle = '#ffc857'
    ctx.beginPath(); ctx.moveTo(-7, 10); ctx.lineTo(0, 10 + flame); ctx.lineTo(7, 10); ctx.fill()
    ctx.fillStyle = '#ff7042'
    ctx.beginPath(); ctx.moveTo(-3, 10); ctx.lineTo(0, 10 + flame * 0.6); ctx.lineTo(3, 10); ctx.fill()
    ctx.fillStyle = '#2aa39a'
    ctx.beginPath(); ctx.moveTo(0, -28); ctx.bezierCurveTo(18, -6, 20, 8, 0, 16); ctx.bezierCurveTo(-20, 8, -18, -6, 0, -28); ctx.fill()
    ctx.fillStyle = '#193956'
    ctx.beginPath(); ctx.moveTo(0, -16); ctx.bezierCurveTo(10, -2, 10, 6, 0, 8); ctx.bezierCurveTo(-10, 6, -10, -2, 0, -16); ctx.fill()
    ctx.fillStyle = '#ffe08a'
    ctx.beginPath(); ctx.arc(0, -1, 5, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = '#ff7042'
    ctx.beginPath(); ctx.moveTo(-12, 2); ctx.lineTo(-30, 14); ctx.lineTo(-9, 9); ctx.fill()
    ctx.beginPath(); ctx.moveTo(12, 2); ctx.lineTo(30, 14); ctx.lineTo(9, 9); ctx.fill()
    ctx.restore()
  }

  function drawAlien(ctx, x, y, r, hue, tick) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(Math.sin(tick * 0.05) * 0.1)
    const body = hue ? '#ff7042' : '#2aa39a'
    ctx.fillStyle = body
    ctx.beginPath(); ctx.ellipse(0, 0, r * 1.15, r * 0.9, 0, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = hue ? '#ffc857' : '#b8e986'
    ctx.beginPath(); ctx.ellipse(0, -r * 0.35, r * 0.55, r * 0.42, 0, Math.PI, 0); ctx.fill()
    ctx.fillStyle = '#193956'
    ctx.beginPath(); ctx.arc(-r * 0.3, -r * 0.05, r * 0.2, 0, Math.PI * 2); ctx.fill()
    ctx.beginPath(); ctx.arc(r * 0.3, -r * 0.05, r * 0.2, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = '#fff'
    ctx.beginPath(); ctx.arc(-r * 0.22, -r * 0.12, r * 0.07, 0, Math.PI * 2); ctx.fill()
    ctx.beginPath(); ctx.arc(r * 0.36, -r * 0.12, r * 0.07, 0, Math.PI * 2); ctx.fill()
    ctx.strokeStyle = body
    ctx.lineWidth = 3
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath()
      ctx.moveTo(i * r * 0.35, r * 0.5)
      ctx.quadraticCurveTo(i * r * 0.5, r * 0.95 + Math.sin(tick * 0.1 + i) * 4, i * r * 0.2, r * 1.2)
      ctx.stroke()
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
      const ratio = stage.shipX / Math.max(1, stage.w)
      stage.w = w
      stage.h = h
      stage.ctx = ctx
      stage.shipX = Math.max(28, Math.min(w - 28, ratio * w))
      stage.shipY = h * 0.82
    }
    return { ctx, w, h }
  }

  function drawFrame() {
    if (!stage || over) return
    const st = stage, ctx = st.ctx, w = st.w, h = st.h
    st.tick++
    let ox = 0, oy = 0
    if (st.shake > 0) {
      ox = (Math.random() - 0.5) * st.shake
      oy = (Math.random() - 0.5) * st.shake
      st.shake *= 0.85
      if (st.shake < 0.4) st.shake = 0
    }
    ctx.save()
    ctx.translate(ox, oy)

    const sky = ctx.createLinearGradient(0, 0, 0, h)
    sky.addColorStop(0, '#7ec8d4')
    sky.addColorStop(0.45, '#b7e4ea')
    sky.addColorStop(1, '#e8f6f4')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, w, h)

    // soft paper-cloud bands
    ctx.fillStyle = 'rgba(255,251,239,0.35)'
    ctx.beginPath()
    ctx.ellipse(w * 0.2, h * 0.18, w * 0.28, h * 0.08, 0, 0, Math.PI * 2)
    ctx.ellipse(w * 0.75, h * 0.12, w * 0.22, h * 0.06, 0, 0, Math.PI * 2)
    ctx.fill()

    st.stars.forEach(a => {
      a.y += a.v
      if (a.y > h) { a.y = 0; a.x = Math.random() * w }
      ctx.globalAlpha = a.a
      ctx.fillStyle = '#fff9e8'
      ctx.beginPath(); ctx.arc(a.x, a.y, a.s, 0, Math.PI * 2); ctx.fill()
      ctx.globalAlpha = 1
    })

    if (st.shieldFlash > 0) {
      ctx.fillStyle = 'rgba(255,112,66,' + (st.shieldFlash / 30) + ')'
      ctx.fillRect(0, 0, w, h)
      st.shieldFlash--
    }

    st.enemies.forEach(e => {
      if (!e.alive) return
      e.x += e.dx
      if (e.x < 28 || e.x > w - 28) e.dx *= -1
      e.y = 48 + Math.sin(st.tick * 0.02 + e.phase) * 16
      drawAlien(ctx, e.x, e.y, e.r, e.hue, st.tick)
    })

    st.bullets.forEach(b => {
      b.y += b.vy
      ctx.fillStyle = '#08786e'
      ctx.shadowColor = '#2aa39a'
      ctx.shadowBlur = 8
      ctx.fillRect(b.x - 2.5, b.y, 5, 14)
      ctx.shadowBlur = 0
    })
    st.bullets = st.bullets.filter(b => b.y > -20)

    st.bullets.forEach(b => {
      st.enemies.forEach(e => {
        if (!e.alive) return
        if (Math.abs(b.x - e.x) < e.r + 8 && Math.abs(b.y - e.y) < e.r + 10) {
          e.alive = false
          b.y = -99
          hits++
          score += 10
          spawnBurst(e.x, e.y, '#ffc857')
          sbBeep(520, 0.06, 'square', 0.04)
          later(50, () => sbBeep(780, 0.1, 'triangle', 0.035))
          syncHud()
        }
      })
    })

    if (!st.wavePending && st.enemies.length && st.enemies.every(e => !e.alive)) {
      st.wavePending = true
      st.enemies = []
      later(400, () => {
        if (stage && !over) {
          spawnWave()
          stage.wavePending = false
        }
      })
    }

    st.particles = st.particles.filter(p => p.life-- > 0)
    st.particles.forEach(p => {
      p.x += p.vx; p.y += p.vy
      ctx.globalAlpha = Math.max(0, p.life / 24)
      ctx.fillStyle = p.color
      ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, Math.PI * 2); ctx.fill()
      ctx.globalAlpha = 1
    })

    drawShip(ctx, st.shipX, st.shipY, st.tick)
    ctx.restore()
    raf = requestAnimationFrame(drawFrame)
  }

  function stopStage() {
    if (raf) cancelAnimationFrame(raf)
    raf = 0
    if (resizeObs) { resizeObs.disconnect(); resizeObs = null }
    canvas.onpointermove = canvas.onpointerdown = null
    stage = null
  }

  function initStage() {
    stopStage()
    const { ctx, w, h } = fitCanvas()
    stage = {
      ctx, w, h,
      shipX: w / 2, shipY: h * 0.82,
      bullets: [], enemies: [], particles: [], stars: [],
      ammo: 1, tick: 0, shake: 0, shieldFlash: 0, wavePending: false
    }
    for (let i = 0; i < 40; i++) {
      stage.stars.push({
        x: Math.random() * w, y: Math.random() * h,
        v: 0.2 + Math.random() * 0.9, s: 0.8 + Math.random() * 1.8,
        a: 0.35 + Math.random() * 0.5
      })
    }
    spawnWave()
    const onMove = ev => {
      if (!stage) return
      const r = canvas.getBoundingClientRect()
      const clientX = ev.clientX ?? ev.touches?.[0]?.clientX
      if (clientX == null) return
      stage.shipX = Math.max(28, Math.min(stage.w - 28, (clientX - r.left) / r.width * stage.w))
    }
    canvas.onpointermove = onMove
    canvas.onpointerdown = e => {
      try { canvas.setPointerCapture(e.pointerId) } catch {}
      onMove(e)
      if (!isTyping()) fire()
    }
    resizeObs = new ResizeObserver(() => fitCanvas())
    resizeObs.observe(playfield)
    raf = requestAnimationFrame(drawFrame)
    syncHud()
  }

  function isTyping() {
    return document.activeElement === answerInput
  }

  function nextQuestion() {
    if (over) return
    if (round >= SB_ROUNDS) { endMission(); return }
    answered = false
    question = sbMakeQuestion(band)
    skillLabel.textContent = question.skill + ' · Weltraumkampf'
    expr.textContent = question.q + ' ='
    roundHint.textContent = 'Aufgabe ' + (round + 1) + '/' + SB_ROUNDS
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
      sbBeep(880, 0.08, 'square', 0.04)
      later(70, () => sbBeep(1175, 0.12, 'triangle', 0.035))
    } else {
      sbBeep(660, 0.08, 'square', 0.035)
      later(70, () => sbBeep(880, 0.1, 'square', 0.03))
    }
    score += pts
    if (stage) {
      stage.ammo = Math.min(9, stage.ammo + (early ? 2 : 1))
      spawnBurst(stage.shipX, stage.h * 0.85, '#08786e')
    }
    if (streak >= 3) flashCombo(streak)
    feedback.className = early ? 'sbFeedback bonus' : 'sbFeedback ok'
    feedback.textContent = early ? ('Bonus! Doppelpunkte (+' + pts + ').') : ('Richtig! +' + pts + ' Punkte.')
    pop(true)
  }

  function applyWrong() {
    streak = 0
    run.classList.add('shake')
    later(280, () => run.classList.remove('shake'))
    sbBeep(180, 0.16, 'triangle', 0.05)
    if (stage) {
      stage.ammo = Math.max(0, stage.ammo - 1)
      stage.shake = 12
      stage.shieldFlash = 16
    }
    feedback.className = 'sbFeedback bad'
    feedback.textContent = 'Daneben — weiter geht’s. Richtig war ' + question.ans + '.'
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
    if (round % 2 === 0 && wave < 6) wave++
    later(ok ? (early ? 1000 : 850) : 1250, () => {
      if (round >= SB_ROUNDS) endMission()
      else nextQuestion()
    })
  }

  function endMission() {
    if (over) return
    over = true
    clearChoiceDelay()
    stopStage()
    const pct = Math.round((correct / Math.max(1, asked)) * 100)
    const great = pct >= 70
    const msg = great
      ? ('Galaktisch! ' + hits + ' Treffer · Serie ' + bestStreak)
      : ('Gute Runde! ' + correct + '/' + asked + ' richtig · ' + hits + ' Treffer')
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
    if (e.key === ' ' || e.code === 'Space') {
      e.preventDefault()
      fire()
    }
    if (stage) {
      if (e.key === 'ArrowLeft') stage.shipX = Math.max(28, stage.shipX - 28)
      if (e.key === 'ArrowRight') stage.shipX = Math.min(stage.w - 28, stage.shipX + 28)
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

Object.assign(boardActivities, { spacebattle: spaceBattleGame })
