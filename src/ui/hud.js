import { W, H, N } from '../kunpeng/optics.js'
import { initShadowPad, silhouetteCanvas } from './shadowPad.js'

const $ = id => document.getElementById(id)
const fmt = (v, n = 3) => (Number.isFinite(v) ? v.toFixed(n) : '—')

function downloadBlob(filename, blob) {
  if (!blob) return
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 3000)
}

function showMaskThumb(canvas, mask, editor = false) {
  if (!canvas || !mask) return
  const ctx = canvas.getContext('2d')
  const im = ctx.createImageData(W, H)
  for (let i = 0; i < N; i++) {
    im.data[4 * i] = editor ? 220 : 108
    im.data[4 * i + 1] = editor ? 255 : 226
    im.data[4 * i + 2] = editor ? 244 : 216
    im.data[4 * i + 3] = Math.round(255 * mask[i])
  }
  ctx.putImageData(im, 0, 0)
}

export function initMuseumHUD({ navigation, shanshui, kunpeng, canvas, renderStill }) {
  // ---------------- 1. 顶部导览与双模式漫游 ----------------
  const viewButtons = [...document.querySelectorAll('#viewNav [data-view]')]
  for (const btn of viewButtons) {
    btn.onclick = () => navigation.goToView(btn.dataset.view)
  }
  for (const btn of document.querySelectorAll('[data-jump]')) {
    btn.onclick = () => navigation.goToView(btn.dataset.jump)
  }

  $('modeGuided').onclick = () => navigation.setMode('guided')
  $('modeFree').onclick = () => navigation.setMode('free')

  // 两展厅都可以在完整画面下直接演示，编辑器只在需要参数时打开。
  function syncDemo() {
    if ($('galleryPlay').hidden) return
    const water = navigation.room === 'kunpeng'
    const st = water ? kunpeng.getState() : shanshui.getState()
    const label = st.playing ? 'Ⅱ 暂停' : st.paused ? '▶ 继续演化' : water ? '▶ 水波演化' : '▶ 光影巡游'
    if ($('galleryPlayText').textContent !== label) $('galleryPlayText').textContent = label
    $('galleryPlay').disabled = !!(water && !st.ready)
  }
  function playDemo() {
    if (navigation.room === 'shanshui') shanshui.toggleAutoTour()
    if (navigation.room === 'kunpeng') kunpeng.togglePlay(true)
  }
  $('galleryPlay').onclick = playDemo

  function syncNavUI({ mode, viewId, room, editing = false, travelling = false }) {
    const looking = mode === 'free' && !editing
    const textOpen = room === 'shanshui' && editing
    const imageOpen = room === 'kunpeng' && editing
    const wasEditing = !$('shanshuiDrawer').hidden || !$('kunpengDrawer').hidden
    $('modeGuided').setAttribute('aria-pressed', String(mode === 'guided'))
    $('modeFree').setAttribute('aria-pressed', String(mode === 'free'))
    $('roamHint').hidden = $('reticle').hidden = !looking
    $('roamStation').hidden = room === 'overview'
    $('galleryPlay').hidden = $('stationHint').hidden = room === 'overview' || looking || editing || travelling
    syncDemo()
    $('stationHintText').textContent = room === 'shanshui' ? '文字与手绘画板' : '点击展台屏幕编辑图像'
    $('stationHint').setAttribute('aria-controls', room === 'shanshui' ? 'shanshuiDrawer' : 'kunpengDrawer')

    for (const btn of viewButtons) {
      btn.setAttribute('aria-pressed', String(mode === 'guided' && btn.dataset.view === viewId))
    }

    $('overviewDock').hidden = room !== 'overview' || looking || travelling
    $('shanshuiDrawer').hidden = $('shanshuiBar').hidden = !textOpen
    $('kunpengDrawer').hidden = $('kunpengBar').hidden = !imageOpen

    if (!imageOpen) {
      $('kpOverlay2d').hidden = true
      setCurveOpen(false)
    }
    if (room !== 'kunpeng') $('kpRayProbe').hidden = true
    else syncKunpengUI(kunpeng.getState())

    if (editing && !wasEditing) {
      const done = textOpen ? $('ssCollapseBtn') : $('kpCollapseBtn')
      done.textContent = mode === 'free' ? '继续漫游' : '返回展厅'
      const body = textOpen ? $('ssDrawerBody') : $('kpDrawerBody')
      body.scrollTop = 0
      const input = textOpen ? $('ssCustomInput') : $('kpPairSelect')
      input.focus({ preventScroll: true })
      if (textOpen) input.select()
    } else if (!editing && wasEditing && !looking) {
      canvas.focus({ preventScroll: true })
    }
  }
  navigation.onChange(syncNavUI)

  document.addEventListener('pointerlockchange', () => {
    $('topbar').hidden = document.pointerLockElement === canvas
  })
  $('stationHint').onclick = () => navigation.setEditing(true)
  $('ssCollapseBtn').onclick = $('kpCollapseBtn').onclick = () => navigation.setEditing(false)
  window.addEventListener('keydown', e => {
    if (e.repeat || e.isComposing || e.ctrlKey || e.metaKey || e.altKey || $('kpEditorDialog').open || $('ssPad').open) return
    if (e.code === 'Escape' && navigation.editing) {
      e.preventDefault()
      navigation.setEditing(false, false)
    } else if (e.code === 'KeyE' && !navigation.editing && navigation.room !== 'overview') {
      e.preventDefault()
      navigation.setEditing(true)
    } else if (e.code === 'Space' && !navigation.editing && navigation.room !== 'overview' && !navigation.transitioning) {
      if (e.target.closest('input, textarea, select, [contenteditable]')) return
      e.preventDefault()
      playDemo()
    }
  })

  // ---------------- 2. 一号厅：《山水 · 刚体光影厅》UI ----------------
  function reportShadow(result) {
    if (!result || result.cancelled) return
    $('ssCustomMsg').textContent = result.message
    $('ssCustomMsg').classList.toggle('error', !result.ok)
  }
  initShadowPad(shanshui, downloadBlob, reportShadow)
  $('ssReplay').onclick = shanshui.replayFormation
  async function generateText(text) {
    reportShadow({ ok: true, message: '正在求解刚体…' })
    reportShadow(await shanshui.applyCustomText(text))
  }
  const ssWorkBtns = new Map()
  for (const w of shanshui.works) {
    const btn = document.createElement('button')
    btn.type = 'button'
    const dot = document.createElement('span')
    dot.className = 'chip-dot'
    dot.style.background = w.theme.accent
    btn.append(dot, document.createTextNode(w.title))
    btn.onclick = () => {
      shanshui.selectWork(w.id)
      $('ssCustomInput').value = w.title
      $('ssCustomMsg').textContent = ''
    }
    $('ssWorks').append(btn)
    ssWorkBtns.set(w.id, btn)
  }

  const ssGlazeBtns = new Map()
  for (const g of shanshui.GLAZE_PRESETS) {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'glaze-btn'
    btn.setAttribute('role', 'radio')
    btn.title = g.name
    const dot = document.createElement('span')
    dot.style.background = g.accent
    btn.append(dot)
    btn.onclick = () => shanshui.setGlaze(g.id)
    $('ssGlazes').append(btn)
    ssGlazeBtns.set(g.id, btn)
  }

  const ssStyleBtns = [...document.querySelectorAll('#ssStyles [data-style]')]
  for (const btn of ssStyleBtns) {
    btn.onclick = async () => reportShadow(await shanshui.setStyle(btn.dataset.style))
  }

  $('ssCustomForm').addEventListener('submit', e => {
    e.preventDefault()
    generateText($('ssCustomInput').value)
  })
  for (const btn of document.querySelectorAll('#ssSamples [data-sample]')) {
    btn.onclick = () => {
      $('ssCustomInput').value = btn.dataset.sample
      generateText(btn.dataset.sample)
    }
  }

  $('ssPlayBtn').onclick = () => shanshui.toggleAutoTour()
  $('ssAngleRange').addEventListener('input', e => {
    shanshui.setTourDegrees(Number(e.target.value))
  })

  let lastBlocks = null
  function syncShanshuiUI(st) {
    syncDemo()
    const drawing = st.work.id === 'drawing'
    $('ssPhase').textContent = st.formation === 'dissolve' ? '湮灭 · 旧作散为金尘'
      : st.formation === 'assemble' ? '凝聚 · 釉色逐层显现' : '转动晶球，松手靠近目标时自动对齐。'
    $('ssReplay').textContent = st.formation ? '跳过' : '重演成形'
    $('ssTitle').textContent = st.work.title
    $('ssCraft').textContent = st.work.craft
    $('ssSeal').textContent = [...st.work.title].some(shanshui.isPictographic) ? '影象' : st.work.title.slice(0, 2)
    $('ssGlazeName').textContent = st.work.theme.name

    for (const [id, btn] of ssWorkBtns) {
      if (id === st.work.id) btn.setAttribute('aria-current', 'true')
      else btn.removeAttribute('aria-current')
    }
    for (const [id, btn] of ssGlazeBtns) {
      btn.setAttribute('aria-checked', String(id === st.glazeId))
    }
    for (const btn of ssStyleBtns) {
      btn.setAttribute('aria-pressed', String(btn.dataset.style === st.style))
    }

    $('ssPlayBtn').setAttribute('aria-pressed', String(st.playing))
    $('ssPlayBtn').textContent = st.playing ? '⏸ 暂停巡游' : '▶ 自动巡游'

    if (lastBlocks !== st.work.blocks) {
      lastBlocks = st.work.blocks
      const images = drawing ? st.work.silhouettes.map(g => silhouetteCanvas(g)) : null
      shanshui.station.draw(st.work.title, images)
      $('ssCustomInput').value = drawing ? '' : st.work.title
      $('ssAngleRange').max = String(st.work.maxDegrees)
      const box = $('ssStopPills')
      box.replaceChildren()
      st.work.stops.forEach((stop, idx) => {
        const b = document.createElement('button')
        b.type = 'button'
        if (images) b.append(images[idx])
        b.append(document.createTextNode(stop.label))
        b.onclick = () => shanshui.turnToStop(idx, false)
        box.append(b)
      })
    }

    const stopBtns = [...$('ssStopPills').children]
    stopBtns.forEach((b, idx) => b.setAttribute('aria-pressed', String(idx === st.matchedStopIdx)))

    $('ssAngleRange').value = String(st.tourDeg)
    $('ssAngleReadout').textContent = st.onTour
      ? `${Math.round(st.tourDeg)}°`
      : `${st.angles.yaw}° / ${st.angles.pitch}°`
  }

  shanshui.onChange(syncShanshuiUI)
  syncShanshuiUI(shanshui.getState())

  // ---------------- 3. 二号厅：《鲲鹏 · 北冥水镜厅》UI ----------------
  const pairSel = $('kpPairSelect')
  for (const [key, item] of Object.entries(kunpeng.library)) {
    pairSel.add(new Option(`${item.style} · ${item.names.join(' / ')}`, key))
  }
  const customOpt = new Option('手绘组合', 'custom')
  customOpt.disabled = true

  pairSel.onchange = () => {
    if (pairSel.value !== 'custom') kunpeng.selectPair(pairSel.value)
  }

  $('kpExciteBtn').onclick = () => kunpeng.triggerExciteAndEvolve()
  $('kpInitVizBtn').onclick = () => kunpeng.setShowInitViz(!kunpeng.getState().showInitViz)
  $('kpRaysBtn').onclick = () => kunpeng.setShowRays(!kunpeng.getState().showRays)
  $('kpPlayBtn').onclick = () => kunpeng.togglePlay()
  $('kpRate').onchange = e => kunpeng.setPlaybackRate(Number(e.target.value))
  $('kpPrevBtn').onclick = () => kunpeng.seek(kunpeng.getState().time - 5)
  $('kpNextBtn').onclick = () => kunpeng.seek(kunpeng.getState().time + 5)
  $('kpClockRange').addEventListener('input', e => kunpeng.seek(Number(e.target.value)))

  for (const b of document.querySelectorAll('#kpAnchors [data-at]')) {
    b.onclick = () => kunpeng.seek(Number(b.dataset.at))
  }
  $('kpJump0').onclick = $('kpMask0').onclick = () => kunpeng.seek(1000)
  $('kpJump1').onclick = $('kpMask1').onclick = () => kunpeng.seek(1000 + kunpeng.getState().gap)

  for (const b of document.querySelectorAll('#kpViewModes [data-kpview]')) {
    b.onclick = () => kunpeng.setView2d(b.dataset.kpview)
  }
  $('kpClose2d').onclick = () => kunpeng.setView2d('pool')

  for (const b of document.querySelectorAll('#kpInvModes [data-mode]')) {
    b.onclick = () => kunpeng.setMode(b.dataset.mode)
  }
  for (const b of document.querySelectorAll('#kpGapPresets [data-gap]')) {
    b.onclick = () => kunpeng.setGap(Number(b.dataset.gap))
  }
  $('kpGapRange').addEventListener('input', e => {
    $('kpGapVal').textContent = (Number(e.target.value) / 1000).toFixed(2) + ' s'
  })
  $('kpGapRange').addEventListener('change', e => {
    kunpeng.setGap(Number(e.target.value))
  })
  $('kpShutterSelect').onchange = e => kunpeng.setShutter(Number(e.target.value))
  $('kpResetBtn').onclick = () => kunpeng.resetAll()

  // 导出 PNG / NPY / CSV
  $('kpSavePng').onclick = () => {
    const st = kunpeng.getState()
    if (st.view2d === 'pool') renderStill()
    const targetCanvas = st.view2d === 'pool' ? canvas : $('kpCanvas2d')
    targetCanvas.toBlob(blob => {
      downloadBlob(`${kunpeng.buildFilePrefix()}-${st.view2d}-${(st.time / 1000).toFixed(3)}s.png`, blob)
    }, 'image/png')
  }
  $('kpSaveNpy').onclick = () => {
    const { filename, blob } = kunpeng.exportNpyBlob()
    downloadBlob(filename, blob)
  }

  // ---------------- 4. 实时曲线面板（RMSE / 清晰窗口 / 间隔扫描） ----------------
  let plotKind = 'rmse'
  let plotHover = null
  let chartMap = null

  function setCurveOpen(open) {
    $('kpCurvePanel').hidden = !open
    $('kpCurveToggle').setAttribute('aria-pressed', String(open))
    if (open) drawCurve()
  }
  $('kpCurveToggle').onclick = () => setCurveOpen($('kpCurvePanel').hidden)
  $('kpCloseCurve').onclick = () => setCurveOpen(false)

  for (const b of document.querySelectorAll('#kpPlotTabs [data-plot]')) {
    b.onclick = () => {
      plotKind = b.dataset.plot
      for (const x of document.querySelectorAll('#kpPlotTabs [data-plot]')) {
        x.setAttribute('aria-pressed', String(x.dataset.plot === plotKind))
      }
      plotHover = null
      $('kpGraphTip').hidden = true
      drawCurve()
    }
  }

  function getCoarsePoints() {
    const gap = kunpeng.getState().gap
    return Array.from(kunpeng.points.values())
      .filter(p => p.t % 50 === 0 || p.t === 1000 + gap)
      .sort((a, b) => a.t - b.t)
  }

  function getWindowPoints(j) {
    const gap = kunpeng.getState().gap
    const out = []
    for (let off = -100; off <= 100; off += 5) {
      const p = kunpeng.points.get(1000 + gap * j + off)
      if (p) out.push({ offset: off, p, r: p.stats[j].r })
    }
    return out
  }

  $('kpSaveCsv').onclick = () => {
    const st = kunpeng.getState()
    const rows = []
    let file = kunpeng.buildFilePrefix() + '-' + plotKind
    if (plotKind === 'spacing' && !st.custom) {
      file = st.pair + '-spacing'
      rows.push(['pair', 'gap_s', 'min_pearson', 'y1_error_share', 'x2_error_share', 'x1_error_share'])
      kunpeng.library[st.pair].scan.forEach((a, i) => rows.push([st.pair, (i + 1) / 100, ...a]))
    } else if (plotKind === 'window') {
      rows.push(['pair', 'mode', 'gap_s', 'target', 'offset_ms', 'time_s', 'pearson', 'rmse'])
      for (let j = 0; j < 2; j++) {
        for (const { p, offset, r } of getWindowPoints(j)) {
          rows.push([st.custom ? 'custom' : st.pair, st.mode, st.gap / 1000, j + 1, offset, p.t / 1000, r, p.stats[j].error])
        }
      }
    } else {
      rows.push(['pair', 'mode', 'gap_s', 'time_s', 'pearson_1', 'pearson_2', 'rmse_1', 'rmse_2'])
      for (const p of getCoarsePoints()) {
        const [a, b] = p.stats
        rows.push([st.custom ? 'custom' : st.pair, st.mode, st.gap / 1000, p.t / 1000, a.r, b.r, a.error, b.error])
      }
    }
    downloadBlob(file + '.csv', new Blob([rows.map(r => r.join(',')).join('\r\n') + '\r\n'], { type: 'text/csv;charset=utf-8' }))
  }

  function drawCurve() {
    if ($('kpCurvePanel').hidden) return
    const st = kunpeng.getState()
    const gCanvas = $('kpGraphCanvas')
    const w = gCanvas.clientWidth, h = gCanvas.clientHeight
    if (w < 100 || h < 50) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    if (gCanvas.width !== Math.round(w * dpr) || gCanvas.height !== Math.round(h * dpr)) {
      gCanvas.width = Math.round(w * dpr)
      gCanvas.height = Math.round(h * dpr)
    }
    const c = gCanvas.getContext('2d')
    c.setTransform(dpr, 0, 0, dpr, 0, 0)
    c.clearRect(0, 0, w, h)

    const spacing = plotKind === 'spacing' && !st.custom
    const fine = plotKind === 'window'
    const minX = fine ? -100 : 0
    const maxX = fine ? 100 : spacing ? 1500 : 3000
    const pad = { l: 42, t: 12, r: spacing ? 40 : 18, b: 22 }
    const pw = w - pad.l - pad.r, ph = h - pad.t - pad.b

    const series = [[], []]
    let ymin = 0, ymax = 1
    if (spacing) {
      const data = kunpeng.library[st.pair].scan
      data.forEach((a, i) => {
        series[0].push([(i + 1) * 10, a[0]])
        series[1].push([(i + 1) * 10, a[1] + a[2]])
      })
      ymin = Math.floor((Math.min(...data.map(a => a[0])) - 0.01) * 20) / 20
      ymax = Math.ceil((Math.max(...data.map(a => a[0])) + 0.005) * 20) / 20
      $('kpCurveHint').textContent = 'NumPy 150 组间隔基线扫描 · 点击任意间隔立即重算'
    } else if (fine) {
      for (let j = 0; j < 2; j++) series[j] = getWindowPoints(j).map(p => [p.offset, p.r])
      const mn = Math.min(0, ...series.flat().map(a => a[1]))
      ymin = Math.floor(mn * 4) / 4
      $('kpCurveHint').textContent = '目标时刻 ±100 ms 相关系数 Pearson r 清晰窗口 · 点击跳转'
    } else {
      const data = getCoarsePoints()
      for (let j = 0; j < 2; j++) series[j] = data.map(p => [p.t, p.stats[j].error])
      ymax = Math.max(0.06, Math.ceil(Math.max(0, ...series.flat().map(a => a[1])) / 0.03) * 0.03)
      $('kpCurveHint').textContent = '纵轴越低越接近目标图案 · 点击曲线跳转对应演化时刻'
    }

    const x = t => pad.l + pw * (t - minX) / (maxX - minX)
    const y = (v, j = 0) => pad.t + ph * (1 - (spacing && j ? v : (v - ymin) / (ymax - ymin || 1)))
    const step = fine ? 5 : spacing ? 10 : 50
    chartMap = { x, y, minX, maxX, series, pad, pw, step }

    c.font = '10px Consolas, monospace'
    c.textBaseline = 'middle'
    for (let i = 0; i <= 3; i++) {
      const f = i / 3, v = ymin + f * (ymax - ymin), py = y(v)
      c.strokeStyle = 'rgba(255,255,255,0.08)'
      c.beginPath(); c.moveTo(pad.l, py); c.lineTo(w - pad.r, py); c.stroke()
      c.fillStyle = '#8fa4aa'
      c.textAlign = 'right'
      c.fillText(v.toFixed(spacing ? 3 : 2), pad.l - 6, py)
    }

    c.textAlign = 'center'
    const tick = fine ? 50 : spacing ? 250 : 500
    for (let t = minX; t <= maxX; t += tick) {
      c.fillText(fine ? `${t > 0 ? '+' : ''}${t}ms` : `${t / 1000}s`, x(t), h - 9)
    }

    // 当前时刻游标线
    const at = [1000, 1000 + st.gap]
    const fineGoal = Math.abs(st.time - at[1]) < Math.abs(st.time - at[0]) ? 1 : 0
    const mark = spacing ? st.gap : fine ? st.time - at[fineGoal] : st.time
    if (mark >= minX && mark <= maxX) {
      c.strokeStyle = 'rgba(255,255,255,0.45)'
      c.beginPath(); c.moveTo(x(mark), pad.t); c.lineTo(x(mark), h - pad.b); c.stroke()
    }

    const colors = ['#59d6c8', '#eab367']
    for (let j = 0; j < 2; j++) {
      c.beginPath()
      c.strokeStyle = colors[j]
      c.lineWidth = 2
      c.setLineDash(j ? [5, 3] : [])
      let prior = -Infinity
      for (const [t, v] of series[j]) {
        const px = x(t), py = y(v, j)
        if (t - prior > step) c.moveTo(px, py)
        else c.lineTo(px, py)
        prior = t
      }
      c.stroke()
      c.setLineDash([])
    }

    if (plotHover) {
      const t = plotHover.t
      c.strokeStyle = 'rgba(130,220,210,0.6)'
      c.beginPath(); c.moveTo(x(t), pad.t); c.lineTo(x(t), h - pad.b); c.stroke()
      let cap = fine ? `${t > 0 ? '+' : ''}${t} ms` : `${(t / 1000).toFixed(2)} s`
      for (let j = 0; j < 2; j++) {
        const hit = series[j].find(p => p[0] === t)
        if (hit) {
          const label = spacing ? (j ? '同频占比' : '较低 r') : st.names[j]
          cap += `\n${label}: ${spacing && j ? (hit[1] * 100).toFixed(1) + '%' : hit[1].toFixed(4)}`
        }
      }
      const tip = $('kpGraphTip')
      tip.textContent = cap
      tip.hidden = false
      tip.style.left = Math.min(w - 130, Math.max(8, x(t) + 8)) + 'px'
    }
  }

  const gCanvas = $('kpGraphCanvas')
  function hitCurve(ev) {
    if (!chartMap) return null
    const rect = gCanvas.getBoundingClientRect()
    const u = Math.max(0, Math.min(1, (ev.clientX - rect.left - chartMap.pad.l) / chartMap.pw))
    const rawT = chartMap.minX + (chartMap.maxX - chartMap.minX) * u
    const sx = chartMap.step
    return { t: Math.round(rawT / sx) * sx }
  }
  gCanvas.addEventListener('pointermove', ev => { plotHover = hitCurve(ev); drawCurve() })
  gCanvas.addEventListener('pointerleave', () => { plotHover = null; $('kpGraphTip').hidden = true; drawCurve() })
  gCanvas.addEventListener('click', ev => {
    const hit = hitCurve(ev)
    if (!hit) return
    if (plotKind === 'spacing' && !kunpeng.getState().custom) {
      kunpeng.setGap(hit.t, true)
    } else if (plotKind === 'window') {
      kunpeng.seek(1000 + hit.t)
    } else {
      kunpeng.seek(hit.t)
    }
  })

  // ---------------- 5. 手绘改画弹窗（画笔/橡皮/撤销/导出灰度图） ----------------
  const sketch = $('kpSketchCanvas')
  const pen = sketch.getContext('2d', { willReadFrequently: true })
  let editIdx = 0, isEraser = false, activePtr = null, prevPt = null, undoStack = []

  function setBrushTool(eraser) {
    isEraser = eraser
    $('kpToolPen').setAttribute('aria-pressed', String(!eraser))
    $('kpToolEraser').setAttribute('aria-pressed', String(eraser))
  }
  $('kpToolPen').onclick = () => setBrushTool(false)
  $('kpToolEraser').onclick = () => setBrushTool(true)

  function openEditor(j) {
    kunpeng.stopPlay()
    editIdx = j
    undoStack = []
    setBrushTool(false)
    showMaskThumb(sketch, kunpeng.masks[j], true)
    $('kpEditorTitle').textContent = `手绘改画第${j ? '二' : '一'}幅目标图案`
    $('kpEditorNote').textContent = ''
    $('kpToolUndo').disabled = true
    $('kpEditorDialog').showModal()
  }
  $('kpEdit0').onclick = () => openEditor(0)
  $('kpEdit1').onclick = () => openEditor(1)
  $('kpEditorCancel').onclick = () => $('kpEditorDialog').close()

  function pushUndo() {
    if (undoStack.length >= 12) undoStack.shift()
    undoStack.push(pen.getImageData(0, 0, W, H))
    $('kpToolUndo').disabled = false
  }
  $('kpToolUndo').onclick = () => {
    if (undoStack.length) pen.putImageData(undoStack.pop(), 0, 0)
    $('kpToolUndo').disabled = !undoStack.length
  }
  $('kpToolClear').onclick = () => { pushUndo(); pen.clearRect(0, 0, W, H) }

  function drawStroke(e) {
    const rect = sketch.getBoundingClientRect()
    const x = (e.clientX - rect.left) * W / rect.width
    const y = (e.clientY - rect.top) * H / rect.height
    pen.save()
    pen.globalCompositeOperation = isEraser ? 'destination-out' : 'source-over'
    pen.lineCap = pen.lineJoin = 'round'
    pen.lineWidth = Number($('kpBrushSize').value)
    pen.strokeStyle = pen.fillStyle = '#dcfff4'
    pen.beginPath()
    if (prevPt) { pen.moveTo(prevPt.x, prevPt.y); pen.lineTo(x, y); pen.stroke() }
    else { pen.arc(x, y, pen.lineWidth / 2, 0, Math.PI * 2); pen.fill() }
    pen.restore()
    prevPt = { x, y }
  }
  sketch.onpointerdown = e => {
    if (e.button !== 0) return
    activePtr = e.pointerId
    sketch.setPointerCapture(activePtr)
    prevPt = null
    pushUndo()
    drawStroke(e)
  }
  sketch.onpointermove = e => { if (e.pointerId === activePtr) drawStroke(e) }
  sketch.onpointerup = sketch.onpointercancel = e => { if (e.pointerId === activePtr) activePtr = null }

  $('kpToolSaveMask').onclick = () => {
    const out = document.createElement('canvas')
    out.width = W; out.height = H
    const ctx = out.getContext('2d')
    const im = pen.getImageData(0, 0, W, H)
    for (let i = 0; i < N; i++) {
      const k = i * 4
      im.data[k] = im.data[k + 1] = im.data[k + 2] = im.data[k + 3]
      im.data[k + 3] = 255
    }
    ctx.putImageData(im, 0, 0)
    out.toBlob(blob => downloadBlob(editIdx ? 'target2.png' : 'target1.png', blob), 'image/png')
  }

  $('kpEditorApply').onclick = () => {
    const px = pen.getImageData(0, 0, W, H).data
    const newMask = new Float64Array(N)
    let hi = 0, lo = 1
    for (let i = 0; i < N; i++) {
      const v = newMask[i] = px[i * 4 + 3] / 255
      if (v > hi) hi = v
      if (v < lo) lo = v
    }
    if (hi - lo < 0.02) {
      $('kpEditorNote').textContent = '请留出背景并绘制有明暗差异的图案'
      return
    }
    $('kpEditorDialog').close()
    kunpeng.applyCustomMask(editIdx, newMask)
  }

  // ---------------- 6. 同步二号厅状态到 HUD ----------------
  let lastMasks = []
  function syncKunpengUI(st) {
    syncDemo()
    if (!navigation.editing && st.playing && !st.showRays) return
    if (st.custom) {
      if (!customOpt.isConnected) pairSel.add(customOpt)
      pairSel.value = 'custom'
    } else {
      customOpt.remove()
      pairSel.value = st.pair
    }

    $('kpName0').textContent = st.names[0]
    $('kpName1').textContent = st.names[1]
    $('kpT1Label').textContent = (1 + st.gap / 1000).toFixed(2) + ' s'
    $('kpAnchor0').textContent = `1 s ${st.names[0]}`
    $('kpAnchorMid').dataset.at = String(Math.round(1000 + st.gap * 0.5))
    $('kpAnchorMid').textContent = `${((1000 + st.gap * 0.5) / 1000).toFixed(2)} s 散开`
    $('kpAnchor1').dataset.at = String(1000 + st.gap)
    $('kpAnchor1').textContent = `${((1000 + st.gap) / 1000).toFixed(2)} s ${st.names[1]}`

    if (kunpeng.masks.length === 2 && kunpeng.masks.some((mask, i) => mask !== lastMasks[i])) {
      lastMasks = kunpeng.masks.slice()
      showMaskThumb($('kpMask0'), kunpeng.masks[0])
      showMaskThumb($('kpMask1'), kunpeng.masks[1])
      kunpeng.station.draw(null, [$('kpMask0'), $('kpMask1')])
    }

    $('kpR0').textContent = st.targetStats[0] ? fmt(st.targetStats[0].r, 4) : '—'
    $('kpE0').textContent = st.targetStats[0] ? fmt(st.targetStats[0].error, 4) : '—'
    $('kpR1').textContent = st.targetStats[1] ? fmt(st.targetStats[1].r, 4) : '—'
    $('kpE1').textContent = st.targetStats[1] ? fmt(st.targetStats[1].error, 4) : '—'

    $('kpStatusSub').textContent = !st.ready
      ? '正在 2D FFT 反演求解初态…'
      : st.exciting && st.excitePhase === 'pulse'
        ? '初始扰动已施加 · 自由演化中'
        : st.time === 0
          ? 't = 0.000 s · 初始波高 A 与初速度 ωB'
          : st.time === 1000
            ? `1.000 s · 焦散汇聚「${st.names[0]}」`
            : st.time === 1000 + st.gap
              ? `${(st.time / 1000).toFixed(3)} s · 焦散汇聚「${st.names[1]}」`
              : '外力已切断 · 自由水波频域演化中'

    $('kpInitVizBtn').setAttribute('aria-pressed', String(st.showInitViz))
    $('kpInitLegend').hidden = !st.showInitViz && st.excitePhase !== 'pulse'
    $('kpInitPeak').textContent = `|A|max ${fmt(st.initStats.peakHmm, 2)} mm · |ωB|max ${fmt(st.initStats.peakVmms, 1)} mm/s`
    const sequence = `1.00 s ${st.names[0]} → ${$('kpAnchorMid').textContent} → ${$('kpAnchor1').textContent}`
    $('kpPhaseNote').textContent = st.excitePhase === 'pulse'
      ? '正在激发初始波高和垂直速度，青色箭头向上，金色箭头向下。'
      : (st.exciting ? '外力已切断，水波自由演化。' : '只在起点施加一次扰动，观察水波自由成像。') + sequence

    for (const b of document.querySelectorAll('#kpViewModes [data-kpview]')) {
      b.setAttribute('aria-pressed', String(b.dataset.kpview === st.view2d))
    }
    for (const b of document.querySelectorAll('#kpInvModes [data-mode]')) {
      b.setAttribute('aria-pressed', String(b.dataset.mode === st.mode))
    }
    for (const b of document.querySelectorAll('#kpGapPresets [data-gap]')) {
      b.setAttribute('aria-pressed', String(Number(b.dataset.gap) === st.gap))
    }
    $('kpGapRange').value = String(st.gap)
    $('kpGapVal').textContent = (st.gap / 1000).toFixed(2) + ' s'
    $('kpShutterSelect').value = String(st.shutter)

    $('kpRaysBtn').setAttribute('aria-pressed', String(st.showRays))
    const inKpRoom = navigation.room === 'kunpeng'
    $('kpRayProbe').hidden = !(inKpRoom && st.showRays && st.rayProbe)
    if (st.rayProbe) {
      $('kpRayTitle').textContent = `${st.rayProbe.auto ? '最大偏移' : '选中光线'} · ${st.rayProbe.id}/55`
      $('kpRayInc').textContent = fmt(st.rayProbe.angle, 2) + '°'
      $('kpRayRef').textContent = fmt(st.rayProbe.refraction, 2) + '°'
      $('kpRayOff').textContent = fmt(st.rayProbe.offset, 2) + ' mm'
    }

    // 2D 浮层视图
    const show2d = inKpRoom && navigation.editing && st.view2d !== 'pool' && st.ready
    $('kpOverlay2d').hidden = !show2d
    if (show2d) {
      $('kpOverlay2dTitle').textContent = st.view2d === 'water'
        ? `水面高度 2D · 色标 ±${fmt(st.frame?.mm, 2)} mm`
        : '池底焦散 2D · 512 × 256 斯涅尔折射照度'
      kunpeng.draw2DCanvas($('kpCanvas2d'))
    }

    // 底部时间轴与读数
    $('kpPlayBtn').textContent = st.playing ? '⏸ 暂停' : st.time === 3000 ? '▶ 重播' : '▶ 播放'
    $('kpRate').value = String(st.playbackRate)
    $('kpTimeOut').textContent = fmt(st.time / 1000, 3) + ' s'
    $('kpClockRange').value = String(st.time)
    for (const b of document.querySelectorAll('#kpAnchors [data-at]')) {
      b.setAttribute('aria-pressed', String(Number(b.dataset.at) === st.time))
    }
    $('kpSlopeOut').textContent = st.frame ? fmt(st.frame.slope, 5) : '—'
    $('kpAmpOut').textContent = st.frame ? fmt(st.frame.mm, 2) : '—'

    $('kpPlotStatus').textContent = st.leftPoints
      ? `后台采样 ${st.totalPoints - st.leftPoints}/${st.totalPoints}`
      : '采样完成'

    if (!$('kpCurvePanel').hidden) drawCurve()
  }

  kunpeng.onChange(syncKunpengUI)
  kunpeng.onPlotChange(drawCurve)
  syncKunpengUI(kunpeng.getState())
  syncNavUI({ mode: navigation.mode, viewId: navigation.viewId, room: navigation.room })
}
