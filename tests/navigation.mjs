// node --test tests/navigation.mjs
import assert from 'node:assert/strict'
import test from 'node:test'
import { PerspectiveCamera, Vector3 } from 'three'
import { createNavigation, VIEWPOINTS } from '../src/museum/navigation.js'
import { bounds, colliders, planRoute, walk } from '../src/museum/floorplan.js'

function checkPath(from, to) {
  const route = planRoute(from, to)
  const previous = from.clone(), sample = new Vector3()
  const limit = Math.hypot(route.length, from.y - to.y) / 250
  for (let i = 0; i <= 250; i++) {
    route.sample(i / 250, sample)
    const { x, y, z } = sample
    assert.ok(x >= bounds.minX && x <= bounds.maxX && z >= bounds.minZ && z <= bounds.maxZ)
    assert.ok(y >= bounds.minY - 1e-8 && y <= bounds.maxY + 1e-8)
    if (Math.abs(Math.abs(x) - 4.6) < 0.23) assert.ok(z > -2.36 && z < 3.76 && y < 4.72)
    for (const b of colliders) {
      assert.ok(x <= b.minX || x >= b.maxX || z <= b.minZ || z >= b.maxZ)
    }
    assert.ok(previous.distanceTo(sample) <= limit + 0.001)
    previous.copy(sample)
  }
  assert.ok(sample.distanceTo(to) < 1e-8)
}

test('任意导览机位间按弧长穿过门洞，包括重选同一机位', () => {
  for (const a of Object.values(VIEWPOINTS)) {
    for (const b of Object.values(VIEWPOINTS)) checkPath(a.pos, b.pos)
  }
})

test('从雕塑、纸幕、水箱背后及贴墙位置进入和退出编辑', () => {
  for (const [x, z] of [[-11.8, -2.3], [-8, -4.5], [-13.4, 0], [11, -2], [14, 0], [9.8, 1], [5.1, 7]]) {
    const pos = new Vector3(x, 1.6, z)
    const view = (x > 0 ? VIEWPOINTS.kunpeng : VIEWPOINTS.shanshui).pos
    checkPath(pos, view)
    checkPath(view, pos)
  }
})

test('低帧率下斜向快走沿隔墙滑行，进门后不被吸回', () => {
  const p = new Vector3(3, 2.35, 6)
  walk(p, 4, -2)
  assert.ok(p.x <= 3.85 && p.x >= 3.75)
  assert.ok(Math.abs(p.z - 4) < 1e-6)
  walk(p, 3, -2)
  assert.ok(p.x > 5.1 && p.z < 2.01)
  const top = VIEWPOINTS.tankTop.pos.clone()
  walk(top, 0, -0.3)
  assert.ok(top.distanceTo(VIEWPOINTS.tankTop.pos) < 0.03)
})

test('转角只取决于鼠标行程，停手后没有跨帧余量', t => {
  globalThis.window = new EventTarget()
  globalThis.document = new EventTarget()
  t.after(() => {
    delete globalThis.window
    delete globalThis.document
  })
  const canvas = Object.assign(new EventTarget(), {
    classList: { toggle() {} }, focus() {},
    requestPointerLock(options) {
      this.options = options
      document.pointerLockElement = this
      document.dispatchEvent(new Event('pointerlockchange'))
    }
  })
  const cam = new PerspectiveCamera()
  const nav = createNavigation(cam, canvas)
  nav.setMode('free')
  assert.deepEqual(canvas.options, { unadjustedMovement: true })
  const start = cam.rotation.clone()
  function mouse(movementX, movementY) {
    document.dispatchEvent(Object.assign(new Event('mousemove'), { movementX, movementY }))
  }
  function check(dx, dy) {
    assert.ok(Math.abs(start.y - cam.rotation.y - dx * 0.0026) < 1e-10)
    assert.ok(Math.abs(start.x - cam.rotation.x - dy * 0.0026) < 1e-10)
  }
  for (const hz of [30, 60, 144]) {
    for (const samples of [1, 4, 20]) {
      for (let i = 1; i <= samples; i++) {
        mouse(240 / samples, 120 / samples)
        nav.update(1 / hz)
        check(240 * i / samples, 120 * i / samples)
      }
      nav.update(0.1)
      check(240, 120)
      // 两次事件落在同一帧，反向行程也要完整抵消。
      mouse(-320, -180)
      mouse(80, 60)
      nav.update(1 / hz)
      check(0, 0)
    }
  }
})
