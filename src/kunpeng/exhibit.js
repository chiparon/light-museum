import * as THREE from 'three'
import { createStation, slab } from '../museum/station.js'
import libraryData from './library.json'
import { W, H, N, DX, DEPTH, ETA, createOptics, decodeMask } from './optics.js'

const WATER_VERT = `
uniform sampler2D uHeightMap;
uniform float uHeightScale;
uniform float uTopoMix;
varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vNormalWorld;
varying float vHeightNorm;

void main() {
  vUv = uv;
  float h = texture2D(uHeightMap, uv).r;
  float hL = texture2D(uHeightMap, uv - vec2(1.0 / 512.0, 0.0)).r;
  float hR = texture2D(uHeightMap, uv + vec2(1.0 / 512.0, 0.0)).r;
  float hD = texture2D(uHeightMap, uv - vec2(0.0, 1.0 / 256.0)).r;
  float hU = texture2D(uHeightMap, uv + vec2(0.0, 1.0 / 256.0)).r;

  float disp = h * uHeightScale;
  vec3 pos = position + vec3(0.0, disp, 0.0);

  // 计算扰动水面的真实法线（水箱长 4m 宽 2m）
  float dHx = (hR - hL) * uHeightScale / (2.0 * (4.0 / 512.0));
  float dHz = (hU - hD) * uHeightScale / (2.0 * (2.0 / 256.0));
  vec3 nLocal = normalize(vec3(-dHx * 1.4, 1.0, -dHz * 1.4));

  vec4 wp = modelMatrix * vec4(pos, 1.0);
  vWorldPos = wp.xyz;
  vNormalWorld = normalize(mat3(modelMatrix) * nLocal);
  vHeightNorm = clamp(h * 110.0, -1.0, 1.0);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`

const WATER_FRAG = `
uniform vec3 uCamPos;
uniform float uTopoMix;
uniform float uPulseGlow;
varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vNormalWorld;
varying float vHeightNorm;

void main() {
  vec3 N = normalize(vNormalWorld);
  vec3 V = normalize(uCamPos - vWorldPos);
  vec3 L = normalize(vec3(0.12, 0.96, 0.25));
  vec3 H = normalize(L + V);

  float NdV = max(dot(N, V), 0.0);
  float fresnel = pow(1.0 - NdV, 3.4);
  float spec = pow(max(dot(N, H), 0.0), 140.0) * 0.95;
  float sheen = pow(max(dot(N, H), 0.0), 22.0) * 0.16;

  // 正常北冥清澈水面色（通透，不遮挡池底焦散）
  vec3 baseCol = mix(vec3(0.05, 0.24, 0.30), vec3(0.46, 0.80, 0.82), fresnel * 0.72);
  baseCol += vec3(0.88, 0.96, 0.96) * (spec + sheen);

  // 初始波高 A 地形色标（青蓝波峰 / 暖金波谷）
  vec3 topoPos = vec3(0.28, 0.92, 0.84);
  vec3 topoNeg = vec3(0.95, 0.56, 0.22);
  vec3 topoMid = vec3(0.08, 0.26, 0.32);
  vec3 topoCol = vHeightNorm >= 0.0
    ? mix(topoMid, topoPos, pow(vHeightNorm, 0.72))
    : mix(topoMid, topoNeg, pow(-vHeightNorm, 0.72));

  // 细微等高线感
  float contour = smoothstep(0.92, 0.99, abs(sin(vHeightNorm * 14.0)));
  topoCol += vec3(0.22, 0.32, 0.30) * contour * 0.35;

  vec3 col = mix(baseCol, topoCol + vec3(0.28, 0.40, 0.38) * spec * 0.6, uTopoMix);
  col += vec3(0.24, 0.62, 0.58) * uPulseGlow * (0.28 + 0.55 * abs(vHeightNorm));

  float alpha = mix(0.12 + fresnel * 0.30 + spec * 0.32, 0.64 + 0.22 * abs(vHeightNorm), uTopoMix);
  gl_FragColor = vec4(col, clamp(alpha, 0.18, 0.88));
}
`

// 伪彩查表（与 kun-peng/Kun-Peng/index.html 保持完全一致的北冥深青→青碧→暖金焦散色标）
function buildCausticPalette() {
  const palette = new Uint8ClampedArray(4096 * 3)
  const colors = [[2, 18, 44], [3, 25, 54], [7, 90, 118], [83, 215, 204], [255, 251, 220]]
  const stops = [-0.28, -0.12, 0.032, 0.155, 0.37]
  for (let i = 0; i < 4096; i++) {
    const value = i / 4095 * 0.65 - 0.28
    let j = 0
    while (j < 3 && value > stops[j + 1]) j++
    const a = (value - stops[j]) / (stops[j + 1] - stops[j])
    for (let c = 0; c < 3; c++) palette[3 * i + c] = colors[j][c] + (colors[j + 1][c] - colors[j][c]) * a
  }
  const shade = new Float64Array(N)
  for (let i = 0; i < N; i++) {
    const x = (i % W) / W - 0.5, y = Math.floor(i / W) / H - 0.5
    shade[i] = 0.012 - 0.095 * (x * x + y * y) - 0.012 * y + 0.005 * Math.cos(8 * x + 4 * y)
  }
  return { palette, shade }
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))

// 手绘画布、FFT 和光路都从远端向近端排列图像行。Three 平面的默认 V 方向
// 正好相反，在建模时统一两层网格的 UV，计算和导出仍使用原始数组。
function poolPlane(width, depth, nx = 1, nz = 1) {
  const geometry = new THREE.PlaneGeometry(width, depth, nx, nz)
  const uv = geometry.getAttribute('uv')
  for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i))
  return geometry.rotateX(-Math.PI / 2)
}

export function createKunpengExhibit(scene, camera) {
  const root = new THREE.Group()
  root.name = 'KunpengExhibit'
  scene.add(root)

  const TANK_CENTER = new THREE.Vector3(11.0, 0, -0.5)
  const TANK_W = 4.0
  const TANK_D = 2.0
  const PLINTH_H = 0.56
  const WATER_H = 1.12 // 视觉比例舒展的水柱深度
  const GLASS_H = 1.32
  const FLOOR_Y = PLINTH_H + 0.026
  const WATER_Y = PLINTH_H + WATER_H

  const tankGroup = new THREE.Group()
  tankGroup.position.copy(TANK_CENTER)
  root.add(tankGroup)

  // 1. 深玄武岩水箱展台基座
  const basaltMat = new THREE.MeshStandardMaterial({ color: 0x1d2124, roughness: 0.74, metalness: 0.12 })
  const darkRevealMat = new THREE.MeshStandardMaterial({ color: 0x0d1012, roughness: 0.9 })
  const metalTrimMat = new THREE.MeshStandardMaterial({ color: 0x384348, roughness: 0.35, metalness: 0.72 })

  const plinthSub = new THREE.Mesh(new THREE.BoxGeometry(TANK_W + 0.14, 0.12, TANK_D + 0.14), darkRevealMat)
  plinthSub.position.y = 0.06
  tankGroup.add(plinthSub)

  const plinthMain = new THREE.Mesh(new THREE.BoxGeometry(TANK_W + 0.32, PLINTH_H - 0.12, TANK_D + 0.32), basaltMat)
  plinthMain.position.y = 0.12 + (PLINTH_H - 0.12) / 2
  tankGroup.add(plinthMain)

  // 正面突出一段斜面操作区，屏幕上沿与池底接近齐平，不遮挡焦散图像。
  slab(tankGroup, darkRevealMat, [1.61, 0.12, 0.5], [0, 0.06, 1.25])
  const consoleBase = slab(tankGroup, basaltMat, [1.72, 0.19, 0.54], [0, 0.215, 1.31])
  slab(tankGroup, basaltMat, [1.64, 0.12, 0.28], [0, 0.42, 1.23])
  const station = createStation(tankGroup, {
    kind: 'image', width: 1.57, center: [0, 0.484, 1.377], tilt: 0.99
  })

  // 池底金属收边框
  const rimFrame = new THREE.Mesh(new THREE.BoxGeometry(TANK_W + 0.08, 0.03, TANK_D + 0.08), metalTrimMat)
  rimFrame.position.y = PLINTH_H + 0.005
  tankGroup.add(rimFrame)

  // 2. 池底实时焦散显示平面（512×256 RGBA DataTexture，保留原始 float64 power 不受篡改）
  const { palette, shade } = buildCausticPalette()
  const causticRGBA = new Uint8Array(N * 4)
  const causticTex = new THREE.DataTexture(causticRGBA, W, H, THREE.RGBAFormat)
  causticTex.magFilter = THREE.LinearFilter
  causticTex.minFilter = THREE.LinearFilter
  causticTex.flipY = false
  causticTex.colorSpace = THREE.SRGBColorSpace

  const floorPlane = new THREE.Mesh(
    poolPlane(TANK_W, TANK_D),
    new THREE.MeshBasicMaterial({ map: causticTex })
  )
  floorPlane.position.y = FLOOR_Y
  tankGroup.add(floorPlane)

  // 3. 动态 3D 水面网格（128×64 细分网格 + 高度场浮点纹理 + 菲涅尔/地形着色器）
  const heightFloat = new Float32Array(N)
  const heightTex = new THREE.DataTexture(heightFloat, W, H, THREE.RedFormat, THREE.FloatType)
  heightTex.magFilter = THREE.LinearFilter
  heightTex.minFilter = THREE.LinearFilter
  heightTex.flipY = false

  const waterUniforms = {
    uHeightMap: { value: heightTex },
    uHeightScale: { value: 11.5 }, // 将毫米级真实水波柔和放大以供 3D 观赏，同时物理射线仍使用真实高度
    uTopoMix: { value: 0.0 },
    uPulseGlow: { value: 0.0 },
    uCamPos: { value: new THREE.Vector3() }
  }
  const waterGeo = poolPlane(TANK_W - 0.02, TANK_D - 0.02, 128, 64)
  const waterMat = new THREE.ShaderMaterial({
    vertexShader: WATER_VERT,
    fragmentShader: WATER_FRAG,
    uniforms: waterUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide
  })
  const waterMesh = new THREE.Mesh(waterGeo, waterMat)
  waterMesh.position.y = WATER_Y
  tankGroup.add(waterMesh)

  // 4. 4m×2m 透明玻璃水箱四壁 + 纤细暗金属立角框
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xaad8de,
    roughness: 0.08,
    metalness: 0.04,
    transparent: true,
    opacity: 0.16,
    reflectivity: 0.7,
    depthWrite: false,
    side: THREE.DoubleSide
  })
  const wallFront = new THREE.Mesh(new THREE.PlaneGeometry(TANK_W, GLASS_H), glassMat)
  wallFront.position.set(0, PLINTH_H + GLASS_H / 2, TANK_D / 2)
  const wallBack = wallFront.clone()
  wallBack.position.z = -TANK_D / 2
  const wallLeft = new THREE.Mesh(new THREE.PlaneGeometry(TANK_D, GLASS_H), glassMat)
  wallLeft.rotation.y = Math.PI / 2
  wallLeft.position.set(-TANK_W / 2, PLINTH_H + GLASS_H / 2, 0)
  const wallRight = wallLeft.clone()
  wallRight.position.x = TANK_W / 2
  tankGroup.add(wallFront, wallBack, wallLeft, wallRight)

  // 四角极细阳极氧化金属柱与玻璃上沿线框
  const cornerGeo = new THREE.BoxGeometry(0.026, GLASS_H, 0.026)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const col = new THREE.Mesh(cornerGeo, metalTrimMat)
    col.position.set(sx * TANK_W / 2, PLINTH_H + GLASS_H / 2, sz * TANK_D / 2)
    tankGroup.add(col)
  }
  const topEdges = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(TANK_W, 0.01, TANK_D)),
    new THREE.LineBasicMaterial({ color: 0x8cd0d4, transparent: true, opacity: 0.5 })
  )
  topEdges.position.y = PLINTH_H + GLASS_H
  tankGroup.add(topEdges)

  // 5. 上方悬吊平行光灯阵（4.1m × 2.1m）
  const lampY = 4.82
  const lampHousing = new THREE.Mesh(new THREE.BoxGeometry(TANK_W + 0.16, 0.12, TANK_D + 0.16), basaltMat)
  lampHousing.position.y = lampY
  tankGroup.add(lampHousing)

  const lampPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(TANK_W - 0.12, TANK_D - 0.12),
    new THREE.MeshBasicMaterial({ color: 0xdff6f5 })
  )
  lampPanel.rotation.x = Math.PI / 2
  lampPanel.position.y = lampY - 0.062
  tankGroup.add(lampPanel)

  // 四根极细吊索
  const cableH = 5.8 - lampY
  const cableGeo = new THREE.CylinderGeometry(0.008, 0.008, cableH, 8)
  for (const sx of [-1.85, 1.85]) for (const sz of [-0.85, 0.85]) {
    const cable = new THREE.Mesh(cableGeo, metalTrimMat)
    cable.position.set(sx, lampY + cableH / 2, sz)
    tankGroup.add(cable)
  }

  // 二号厅灯光（冷清北冥青白平行顶光 + 柔和展厅环境光）
  const tankLight = new THREE.SpotLight(0xd8f4f2, 24, 16, Math.PI / 2.8, 0.62, 1.3)
  tankLight.position.set(TANK_CENTER.x, lampY - 0.1, TANK_CENTER.z)
  tankLight.target.position.set(TANK_CENTER.x, FLOOR_Y, TANK_CENTER.z)
  root.add(tankLight, tankLight.target)

  const room2Fill = new THREE.PointLight(0x9ac8ce, 7, 15, 1.6)
  room2Fill.position.set(11.0, 4.4, 3.6)
  root.add(room2Fill)

  // 6. 核心亮点：初始扰动可视化（t = 0 初始垂直速度 ωB 发光矢量箭簇 + 水下脉冲环）
  const VX_N = 28, VZ_N = 14, V_COUNT = VX_N * VZ_N
  const initVizGroup = new THREE.Group()
  initVizGroup.visible = false
  tankGroup.add(initVizGroup)

  const shaftGeo = new THREE.CylinderGeometry(0.009, 0.009, 1, 8)
  shaftGeo.translate(0, 0.5, 0)
  const headGeo = new THREE.ConeGeometry(0.025, 0.075, 10)
  headGeo.translate(0, 0.0375, 0)

  const arrowMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.92
  })
  const shaftInst = new THREE.InstancedMesh(shaftGeo, arrowMat, V_COUNT)
  const headInst = new THREE.InstancedMesh(headGeo, arrowMat, V_COUNT)
  shaftInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  headInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  initVizGroup.add(shaftInst, headInst)

  // 水下脉冲驱动环（在激发初态瞬间扫过水面）
  const pulseRingMat = new THREE.MeshBasicMaterial({
    color: 0x7ef2e2,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false
  })
  const pulseRing = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.25, 48), pulseRingMat)
  pulseRing.rotation.x = -Math.PI / 2
  pulseRing.position.y = WATER_Y + 0.02
  initVizGroup.add(pulseRing)

  // 7. 55 条可点选 3D 折射光路（11 × 5 采样网格）
  const raysGroup = new THREE.Group()
  raysGroup.visible = false
  tankGroup.add(raysGroup)

  const RAY_COUNT = 55
  const rayPositions = new Float32Array(RAY_COUNT * 4 * 3) // 每条光线 2 段（入射 + 折射）= 4 顶点
  const rayColors = new Float32Array(RAY_COUNT * 4 * 3)
  const rayGeo = new THREE.BufferGeometry()
  rayGeo.setAttribute('position', new THREE.BufferAttribute(rayPositions, 3))
  rayGeo.setAttribute('color', new THREE.BufferAttribute(rayColors, 3))
  const rayLines = new THREE.LineSegments(
    rayGeo,
    new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.88 })
  )
  raysGroup.add(rayLines)

  // 55 个可点击的水面入射节点
  const raySensorMeshes = []
  const sensorGeo = new THREE.SphereGeometry(0.036, 12, 10)
  for (let idx = 0; idx < RAY_COUNT; idx++) {
    const m = new THREE.Mesh(
      sensorGeo,
      new THREE.MeshBasicMaterial({ color: 0xf4cf84, transparent: true, opacity: 0.72 })
    )
    m.userData.rayIdx = idx
    raysGroup.add(m)
    raySensorMeshes.push(m)
  }

  // ---------------- 完整物理与交互状态（100% 保留 kun-peng 全部功能） ----------------
  const library = libraryData.pairs
  const model = createOptics()
  const { height, power, initHeight, initVelocity } = model

  let pair = 'kunpeng'
  let custom = false
  let mode = 'height_velocity' // 'height_only' | 'height_velocity' | 'refined' | 'balanced' | 'lasting'
  let gap = 1000 // ms
  let time = 1000 // ms (0..3000)
  let shutter = 0 // 0 | 240 | 120 | 60
  let view2d = 'pool' // 'pool' | 'light' | 'water'
  let showRays = false
  let selectedRayIdx = -1
  let showInitViz = false
  let exciteAnim = null

  let masks = []
  let names = ['鲲', '鹏']
  let revision = 0
  let ready = false
  let totalPoints = 0
  let leftPoints = 0
  let points = new Map()
  let frameStats = null
  let initStats = { peakHmm: 0, peakVmms: 0 }
  let rayProbe = null
  let playing = false
  let paused = false
  let playbackRate = 1
  let playFrom = 0
  let playStart = 0
  let isActiveRoom = false

  const listeners = new Set()
  const plotListeners = new Set()

  function notify() {
    const target0 = points.get(1000)?.stats?.[0] || null
    const target1 = points.get(1000 + gap)?.stats?.[1] || null
    const snapshot = {
      pair, custom, mode, gap, time, shutter, view2d,
      showRays, showInitViz,
      exciting: Boolean(exciteAnim),
      excitePhase: exciteAnim?.phase || null,
      names: names.slice(),
      ready, playing, paused, playbackRate,
      leftPoints, totalPoints,
      frame: frameStats,
      initStats,
      targetStats: [target0, target1],
      rayProbe
    }
    for (const fn of listeners) fn(snapshot)
  }

  function notifyPlot() {
    for (const fn of plotListeners) fn()
  }

  function selectPairInternal(key) {
    pair = key
    custom = false
    names = library[key].names.slice()
    masks = library[key].masks.map(decodeMask)
  }

  // 更新池底焦散纹理与 3D 水面高度纹理
  function uploadFieldTextures() {
    // 1. 池底焦散 RGBA 映射（仅修改展示纹理，不改动 float64 power）
    for (let i = 0; i < N; i++) {
      const row = i & ~(W - 1)
      const e = 0.68 * power[i] + 0.08 * (
        power[row + ((i + 1) & (W - 1))] + power[row + ((i - 1) & (W - 1))] +
        power[(i + W) & (N - 1)] + power[(i - W) & (N - 1)]
      )
      const value = 3.28 * (e - 1) + shade[i]
      const p = 3 * clamp(Math.round((value + 0.28) * 4095 / 0.65), 0, 4095)
      const o = i * 4
      causticRGBA[o] = palette[p]
      causticRGBA[o + 1] = palette[p + 1]
      causticRGBA[o + 2] = palette[p + 2]
      causticRGBA[o + 3] = 255
    }
    causticTex.needsUpdate = true

    // 2. 水面高度场（当在 t=0 且展示初态时直接展示初始波高 A，否则展示当前 height）
    for (let i = 0; i < N; i++) heightFloat[i] = height[i]
    heightTex.needsUpdate = true
  }

  // 更新 3D 初始垂直速度 ωB 矢量箭簇
  const dummy = new THREE.Object3D()
  const colUp = new THREE.Color(0x63f0df)
  const colDown = new THREE.Color(0xffaa4c)
  function updateInitialVelocityArrows(scaleFactor = 1.0) {
    const peakV = Math.max(1e-5, initStats.peakVmms / 1000)
    let idx = 0
    for (let iz = 0; iz < VZ_N; iz++) {
      const gy = Math.floor((iz + 0.5) * H / VZ_N)
      const z = ((gy + 0.5) / H - 0.5) * (TANK_D - 0.14)
      for (let ix = 0; ix < VX_N; ix++) {
        const gx = Math.floor((ix + 0.5) * W / VX_N)
        const x = ((gx + 0.5) / W - 0.5) * (TANK_W - 0.14)
        const id = gy * W + gx
        const h0 = initHeight[id] * waterUniforms.uHeightScale.value
        const v0 = initVelocity[id]
        const norm = clamp(Math.abs(v0) / peakV, 0, 1)
        const len = (0.04 + 0.42 * Math.pow(norm, 0.72)) * scaleFactor
        const up = v0 >= 0
        const baseY = WATER_Y + h0

        // 箭杆
        dummy.position.set(x, baseY, z)
        dummy.rotation.set(up ? 0 : Math.PI, 0, 0)
        dummy.scale.set(0.75 + norm * 0.55, Math.max(0.001, len), 0.75 + norm * 0.55)
        dummy.updateMatrix()
        shaftInst.setMatrixAt(idx, dummy.matrix)

        // 箭头
        dummy.position.set(x, baseY + (up ? len : -len), z)
        dummy.rotation.set(up ? 0 : Math.PI, 0, 0)
        dummy.scale.setScalar((0.6 + norm * 0.75) * Math.min(1, scaleFactor * 1.4))
        dummy.updateMatrix()
        headInst.setMatrixAt(idx, dummy.matrix)

        const c = up ? colUp : colDown
        shaftInst.setColorAt(idx, c)
        headInst.setColorAt(idx, c)
        idx++
      }
    }
    shaftInst.instanceMatrix.needsUpdate = true
    headInst.instanceMatrix.needsUpdate = true
    if (shaftInst.instanceColor) shaftInst.instanceColor.needsUpdate = true
    if (headInst.instanceColor) headInst.instanceColor.needsUpdate = true
  }

  // 更新 55 条真实斯涅尔折射光路
  function updateRays3D() {
    raysGroup.visible = showRays && ready
    if (!raysGroup.visible) {
      rayProbe = null
      return
    }
    const sensors = []
    let idx = 0
    for (let j = 0; j < 5; j++) {
      for (let i = 0; i < 11; i++) {
        const x = 56 + 40 * i
        const y = 32 + 48 * j
        const id = y * W + x
        const level = DEPTH + height[id]
        const gx = (height[id + 1] - height[id - 1]) / (2 * DX)
        const gy = (height[id + W] - height[id - W]) / (2 * DX)
        const ci = 1 / Math.sqrt(1 + gx * gx + gy * gy)
        const m = (Math.sqrt(1 - ETA * ETA * (1 - ci * ci)) - ETA * ci) * ci
        const q = level * m / (ETA + m)
        const X = (x + 0.5) * DX - 2
        const Z = (y + 0.5) * DX - 1
        const hitY = WATER_Y + height[id] * waterUniforms.uHeightScale.value
        const tilt = Math.acos(clamp(ci, -1, 1))
        const offsetMm = 1000 * q * Math.hypot(gx, gy)
        sensors.push({ id: idx, X, Z, hitY, endX: X + q * gx, endZ: Z + q * gy, tilt, offsetMm })
        idx++
      }
    }

    const active = selectedRayIdx < 0
      ? sensors.reduce((a, b) => (a.offsetMm > b.offsetMm ? a : b))
      : sensors[selectedRayIdx]

    for (const s of sensors) {
      const isAct = s.id === active.id
      const base = s.id * 12
      // 入射段：顶灯 → 水面
      rayPositions[base] = s.X; rayPositions[base + 1] = lampY - 0.1; rayPositions[base + 2] = s.Z
      rayPositions[base + 3] = s.X; rayPositions[base + 4] = s.hitY; rayPositions[base + 5] = s.Z
      // 折射段：水面 → 池底
      rayPositions[base + 6] = s.X; rayPositions[base + 7] = s.hitY; rayPositions[base + 8] = s.Z
      rayPositions[base + 9] = s.endX; rayPositions[base + 10] = FLOOR_Y + 0.01; rayPositions[base + 11] = s.endZ

      const r = isAct ? 1.0 : 0.65
      const g = isAct ? 0.76 : 0.86
      const b = isAct ? 0.24 : 0.84
      for (let v = 0; v < 4; v++) {
        const k = base + v * 3
        const dim = v === 0 ? 0.28 : 1.0
        rayColors[k] = r * dim; rayColors[k + 1] = g * dim; rayColors[k + 2] = b * dim
      }

      const sm = raySensorMeshes[s.id]
      sm.position.set(s.X, s.hitY, s.Z)
      sm.scale.setScalar(isAct ? 1.75 : 1.0)
      sm.material.color.setHex(isAct ? 0xffaa2b : 0x8be2dc)
      sm.material.opacity = isAct ? 1.0 : 0.62
    }
    rayGeo.attributes.position.needsUpdate = true
    rayGeo.attributes.color.needsUpdate = true
    // 开启光路或跳转时刻后立即点选，也要使用新的水面交点，不等下一次 WebGL 渲染。
    raysGroup.updateWorldMatrix(true, true)

    rayProbe = {
      id: active.id + 1,
      auto: selectedRayIdx < 0,
      angle: active.tilt * 180 / Math.PI,
      refraction: Math.asin(ETA * Math.sin(active.tilt)) * 180 / Math.PI,
      offset: active.offsetMm
    }
  }

  function renderFrame() {
    if (!ready) return
    frameStats = model.expose(time / 1000, shutter)
    uploadFieldTextures()
    updateRays3D()
    syncInitVizVisuals()
    notify()
  }

  function syncInitVizVisuals() {
    // 脉冲和箭头只做初态说明。真实波场从第一帧开始自由演化。
    const pulse = exciteAnim ? clamp(time / 240, 0, 1) : 1
    const fade = ready && showInitViz ? 1 : 1 - pulse
    initVizGroup.visible = fade > 0
    waterUniforms.uTopoMix.value = fade * 0.72
    waterUniforms.uPulseGlow.value = Math.sin(pulse * Math.PI)
    pulseRingMat.opacity = (1 - pulse) * 0.72
    if (!initVizGroup.visible) return
    pulseRing.scale.setScalar(1 + pulse * 7.5)
    arrowMat.opacity = fade * 0.95
    updateInitialVelocityArrows(Math.max(0.15, fade))
  }

  // ---------------- Web Worker 后台求解与曲线采样 ----------------
  let worker = null
  function ensureWorker() {
    if (worker) return worker
    worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })
    worker.onmessage = ev => receiveWorker(ev.data)
    return worker
  }

  function pauseWorkerScan(pause) {
    if (worker) worker.postMessage({ pause })
  }

  function receiveWorker(data) {
    if (data.version !== revision) return
    leftPoints = data.left
    if (data.state) {
      totalPoints = data.total
      model.setState(data.state)
      initStats = model.computeInitialFields()
      data.points.forEach(p => points.set(p.t, p))
      ready = true
      renderFrame()
      updateInitialVelocityArrows(1.0)
      pauseWorkerScan(!isActiveRoom || playing)
      notifyPlot()
    } else if (data.row) {
      points.set(data.row.t, data.row)
      if (!leftPoints || leftPoints % 6 === 0) notifyPlot()
      if (!leftPoints) notify()
    }
  }

  function rebuild() {
    playing = false
    paused = false
    exciteAnim = null
    revision++
    ready = false
    frameStats = null
    points.clear()
    leftPoints = 1
    totalPoints = 0
    notify()
    notifyPlot()
    ensureWorker().postMessage({ version: revision, masks, mode, gap, shutter })
  }

  // ---------------- 对外交互 API ----------------
  function stopPlay() {
    if (playing) paused = true
    playing = false
    exciteAnim = null
    pauseWorkerScan(!isActiveRoom)
    syncInitVizVisuals()
    notify()
  }

  function seek(tMs) {
    playing = false
    paused = false
    exciteAnim = null
    time = clamp(Math.round(tMs / 5) * 5, 0, 3000)
    if (time !== 0) showInitViz = false
    pauseWorkerScan(!isActiveRoom)
    renderFrame()
  }

  function togglePlay(demo = false) {
    if (!ready) return
    if (playing) {
      stopPlay()
      return
    }
    if (time >= 3000 || showInitViz || (demo && !paused)) return triggerExciteAndEvolve()
    paused = false
    playing = true
    playFrom = time
    playStart = performance.now()
    pauseWorkerScan(true)
    notify()
  }

  function setPlaybackRate(rate) {
    if (![1, 0.5, 0.25].includes(rate)) return
    playFrom = time
    playStart = performance.now()
    playbackRate = rate
    notify()
  }

  function triggerExciteAndEvolve() {
    if (!ready) return
    showInitViz = false
    paused = false
    time = playFrom = 0
    exciteAnim = { phase: 'pulse' }
    playing = true
    pauseWorkerScan(true)
    renderFrame()
    playStart = performance.now()
  }

  function setShowInitViz(flag) {
    showInitViz = Boolean(flag)
    if (showInitViz) return seek(0)
    syncInitVizVisuals()
    notify()
  }

  function setShowRays(flag) {
    showRays = Boolean(flag)
    updateRays3D()
    notify()
  }

  function setPair(key) {
    if (!library[key]) return
    selectPairInternal(key)
    time = 1000
    showInitViz = false
    rebuild()
  }

  function setMode(nextMode) {
    if (nextMode === mode) return
    mode = nextMode
    rebuild()
  }

  function setGap(nextGap, resetBaseline = false) {
    const g = clamp(Math.round(nextGap / 10) * 10, 10, 1500)
    if (g === gap && !resetBaseline) return
    if (resetBaseline) {
      shutter = 0
      mode = 'height_velocity'
    }
    if (time === 1000 + gap) time = 1000 + g
    gap = g
    rebuild()
  }

  function setShutter(nextShutter) {
    shutter = Number(nextShutter) || 0
    rebuild()
  }

  function setView2d(v) {
    view2d = v
    notify()
  }

  function applyCustomMask(targetIdx, maskFloat64) {
    masks[targetIdx] = maskFloat64
    names[targetIdx] = targetIdx ? '图二' : '图一'
    custom = true
    time = 1000 + gap * targetIdx
    showInitViz = false
    rebuild()
  }

  function resetAll() {
    playbackRate = 1
    shutter = 0
    mode = 'height_velocity'
    gap = 1000
    time = 1000
    showRays = false
    selectedRayIdx = -1
    showInitViz = false
    view2d = 'pool'
    selectPairInternal('kunpeng')
    rebuild()
  }

  // 2D 视图绘制（池底光斑 / 水面高度，保留原始功能）
  function draw2DCanvas(canvas) {
    if (!ready || !frameStats) return
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H }
    const ctx = canvas.getContext('2d')
    const im = ctx.createImageData(W, H)
    const px = im.data
    for (let i = 0; i < N; i++) {
      const row = i & ~(W - 1)
      const e = 0.68 * power[i] + 0.08 * (
        power[row + ((i + 1) & (W - 1))] + power[row + ((i - 1) & (W - 1))] +
        power[(i + W) & (N - 1)] + power[(i - W) & (N - 1)]
      )
      const value = view2d === 'water'
        ? 0.032 + 0.30 * height[i] / (frameStats.mm / 1000 || 1)
        : 3.28 * (e - 1) + shade[i]
      const p = 3 * clamp(Math.round((value + 0.28) * 4095 / 0.65), 0, 4095)
      px[4 * i] = palette[p]; px[4 * i + 1] = palette[p + 1]; px[4 * i + 2] = palette[p + 2]; px[4 * i + 3] = 255
    }
    ctx.putImageData(im, 0, 0)
  }

  // 导出 PNG / NPY / CSV
  function buildFilePrefix() {
    return (custom ? 'custom' : pair) + '-' + mode + '-' + (gap / 1000).toFixed(2) + (shutter ? '-exp1of' + shutter : '')
  }

  function exportNpyBlob() {
    const endian = new Uint8Array(new Uint16Array([1]).buffer)[0] === 1 ? '<' : '>'
    const header = "{'descr': '" + endian + "f8', 'fortran_order': False, 'shape': (256, 512), }"
    const n = 128 - 10
    const bytes = new Uint8Array([147, 78, 85, 77, 80, 89, 1, 0, n, 0])
    return {
      filename: buildFilePrefix() + '-' + (time / 1000).toFixed(3) + 's.npy',
      blob: new Blob([bytes, header.padEnd(n - 1, ' ') + '\n', power], { type: 'application/octet-stream' })
    }
  }

  // 触屏和 55 个水面交点共用同一条视线，非光路模式不拾取隐藏的小球。
  const sensors = raySensorMeshes.map((_, index) => ({
    label: '检视光路',
    select() {
      selectedRayIdx = index
      updateRays3D()
      notify()
    }
  }))
  const pickables = [station.hit, consoleBase, plinthMain]
  const withRays = [...pickables, ...raySensorMeshes]
  function pick(raycaster) {
    const hit = raycaster.intersectObjects(raysGroup.visible ? withRays : pickables, false)[0]?.object
    if (hit === station.hit) return station
    return sensors[hit?.userData.rayIdx] ?? null
  }

  // 展间级休眠控制：离开二号厅时暂停连续 FFT 播放与后台采样
  function setRoomActive(active) {
    if (active === isActiveRoom) return
    isActiveRoom = active
    if (!active) {
      if (playing) stopPlay()
      else pauseWorkerScan(true)
    } else {
      pauseWorkerScan(playing || Boolean(exciteAnim))
    }
  }

  function update(dt, now) {
    waterUniforms.uCamPos.value.copy(camera.position)
    if (!isActiveRoom || !ready || !playing) return

    // 仅按播放时钟求值。成像时刻只用于手动定位，不修改时钟或插入等待帧。
    const elapsed = Math.max(0, now - playStart) * playbackRate
    const next = Math.min(3000, playFrom + 5 * Math.floor(elapsed / 5))
    if (time === next) return
    time = next
    if (exciteAnim && time >= 240) exciteAnim.phase = 'evolve'
    if (time === 3000) {
      playing = false
      exciteAnim = null
      pauseWorkerScan(false)
    }
    renderFrame()
  }

  // 启动初始求解（默认鲲鹏 1.00 s，确保总览时池底焦散即已呈现）
  selectPairInternal('kunpeng')
  rebuild()

  return {
    station,
    pick,
    library,
    get masks() { return masks },
    get points() { return points },
    get height() { return height },
    get power() { return power },
    selectPair: setPair,
    setMode,
    setGap,
    setShutter,
    setView2d,
    setShowRays,
    setShowInitViz,
    triggerExciteAndEvolve,
    seek,
    togglePlay,
    setPlaybackRate,
    stopPlay,
    applyCustomMask,
    resetAll,
    draw2DCanvas,
    exportNpyBlob,
    buildFilePrefix,
    setRoomActive,
    update,
    getState() {
      const target0 = points.get(1000)?.stats?.[0] || null
      const target1 = points.get(1000 + gap)?.stats?.[1] || null
      return {
        pair, custom, mode, gap, time, shutter, view2d,
        showRays, showInitViz,
        exciting: Boolean(exciteAnim),
        excitePhase: exciteAnim?.phase || null,
        names: names.slice(),
        ready, playing, paused, playbackRate,
        leftPoints, totalPoints,
        frame: frameStats,
        initStats,
        targetStats: [target0, target1],
        rayProbe
      }
    },
    onChange(fn) {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    onPlotChange(fn) {
      plotListeners.add(fn)
      return () => plotListeners.delete(fn)
    }
  }
}
