import * as THREE from 'three'

// 导览用光标，第一人称用中心准星。浏览器锁定指针后 clientX/Y 仍停在锁定前的位置。
export function createInteraction({ camera, canvas, navigation, shanshui, kunpeng, invalidate }) {
  const rooms = { shanshui, kunpeng }
  const ray = new THREE.Raycaster()
  const ndc = new THREE.Vector2()
  const reticle = document.getElementById('reticle')
  const prompt = document.getElementById('aimPrompt')
  let hover = null
  let press = null

  function pick(e) {
    const exhibit = rooms[navigation.room]
    if (!exhibit) return null
    if (navigation.looking) ndc.set(0, 0)
    else {
      const box = canvas.getBoundingClientRect()
      ndc.set(2 * (e.clientX - box.left) / box.width - 1, 1 - 2 * (e.clientY - box.top) / box.height)
    }
    ray.setFromCamera(ndc, camera)
    return exhibit.pick(ray)
  }

  function focus(target) {
    if (hover === target) return
    invalidate()
    hover?.hover?.(false)
    hover = target
    hover?.hover?.(true)
    canvas.style.cursor = hover?.drag ? 'grab' : hover ? 'pointer' : ''
    reticle.classList.toggle('on-target', !!hover)
    prompt.textContent = hover ? (hover.drag ? hover.label : '点击' + hover.label) : ''
  }

  canvas.addEventListener('pointerdown', e => {
    if (e.button !== 0 || !e.isPrimary || press) return
    const action = pick(e)
    press = { id: e.pointerId, x: e.clientX, y: e.clientY, action, moved: false }
    if (document.pointerLockElement !== canvas) canvas.setPointerCapture(e.pointerId)
    if (!action) return
    focus(action)
    if (action.drag) {
      navigation.setManipulating(true)
      action.start()
      canvas.style.cursor = 'grabbing'
    }
  }, true)

  canvas.addEventListener('pointermove', e => {
    if (!press) {
      if (!navigation.looking && e.pointerType !== 'touch') focus(pick(e))
      return
    }
    if (e.pointerId !== press.id) return
    const locked = document.pointerLockElement === canvas
    const dx = locked ? e.movementX : e.clientX - press.x
    const dy = locked ? e.movementY : e.clientY - press.y
    if (press.action?.drag) {
      press.x = e.clientX
      press.y = e.clientY
      if (dx || dy) press.action.drag(dx, dy, e.shiftKey)
    } else if (press.moved || Math.hypot(dx, dy) > 5) {
      press.moved = true
      if (!press.action && !locked) navigation.dragView(dx, dy)
      press.x = e.clientX
      press.y = e.clientY
    }
  })
  canvas.addEventListener('pointerleave', () => {
    if (!navigation.looking && !press) focus(null)
  })

  function cancel() {
    if (press?.action?.drag) {
      navigation.setManipulating(false)
      press.action.end()
    }
    press = null
    focus(null)
  }
  window.addEventListener('pointercancel', cancel)
  window.addEventListener('blur', cancel)
  document.addEventListener('pointerlockchange', cancel)
  window.addEventListener('pointerup', e => {
    if (!press || e.pointerId !== press.id || e.button !== 0) return
    const { action, moved } = press
    cancel()
    if (moved || action?.drag || action !== pick(e)) return
    if (action?.select) action.select()
    else if (action) navigation.setEditing(true)
    else if (!navigation.editing && !navigation.looking && e.pointerType === 'mouse') navigation.setMode('free')
  })

  navigation.onChange(() => focus(null))
  function update() {
    // 漫游时即使鼠标不动，WASD 也可能改变准星指向的对象。
    if (navigation.looking && !press) {
      camera.updateMatrixWorld()
      focus(pick())
    }
  }

  function getStationScreenPos() {
    const exhibit = rooms[navigation.room]
    if (!exhibit) return null
    const p = exhibit.station.hit.getWorldPosition(new THREE.Vector3()).project(camera)
    const box = canvas.getBoundingClientRect()
    return { x: box.left + (p.x + 1) * box.width / 2, y: box.top + (1 - p.y) * box.height / 2 }
  }

  return { update, getStationScreenPos }
}
