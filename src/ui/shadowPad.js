import { imageRgbaToGrid, size } from '../shanshui/sculpture.mjs'

const $ = id => document.getElementById(id)
const ink = '#202b29'
const names = ['图一', '图二', '图三', '图四']
function square(width) {
  const c = document.createElement('canvas')
  c.width = c.height = width
  return c
}

export function silhouetteCanvas(grid, paper = true) {
  const c = square(size), ctx = c.getContext('2d')
  if (paper) {
    ctx.fillStyle = '#f0eadb'
    ctx.fillRect(0, 0, size, size)
  }
  ctx.fillStyle = ink
  grid.forEach((row, y) => row.forEach((bit, x) => {
    if (bit) ctx.fillRect(x, y, 1, 1)
  }))
  return c
}

export function initShadowPad(exhibit, download, report) {
  const modal = $('ssPad'), pad = $('ssSketch'), cursor = $('ssCursor')
  const brush = pad.getContext('2d', { willReadFrequently: true })
  const width = pad.width
  const scratch = square(size).getContext('2d', { willReadFrequently: true })
  let faces = [], current = 0, eraser = false, pointer = null, last = null, busy = false
  function message(text, error = false) {
    $('ssPadNote').textContent = text
    $('ssPadNote').classList.toggle('error', error)
  }
  function face(grid) {
    const sheet = square(width)
    if (grid) {
      const ctx = sheet.getContext('2d')
      ctx.imageSmoothingEnabled = false
      ctx.drawImage(silhouetteCanvas(grid, false), 0, 0, width, width)
    }
    return { sheet, undo: [], redo: [] }
  }
  function controls() {
    $('ssUndo').disabled = !faces[current].undo.length
    $('ssRedo').disabled = !faces[current].redo.length
    $('ssMore').disabled = faces.length >= 4
    $('ssLess').disabled = faces.length <= 2
  }
  function commit() {
    const ctx = faces[current].sheet.getContext('2d')
    ctx.clearRect(0, 0, width, width)
    ctx.drawImage(pad, 0, 0)
    controls()
  }
  function show(i) {
    current = i
    const list = $('ssFaces')
    list.replaceChildren()
    for (const [j, f] of faces.entries()) {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.setAttribute('aria-pressed', String(j === i))
      btn.append(f.sheet, document.createTextNode(names[j]))
      btn.onclick = () => show(j)
      list.append(btn)
    }
    brush.clearRect(0, 0, width, width)
    brush.drawImage(faces[current].sheet, 0, 0)
    controls()
    message('每面画一个轮廓。粗而连贯的笔画更容易成像，过细或离散的线条可能缺失。')
  }
  function load() {
    faces = exhibit.getState().work.silhouettes.map(face)
    show(0)
  }
  function tool(useEraser) {
    eraser = useEraser
    $('ssPen').setAttribute('aria-pressed', String(!eraser))
    $('ssEraser').setAttribute('aria-pressed', String(eraser))
    cursor.classList.toggle('erase', eraser)
  }
  $('ssOpenPad').onclick = () => {
    exhibit.cancelSolve()
    $('ssCustomMsg').textContent = ''
    exhibit.stopMotion()
    tool(false)
    load()
    modal.showModal()
  }
  $('ssPadCancel').onclick = () => modal.close()
  modal.addEventListener('close', () => {
    if (busy) exhibit.cancelSolve()
    pointer = last = null
    cursor.hidden = true
    faces = []
    $('ssFaces').replaceChildren()
  })
  $('ssPen').onclick = () => tool(false)
  $('ssEraser').onclick = () => tool(true)
  $('ssBlank').onclick = () => { faces = [face(), face()]; tool(false); show(0) }
  $('ssLoad').onclick = load
  $('ssMore').onclick = () => { faces.push(face()); tool(false); show(faces.length - 1) }
  $('ssLess').onclick = () => { faces.splice(current, 1); show(Math.min(current, faces.length - 1)) }

  const snapshot = () => brush.getImageData(0, 0, width, width)
  function remember() {
    const f = faces[current]
    if (f.undo.length === 12) f.undo.shift()
    f.undo.push(snapshot())
    f.redo.length = 0
  }
  function restore(redo) {
    if (pointer !== null || busy) return
    const f = faces[current]
    const [src, dst] = redo ? [f.redo, f.undo] : [f.undo, f.redo]
    if (!src.length) return
    dst.push(snapshot())
    brush.putImageData(src.pop(), 0, 0)
    commit()
  }
  $('ssUndo').onclick = () => restore(false)
  $('ssRedo').onclick = () => restore(true)
  modal.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && (e.code === 'KeyZ' || e.code === 'KeyY')) {
      e.preventDefault()
      restore(e.shiftKey || e.code === 'KeyY')
    }
  })
  $('ssClear').onclick = () => {
    remember()
    brush.clearRect(0, 0, width, width)
    commit()
    tool(false)
  }
  function stroke(e) {
    const rect = pad.getBoundingClientRect()
    const x = (e.clientX - rect.left) * width / rect.width
    const y = (e.clientY - rect.top) * width / rect.height
    const radius = Number($('ssBrush').value) * 0.5
    cursor.hidden = e.pointerType === 'touch'
    cursor.style.width = cursor.style.height = 200 * radius / width + '%'
    cursor.style.left = x * 100 / width + '%'
    cursor.style.top = y * 100 / width + '%'
    if (pointer !== e.pointerId || busy) return
    brush.save()
    brush.globalCompositeOperation = eraser ? 'destination-out' : 'source-over'
    brush.lineWidth = radius * 2
    brush.lineCap = brush.lineJoin = 'round'
    brush.fillStyle = brush.strokeStyle = ink
    brush.beginPath()
    if (last) {
      brush.moveTo(last.x, last.y)
      brush.lineTo(x, y)
      brush.stroke()
    } else {
      brush.arc(x, y, radius, 0, 2 * Math.PI)
      brush.fill()
    }
    brush.restore()
    last = { x, y }
  }
  pad.onpointerdown = e => {
    if (busy || pointer !== null || e.button !== 0) return
    pointer = e.pointerId
    pad.setPointerCapture(pointer)
    remember()
    stroke(e)
  }
  pad.onpointermove = stroke
  pad.onpointerleave = () => { cursor.hidden = true }
  pad.onpointerup = pad.onpointercancel = pad.onlostpointercapture = e => {
    if (e.pointerId !== pointer) return
    if (e.type === 'pointerup') stroke(e)
    pointer = last = null
    commit()
  }
  $('ssExport').onclick = () => {
    const out = square(width), ctx = out.getContext('2d')
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, width, width)
    ctx.drawImage(pad, 0, 0)
    const filename = 'shadow-' + (current + 1) + '.png'
    out.toBlob(blob => download(filename, blob))
  }

  function readGrid(f) {
    scratch.clearRect(0, 0, size, size)
    scratch.imageSmoothingQuality = 'high'
    scratch.drawImage(f.sheet, 0, 0, size, size)
    // 格线和纸色只在 CSS 中绘制，透明区域不会误入投影。
    return imageRgbaToGrid(scratch.getImageData(0, 0, size, size).data, size, size, 'silhouette')
  }
  $('ssPadApply').onclick = async () => {
    if (busy || pointer !== null) return
    const grids = faces.map(readGrid)
    const missing = grids.findIndex(g => !g)
    if (missing !== -1) {
      show(missing)
      message(names[missing] + '是空白的，请画上轮廓。', true)
      return
    }
    busy = true
    $('ssPadApply').disabled = true
    modal.querySelector('.pad-layout').inert = modal.querySelector('.editor-tools').inert = true
    message('正在求解 ' + grids.length + ' 面刚体…')
    const result = await exhibit.applyDrawing(grids)
    busy = false
    $('ssPadApply').disabled = false
    modal.querySelector('.pad-layout').inert = modal.querySelector('.editor-tools').inert = false
    if (result.cancelled || !modal.open) return
    if (!result.ok) return message(result.message, true)
    modal.close()
    report(result)
  }
}
