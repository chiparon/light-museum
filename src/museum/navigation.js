import * as THREE from 'three'
import { bounds, canTravel, planRoute, walk } from './floorplan.js'

// 五个精心构图的答辩导览机位
export const VIEWPOINTS = {
  overview: {
    id: 'overview',
    label: '序厅总览',
    room: 'overview',
    pos: new THREE.Vector3(0.0, 2.35, 7.35),
    target: new THREE.Vector3(0.0, 2.05, -2.2)
  },
  shanshui: {
    id: 'shanshui',
    label: '一号厅 · 山水',
    room: 'shanshui',
    pos: new THREE.Vector3(-10.55, 2.53, 6.45),
    target: new THREE.Vector3(-10.1, 1.87, -0.3)
  },
  console: {
    id: 'console',
    label: '山水控制台',
    room: 'shanshui',
    pos: new THREE.Vector3(-11.2, 2.1, 4.97),
    target: new THREE.Vector3(-10.38, 1.66, 0.25)
  },
  kunpeng: {
    id: 'kunpeng',
    label: '二号厅 · 鲲鹏',
    room: 'kunpeng',
    pos: new THREE.Vector3(10.05, 3.86, 4.7),
    target: new THREE.Vector3(11.0, 1.0, -0.42)
  },
  tankTop: {
    id: 'tankTop',
    label: '水箱俯视',
    room: 'kunpeng',
    pos: new THREE.Vector3(11.0, 4.43, 1.18),
    target: new THREE.Vector3(11.0, 0.8, -0.3)
  }
}

const { clamp, lerp } = THREE.MathUtils
const PITCH_LIMIT = Math.PI / 2 - 0.05
const MOUSE_RADIANS = 0.0026
const WALK = 6.2, RUN = 10.5
const movementKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'])

// 所有视角都使用同一套 YXZ 朝向。切换控制方式不重建相机，也不猜测一个新的观察点。
function viewpoint(vp) {
  const d = vp.target.clone().sub(vp.pos)
  return {
    position: vp.pos, yaw: Math.atan2(-d.x, -d.z),
    pitch: Math.atan2(d.y, Math.hypot(d.x, d.z)),
    pivot: vp.room === 'overview' ? null : vp.target
  }
}

export function createNavigation(camera, canvas) {
  const initial = viewpoint(VIEWPOINTS.overview)
  const eye = camera.position
  eye.copy(initial.position)
  let yaw = initial.yaw, pitch = initial.pitch, pivot = null
  camera.rotation.set(pitch, yaw, 0, 'YXZ')
  let mode = 'guided', viewId = 'overview'
  let transition = null, saved = null
  let manipulating = false, locked = false
  const keys = new Set(), listeners = new Set()
  const candidate = new THREE.Vector3()
  let zoom = 0
  let cursor = null, lockOrigin = null
  const looking = () => mode === 'free' && !saved
  const room = (x = eye.x) => x < -4.6 ? 'shanshui' : x > 4.6 ? 'kunpeng' : 'overview'
  let lastRoom = room()
  function notify() {
    lastRoom = room()
    for (const fn of listeners) fn({ mode, viewId, room: lastRoom, editing: !!saved, travelling: !!transition })
  }

  function clearInput() {
    keys.clear()
    zoom = 0
  }
  function releaseMouse() {
    if (document.pointerLockElement === canvas) document.exitPointerLock()
  }
  async function captureMouse() {
    canvas.focus({ preventScroll: true })
    if (!canvas.requestPointerLock || document.pointerLockElement === canvas) return
    lockOrigin = cursor
    try {
      // 优先使用原始鼠标位移，避免系统的「提高指针精确度」随手速改变转角。
      await canvas.requestPointerLock({ unadjustedMovement: true })
    } catch (error) {
      if (looking() && (error.name === 'NotSupportedError' || error.name === 'TypeError')) {
        try {
          await canvas.requestPointerLock()
          return
        } catch {
          // 嵌入页可能禁用指针锁定，继续使用画布内的坐标差。
        }
      }
      lockOrigin = null
    }
  }
  function syncMode() {
    clearInput()
    canvas.classList.toggle('looking', looking())
    if (looking()) captureMouse()
    else releaseMouse()
    notify()
  }

  function travel(dest, durationMs) {
    clearInput()
    const route = planRoute(eye.clone(), dest.position)
    const angle = dest.yaw - yaw
    const delta = Math.atan2(Math.sin(angle), Math.cos(angle))
    const turn = Math.hypot(delta, dest.pitch - pitch)
    const dx = dest.position.x - eye.x
    const targetRoom = room(dest.position.x)
    // 过门洞时平视下一件作品，抵达水箱上方才进入俯视。用偏航角的短弧，
    // 不在镜头前插值一个可能穿过相机的 lookAt 目标。
    let through = null
    let turnTime = turn * 0.52
    if (Math.abs(dx) > 7 && room() !== targetRoom && !saved) {
      const heading = -Math.sign(dx) * (targetRoom === 'overview' ? 0.65 : 1.28)
      const angle = heading - yaw
      const via = Math.atan2(Math.sin(angle), Math.cos(angle))
      const tilt = targetRoom === 'kunpeng' ? -0.21 : -0.08
      const sweep = Math.max(Math.hypot(via, pitch - tilt), Math.hypot(delta - via, dest.pitch - tilt))
      if (sweep < 2.1) {
        through = { yaw: yaw + via, pitch: tilt }
        turnTime = 1.18 * sweep
      }
    }
    const duration = durationMs != null ? durationMs / 1000 :
      Math.max(0.42, 0.33 + route.length * 0.078, turnTime, Math.abs(dest.position.y - eye.y) * 0.24)
    transition = { route, dest, yaw, pitch, delta, through, duration, elapsed: 0 }
    pivot = null
  }

  function goToView(id, durationMs) {
    if (!Object.hasOwn(VIEWPOINTS, id)) return
    saved = null
    mode = 'guided'
    viewId = id
    travel(viewpoint(VIEWPOINTS[id]), durationMs)
    syncMode()
  }

  function setMode(nextMode) {
    if (!['guided', 'free'].includes(nextMode)) return
    if (saved) {
      mode = nextMode
      setEditing(false, nextMode === 'free')
      return
    }
    if (mode === nextMode) return
    mode = nextMode
    transition = null
    pivot = null
    if (VIEWPOINTS[viewId].room !== room()) viewId = room()
    syncMode()
  }

  function setEditing(open, resume = true) {
    if (open === !!saved || manipulating) return
    if (open) {
      if (room() === 'overview') return
      saved = { position: eye.clone(), yaw, pitch, pivot }
      const preset = VIEWPOINTS[viewId]
      const preview = mode === 'guided' && preset.room === room() ? preset : VIEWPOINTS[room()]
      travel(viewpoint(preview))
    } else {
      const dest = saved
      saved = null
      if (!resume) mode = 'guided'
      travel(dest)
      transition.returning = true
    }
    syncMode()
  }

  function setManipulating(active) {
    manipulating = active
    clearInput()
  }

  document.addEventListener('pointerlockchange', () => {
    const wasLocked = locked
    locked = document.pointerLockElement === canvas
    if (!locked) cursor = lockOrigin = null
    if (locked && !looking()) releaseMouse()
    if (wasLocked && !locked && looking()) setMode('guided')
  })
  window.addEventListener('keydown', e => {
    if (saved || manipulating || e.ctrlKey || e.altKey || e.metaKey || e.isComposing || e.defaultPrevented) return
    if (e.target instanceof Element && e.target.closest('input, textarea, select, [contenteditable], dialog')) return
    if (e.code === 'Escape' && looking()) return setMode('guided')
    if (e.code === 'KeyM' && !e.repeat) return setMode(looking() ? 'guided' : 'free')
    if (movementKeys.has(e.code)) {
      e.preventDefault()
      if (e.repeat && !keys.has(e.code)) return
      if (!looking()) setMode('free')
      keys.add(e.code)
      if (e.shiftKey) keys.add('Shift')
    } else if (e.key === 'Shift') keys.add('Shift')
  })
  window.addEventListener('keyup', e => {
    keys.delete(e.code)
    if (e.key === 'Shift') keys.delete('Shift')
  })
  window.addEventListener('blur', () => {
    cursor = null
    clearInput()
    if (looking()) setMode('guided')
  })

  // 只限制可达的俯仰角，在极点反向移动时立即生效。
  function limitPitch(value) {
    if (!pivot || looking()) return clamp(value, -PITCH_LIMIT, PITCH_LIMIT)
    const r = eye.distanceTo(pivot)
    const angleAt = y => Math.asin(clamp((pivot.y - y) / r, -1, 1))
    return clamp(value, Math.max(-PITCH_LIMIT, angleAt(bounds.maxY)), Math.min(PITCH_LIMIT, angleAt(bounds.minY)))
  }
  // 一次位移只转换一次角度。转头不使用帧时长、速度上限或跨帧积累。
  function turn(dx, dy, sensitivity = MOUSE_RADIANS) {
    if (saved || manipulating || (transition?.returning && looking())) return
    if (!Number.isFinite(dx + dy) || (!dx && !dy)) return
    if (transition) {
      transition = null
      notify()
    }
    const deltaYaw = -dx * sensitivity
    const nextPitch = limitPitch(pitch - dy * sensitivity)
    if (!pivot || looking()) {
      yaw += deltaYaw
      pitch = nextPitch
      return
    }
    // 环绕有位置变化，在同一事件内分段检查弧线是否撞墙，不把余量留到下一帧。
    const radius = eye.distanceTo(pivot)
    const deltaPitch = nextPitch - pitch
    const steps = Math.ceil(Math.max(Math.abs(deltaYaw), Math.abs(deltaPitch)) / Math.min(0.08, 0.36 / radius))
    for (let i = 0; i < steps; i++) {
      if (deltaYaw) orbit(yaw + deltaYaw / steps, pitch, radius)
      if (deltaPitch) orbit(yaw, pitch + deltaPitch / steps, radius)
    }
  }
  document.addEventListener('mousemove', e => {
    const prev = cursor
    const captured = document.pointerLockElement === canvas
    if (!captured) cursor = { x: e.clientX, y: e.clientY, canvas: e.target === canvas }
    if (!looking() || manipulating) return
    if (captured) {
      const dx = e.movementX, dy = e.movementY
      if (!dx && !dy) return
      // 部分 Windows 浏览器锁定时先把系统光标移到窗口中心，此回报不是实际转头。
      const origin = lockOrigin
      lockOrigin = null
      if (origin && Math.hypot(dx, dy) > 32 &&
          Math.hypot(origin.x + dx - innerWidth / 2, origin.y + dy - innerHeight / 2) < 3) return
      turn(dx, dy)
    } else {
      if (!cursor.canvas || !prev?.canvas) return
      turn(cursor.x - prev.x, cursor.y - prev.y)
    }
  })
  canvas.addEventListener('mouseleave', () => { cursor = null })
  canvas.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch' && looking()) turn(e.movementX, e.movementY, 0.005)
  })
  function dragView(dx, dy) {
    if (mode === 'guided') turn(dx, pivot ? -dy : dy)
  }
  canvas.addEventListener('wheel', e => {
    if (saved || manipulating) return
    e.preventDefault()
    const units = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1
    if (zoom * e.deltaY > 0) zoom = 0
    zoom = clamp(zoom - e.deltaY * units * (looking() ? 0.002 : 0.004), -1.5, 1.5)
    if (looking()) zoom = clamp(zoom, bounds.minY - eye.y, bounds.maxY - eye.y)
  }, { passive: false })

  // 有展品焦点时沿轨道环绕。无焦点（序厅或刚退出漫游）只在原位转头。
  function orbit(nextYaw, nextPitch, radius) {
    if (radius < 1.35 || radius > 10.5) return
    const h = radius * Math.cos(nextPitch)
    candidate.set(pivot.x + h * Math.sin(nextYaw), pivot.y - radius * Math.sin(nextPitch), pivot.z + h * Math.cos(nextYaw))
    if (candidate.y < bounds.minY - 1e-8 || candidate.y > bounds.maxY + 1e-8 || !canTravel(eye, candidate)) return
    if (Math.abs(candidate.x) < 5.1) return
    eye.copy(candidate)
    yaw = nextYaw
    pitch = nextPitch
  }
  function manual(dt) {
    const limit = Math.min(0.26, dt * 4.8)
    const step = clamp(zoom, -limit, limit)
    zoom -= step
    if (step) {
      if (looking()) eye.y = clamp(eye.y + step, bounds.minY, bounds.maxY)
      else if (pivot) orbit(yaw, pitch, eye.distanceTo(pivot) - step)
      else walk(eye, -step * Math.sin(yaw), -step * Math.cos(yaw))
    }
    if (!looking()) return
    const forward = Number(keys.has('KeyW') || keys.has('ArrowUp')) - Number(keys.has('KeyS') || keys.has('ArrowDown'))
    const side = Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft'))
    if (forward || side) {
      const speed = (keys.has('Shift') ? RUN : WALK) * dt / Math.hypot(forward, side)
      const c = Math.cos(yaw), s = Math.sin(yaw)
      walk(eye, (side * c - forward * s) * speed, -(forward * c + side * s) * speed)
    }
  }

  function update(dt) {
    // 用户接管时从上一实际画面继续，不追赶掉帧期间错过的运镜。
    // 点击“继续漫游”后，锁定光标产生的细小移动不能把人留在预览机位。
    if (transition?.returning && looking()) {
      zoom = 0
    } else if (transition && !saved && (zoom || keys.size)) {
      transition = null
      notify()
    }
    if (transition) {
      const tr = transition
      tr.elapsed += Math.min(dt, 0.055)
      const t = tr.duration <= 0 ? 1 : clamp(tr.elapsed / tr.duration, 0, 1)
      const u = t * t * (3 - 2 * t)
      tr.route.sample(u, eye)
      if (tr.through) {
        const enter = THREE.MathUtils.smoothstep(t, 0, 0.44)
        const exit = THREE.MathUtils.smoothstep(t, 0.56, 1)
        yaw = lerp(lerp(tr.yaw, tr.through.yaw, enter), tr.yaw + tr.delta, exit)
        pitch = lerp(lerp(tr.pitch, tr.through.pitch, enter), tr.dest.pitch, exit)
      } else {
        yaw = tr.yaw + tr.delta * u
        pitch = lerp(tr.pitch, tr.dest.pitch, u)
      }
      if (t === 1) {
        transition = null
        pivot = tr.dest.pivot
        notify()
      }
    } else if (!saved && !manipulating) manual(dt)
    camera.rotation.set(pitch, yaw, 0, 'YXZ')
    if (room() !== lastRoom) notify()
  }

  return {
    get mode() { return mode },
    get viewId() { return viewId },
    get room() { return room() },
    get transitioning() { return !!transition },
    get editing() { return !!saved },
    get looking() { return looking() },
    get pose() { return { position: eye.toArray(), direction: camera.getWorldDirection(new THREE.Vector3()).toArray() } },
    goToView, setMode, setEditing, setManipulating, dragView, update,
    onChange(fn) {
      listeners.add(fn)
      return () => listeners.delete(fn)
    }
  }
}
