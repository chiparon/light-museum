import './ui/styles.css'
import * as THREE from 'three'
import { buildMuseumArchitecture } from './museum/architecture.js'
import { createNavigation } from './museum/navigation.js'
import { createInteraction } from './museum/interaction.js'
import { createShanshuiExhibit } from './shanshui/exhibit.js'
import { createKunpengExhibit } from './kunpeng/exhibit.js'
import { initMuseumHUD } from './ui/hud.js'

const canvas = document.getElementById('museum-canvas')

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: true
})
renderer.outputColorSpace = THREE.SRGBColorSpace
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.08

const scene = new THREE.Scene()
scene.background = new THREE.Color(0x131619)
scene.fog = new THREE.FogExp2(0x131619, 0.018)

const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.1, 80)
let dirty = true
function invalidate() { dirty = true }

// 1. 构建东方极简美术馆建筑空间
buildMuseumArchitecture(scene)

// 2. 双模式导航（导览运镜 / 自由漫游 WASD）
const navigation = createNavigation(camera, canvas)

// 3. 一号展间：《山水 · 刚体光影厅》
const shanshui = createShanshuiExhibit(scene, camera, canvas)

// 4. 二号展间：《鲲鹏 · 北冥水镜厅》
const kunpeng = createKunpengExhibit(scene, camera)
const interaction = createInteraction({ camera, canvas, navigation, shanshui, kunpeng, invalidate })
shanshui.onChange(invalidate)
kunpeng.onChange(invalidate)

// 5. 展间级按需休眠与激活
function syncRoomActivation(room) {
  shanshui.setRoomActive(room === 'shanshui')
  kunpeng.setRoomActive(room === 'kunpeng')
}
navigation.onChange(({ room }) => syncRoomActivation(room))
syncRoomActivation(navigation.room)

// 6. 极简博物馆 HUD 与完整控制台
initMuseumHUD({ navigation, shanshui, kunpeng, canvas, renderStill })

// 暴露只读调试句柄，便于端到端自动化验收与魔球屏幕坐标验证
window.__MUSEUM__ = {
  navigation,
  shanshui,
  kunpeng,
  getOrbScreenPos: shanshui.getOrbScreenPos,
  getStationScreenPos: interaction.getStationScreenPos
}

// 同一台相机缓动到编辑区构图，拾取和屏幕显示始终用同一个投影矩阵。
const framing = new THREE.Vector3()
const source = new THREE.Vector3()
const goal = new THREE.Vector3()
let progress = 1
function measureFrame() {
  const w = window.innerWidth, h = window.innerHeight
  const panel = document.querySelector('.exhibit-drawer:not([hidden])')
  const stacked = panel && w <= 760 && h > 540
  const inset = panel && !stacked ? w - panel.offsetLeft + 12 : 0
  const minAspect = navigation.viewId === 'tankTop' ? 1.44 : 1.28
  let scale = Math.max(1, minAspect * h / Math.max(1, w - inset))
  let dy = 0
  if (stacked) {
    const top = 105, bottom = panel.offsetTop - 8
    dy = (h - bottom - top) / 2
    scale = Math.max(scale, 0.78 * h / Math.max(110, bottom - top))
  }
  const fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(Math.PI * 23 / 180) * scale))
  if (goal.x === fov && goal.y === inset / 2 && goal.z === dy) return
  source.copy(framing)
  goal.set(fov, inset / 2, dy)
  progress = 0
}
function project() {
  const w = window.innerWidth, h = window.innerHeight
  camera.fov = framing.x
  camera.setViewOffset(w, h, framing.y, framing.z, w, h)
  invalidate()
}
navigation.onChange(measureFrame)
const panelObserver = new ResizeObserver(measureFrame)
document.querySelectorAll('.exhibit-drawer').forEach(panel => panelObserver.observe(panel))
let nativeRatio, motionRatio, slowFrames = 0, fastFrames = 0
function resize() {
  nativeRatio = Math.min(window.devicePixelRatio || 1, 2)
  motionRatio = nativeRatio
  slowFrames = fastFrames = 0
  renderer.setPixelRatio(nativeRatio)
  renderer.setSize(window.innerWidth, window.innerHeight)
  measureFrame()
  framing.copy(goal)
  progress = 1
  project()
}
resize()
window.addEventListener('resize', resize)
canvas.addEventListener('webglcontextrestored', invalidate)
document.addEventListener('visibilitychange', invalidate)

// 只在持续掉帧时降低运动画面的绘制分辨率。停下或导出立即恢复，光学场一直是 512 × 256。
function draw(ratio) {
  if (renderer.getPixelRatio() !== ratio) renderer.setPixelRatio(ratio)
  renderer.render(scene, camera)
  dirty = false
}
function renderStill() { draw(nativeRatio) }

let prevTime = performance.now()
let lastMotion = -Infinity, lastDraw = -Infinity
const lastPosition = new THREE.Vector3()
const lastRotation = new THREE.Quaternion()
function animate(now) {
  requestAnimationFrame(animate)
  const consecutive = lastMotion === prevTime
  const dt = THREE.MathUtils.clamp((now - prevTime) / 1000, 0, 0.12)
  prevTime = now

  navigation.update(dt)
  if (progress < 1) {
    progress = Math.min(1, progress + Math.min(dt, 0.055) / 0.34)
    framing.lerpVectors(source, goal, progress * progress * (3 - 2 * progress))
    project()
  }
  if (shanshui.update(dt, now)) invalidate()
  kunpeng.update(dt, now)
  interaction.update()

  const moved = !camera.position.equals(lastPosition) || !camera.quaternion.equals(lastRotation)
  if (moved || dirty) {
    lastPosition.copy(camera.position)
    lastRotation.copy(camera.quaternion)
    slowFrames = consecutive && dt > 0.045 ? slowFrames + 1 : 0
    fastFrames = consecutive && dt < 0.021 ? fastFrames + 1 : 0
    if (slowFrames >= 3) {
      motionRatio = Math.max(0.45, motionRatio * Math.sqrt(0.029 / dt))
      slowFrames = 0
    } else if (fastFrames >= 60) {
      motionRatio = Math.min(nativeRatio, motionRatio * 1.25)
      fastFrames = 0
    }
    lastMotion = lastDraw = now
    draw(motionRatio)
  } else if (now - lastMotion > 180 && renderer.getPixelRatio() !== nativeRatio) {
    renderStill()
    lastDraw = now
  } else if (navigation.room === 'shanshui' && now - lastDraw > 100 && motionRatio === nativeRatio) {
    // 仅一号厅的晶球有待机呼吸光。静止的序厅和水箱复用上一帧。
    renderStill()
    lastDraw = now
  }
}
requestAnimationFrame(animate)
