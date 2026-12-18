import * as THREE from 'three'
import { installSignage, installFloorLighting } from './signage.js'

// 确定性伪随机，保证每次加载纹理一致且无外部资源依赖
function mulberry32(seed) {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function createSlateFloorTextures() {
  const size = 512
  const diffCanvas = document.createElement('canvas')
  diffCanvas.width = diffCanvas.height = size
  const ctx = diffCanvas.getContext('2d')

  const roughCanvas = document.createElement('canvas')
  roughCanvas.width = roughCanvas.height = size
  const rctx = roughCanvas.getContext('2d')

  const rand = mulberry32(202601)
  ctx.fillStyle = '#1b1e21'
  ctx.fillRect(0, 0, size, size)
  rctx.fillStyle = '#a8a8a8'
  rctx.fillRect(0, 0, size, size)

  // 2×2 大尺幅深灰玄武岩石板拼缝
  const tiles = 2
  const step = size / tiles
  for (let ty = 0; ty < tiles; ty++) {
    for (let tx = 0; tx < tiles; tx++) {
      const shade = 25 + Math.floor(rand() * 7)
      ctx.fillStyle = `rgb(${shade}, ${shade + 2}, ${shade + 4})`
      ctx.fillRect(tx * step + 2, ty * step + 2, step - 4, step - 4)

      const rough = 135 + Math.floor(rand() * 35)
      rctx.fillStyle = `rgb(${rough}, ${rough}, ${rough})`
      rctx.fillRect(tx * step + 2, ty * step + 2, step - 4, step - 4)
    }
  }

  // 细腻矿物斑点与石材纹理
  for (let i = 0; i < 4800; i++) {
    const x = rand() * size
    const y = rand() * size
    const w = 1 + rand() * 4
    const h = 1 + rand() * 2.5
    const v = rand() > 0.5 ? 255 : 0
    ctx.fillStyle = `rgba(${v},${v},${v},${0.012 + rand() * 0.022})`
    ctx.fillRect(x, y, w, h)
    rctx.fillStyle = `rgba(${v},${v},${v},${0.03 + rand() * 0.05})`
    rctx.fillRect(x, y, w, h)
  }

  // 沉静阴角石板缝
  ctx.strokeStyle = 'rgba(7, 9, 10, 0.85)'
  ctx.lineWidth = 2.5
  rctx.strokeStyle = 'rgb(235, 235, 235)'
  rctx.lineWidth = 3
  for (let i = 0; i <= tiles; i++) {
    const p = i * step
    ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, size); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(size, p); ctx.stroke()
    rctx.beginPath(); rctx.moveTo(p, 0); rctx.lineTo(p, size); rctx.stroke()
    rctx.beginPath(); rctx.moveTo(0, p); rctx.lineTo(size, p); rctx.stroke()
  }

  const map = new THREE.CanvasTexture(diffCanvas)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.repeat.set(9, 4)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8

  const roughnessMap = new THREE.CanvasTexture(roughCanvas)
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping
  roughnessMap.repeat.set(9, 4)
  roughnessMap.anisotropy = 4

  return { map, roughnessMap }
}

function createPlasterTexture() {
  const size = 512
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')
  const rand = mulberry32(202602)

  ctx.fillStyle = '#25292d'
  ctx.fillRect(0, 0, size, size)

  // 柔和灰泥批刮云气
  for (let i = 0; i < 420; i++) {
    const x = rand() * size
    const y = rand() * size
    const r = 14 + rand() * 44
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r)
    const bright = rand() > 0.5
    grad.addColorStop(0, bright ? 'rgba(225,220,210,0.028)' : 'rgba(8,10,12,0.038)')
    grad.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = grad
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }

  // 细微矿物质感颗粒
  for (let i = 0; i < 6000; i++) {
    const x = rand() * size
    const y = rand() * size
    const v = rand() > 0.48 ? 240 : 12
    ctx.fillStyle = `rgba(${v},${v},${v},0.025)`
    ctx.fillRect(x, y, 1.4, 1.4)
  }

  const map = new THREE.CanvasTexture(canvas)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.repeat.set(4, 2)
  map.colorSpace = THREE.SRGBColorSpace
  return map
}

function createWoodTexture() {
  const w = 256, h = 512
  const canvas = document.createElement('canvas')
  canvas.width = w; canvas.height = h
  const ctx = canvas.getContext('2d')
  const rand = mulberry32(202603)

  const baseGrad = ctx.createLinearGradient(0, 0, w, 0)
  baseGrad.addColorStop(0, '#2a2019')
  baseGrad.addColorStop(0.5, '#34271e')
  baseGrad.addColorStop(1, '#261d16')
  ctx.fillStyle = baseGrad
  ctx.fillRect(0, 0, w, h)

  for (let x = 0; x < w; x += 2) {
    const alpha = 0.04 + rand() * 0.08
    ctx.fillStyle = rand() > 0.5 ? `rgba(18,12,8,${alpha})` : `rgba(110,82,58,${alpha * 0.65})`
    ctx.fillRect(x, 0, 1 + rand() * 1.5, h)
  }

  const map = new THREE.CanvasTexture(canvas)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.colorSpace = THREE.SRGBColorSpace
  return map
}

function createPlaqueTexture({ title, subtitle, kicker, accent = '#9ab3a6', width = 1024, height = 512 }) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')

  ctx.fillStyle = '#171a1d'
  ctx.fillRect(0, 0, width, height)

  // 纤细金属线框与东方印记点缀
  ctx.strokeStyle = 'rgba(218, 212, 200, 0.14)'
  ctx.lineWidth = 2
  ctx.strokeRect(24, 24, width - 48, height - 48)

  ctx.fillStyle = accent
  ctx.fillRect(68, 76, 44, 4)

  ctx.fillStyle = 'rgba(196, 204, 200, 0.72)'
  ctx.font = '500 22px "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif'
  ctx.fillText(kicker, 130, 86)

  ctx.fillStyle = '#f0ece2'
  ctx.font = '600 74px "STSong", "Songti SC", "Noto Serif CJK SC", "SimSun", serif'
  ctx.fillText(title, 68, 218)

  ctx.fillStyle = 'rgba(214, 212, 204, 0.72)'
  ctx.font = '400 26px "PingFang SC", "Microsoft YaHei", sans-serif'
  const lines = subtitle.split('\n')
  lines.forEach((line, idx) => {
    ctx.fillText(line, 68, 294 + idx * 44)
  })

  // 右下极简朱印
  ctx.fillStyle = '#9c3f34'
  ctx.fillRect(width - 118, height - 134, 44, 62)
  ctx.strokeStyle = 'rgba(246, 238, 228, 0.65)'
  ctx.lineWidth = 1.5
  ctx.strokeRect(width - 113, height - 129, 34, 52)
  ctx.fillStyle = '#f5eee4'
  ctx.font = '600 18px "STSong", "SimSun", serif'
  ctx.textAlign = 'center'
  ctx.fillText('光', width - 96, height - 105)
  ctx.fillText('影', width - 96, height - 83)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

export function buildMuseumArchitecture(scene) {
  const group = new THREE.Group()
  group.name = 'MuseumArchitecture'

  const { map: floorMap, roughnessMap: floorRough } = createSlateFloorTextures()
  const plasterMap = createPlasterTexture()
  const woodMap = createWoodTexture()

  const floorMat = new THREE.MeshStandardMaterial({
    map: floorMap,
    roughnessMap: floorRough,
    roughness: 0.78,
    metalness: 0.08
  })

  const wallMat = new THREE.MeshStandardMaterial({
    map: plasterMap,
    color: 0xd9dde0,
    roughness: 0.92,
    metalness: 0.02
  })

  const ceilingMat = new THREE.MeshStandardMaterial({
    color: 0x16191c,
    roughness: 0.96,
    metalness: 0.04
  })

  const revealMat = new THREE.MeshStandardMaterial({
    color: 0x0b0d0e,
    roughness: 0.95,
    metalness: 0.05
  })

  const woodMat = new THREE.MeshStandardMaterial({
    map: woodMap,
    roughness: 0.68,
    metalness: 0.06
  })

  const bronzeMat = new THREE.MeshStandardMaterial({
    color: 0x453d35,
    roughness: 0.42,
    metalness: 0.65
  })

  const warmStripMat = new THREE.MeshBasicMaterial({
    color: 0xdfd0b6
  })

  const coolStripMat = new THREE.MeshBasicMaterial({
    color: 0x99d6cf
  })

  // 1. 整体地面与顶棚 (36m × 16m, X ∈ [-18, 18], Z ∈ [-7, 9], H = 5.8m)
  const W = 36, D = 16, H = 5.8
  const centerZ = 1.0

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), floorMat)
  floor.rotation.x = -Math.PI / 2
  floor.position.set(0, 0, centerZ)
  floor.receiveShadow = true
  group.add(floor)

  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(W, D), ceilingMat)
  ceiling.rotation.x = Math.PI / 2
  ceiling.position.set(0, H, centerZ)
  group.add(ceiling)

  // 辅助函数：带底部阴角退缝 (0.09m shadow reveal) 的建筑墙体
  function addWall(w, h, d, x, y, z) {
    const revealH = 0.09
    const upperH = h - revealH
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, upperH, d), wallMat)
    wall.position.set(x, y + revealH + upperH / 2, z)
    group.add(wall)

    const inset = 0.06
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(Math.max(0.05, w - inset), revealH, Math.max(0.05, d - inset)),
      revealMat
    )
    base.position.set(x, y + revealH / 2, z)
    group.add(base)
  }

  // 外围四面建筑主墙
  addWall(W + 0.6, H, 0.4, 0, 0, -7.0)   // 北墙 (后墙)
  addWall(W + 0.6, H, 0.4, 0, 0, 9.0)    // 南墙 (入口后墙)
  addWall(0.4, H, D, -18.0, 0, centerZ)  // 西墙 (一号厅左墙)
  addWall(0.4, H, D, 18.0, 0, centerZ)   // 东墙 (二号厅右墙)

  // 2. 序厅与左右展间的分隔墙 + 宽敞门洞 + 暗木格栅玄关连廊
  // 最高的水箱俯视机位进入漫游后也能平稳穿过门楣。
  const doorHeight = 4.76
  for (const side of [-1, 1]) {
    const px = side * 4.6
    // 北侧墙段 Z ∈ [-7.0, -2.4] (长 4.6m)
    addWall(0.36, H, 4.6, px, 0, -4.7)
    // 南侧墙段 Z ∈ [3.8, 9.0] (长 5.2m)
    addWall(0.36, H, 5.2, px, 0, 6.4)
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(0.42, H - doorHeight, 6.2), wallMat)
    lintel.position.set(px, (H + doorHeight) / 2, 0.7)
    group.add(lintel)

    // 暗铜门套边框
    const jambGeo = new THREE.BoxGeometry(0.46, doorHeight, 0.08)
    for (const jz of [-2.4, 3.8]) {
      const jamb = new THREE.Mesh(jambGeo, bronzeMat)
      jamb.position.set(px, doorHeight / 2, jz)
      group.add(jamb)
    }
    const topFrame = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 6.28), bronzeMat)
    topFrame.position.set(px, doorHeight, 0.7)
    group.add(topFrame)

    // 暗木竖向格栅屏风（东方极简玄关连廊，置于门洞两侧微退位置，既有通透纵深又有仪式感）
    const louverGeo = new THREE.BoxGeometry(0.05, 4.32, 0.11)
    for (let i = 0; i < 6; i++) {
      // 北侧格栅翼
      const l1 = new THREE.Mesh(louverGeo, woodMat)
      l1.position.set(px - side * 0.45, 2.2, -2.75 - i * 0.28)
      group.add(l1)
      // 南侧格栅翼
      const l2 = new THREE.Mesh(louverGeo, woodMat)
      l2.position.set(px - side * 0.45, 2.2, 4.15 + i * 0.28)
      group.add(l2)
    }

    // 门洞顶槽微弱洗墙灯带（一号厅偏暖宣纸调，二号厅偏北冥青调）
    const strip = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.03, 5.8),
      side < 0 ? warmStripMat : coolStripMat
    )
    strip.position.set(px + side * 0.26, doorHeight - 0.04, 0.7)
    group.add(strip)
  }

  // 3. 序厅照壁、对景展名与地面反射光
  installSignage(group, bronzeMat)
  installFloorLighting(group)

  // 长凳退到照壁前，留出连接两座展厅的完整横向通道。
  const benchTop = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 0.14, 0.78),
    new THREE.MeshStandardMaterial({ color: 0x262a2d, roughness: 0.7, metalness: 0.1 })
  )
  benchTop.position.set(0, 0.44, -4.15)
  group.add(benchTop)
  for (const bx of [-1.15, 1.15]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.38, 0.62), revealMat)
    leg.position.set(bx, 0.19, -4.15)
    group.add(leg)
  }

  // 左右展间入口说明牌
  const room1Plaque = new THREE.Mesh(
    new THREE.PlaneGeometry(1.75, 0.88),
    new THREE.MeshStandardMaterial({
      map: createPlaqueTexture({
        kicker: 'GALLERY 01  ·  RIGID SHADOW',
        title: '山水 · 刚体厅',
        subtitle: 'SO(3) 任意角纯刚体视觉外壳\n宋瓷窑变釉面与松烟墨半影',
        accent: '#8ca599'
      }),
      roughness: 0.65
    })
  )
  room1Plaque.position.set(-4.08, 2.15, -3.7)
  room1Plaque.rotation.y = Math.PI / 2
  group.add(room1Plaque)

  const room2Plaque = new THREE.Mesh(
    new THREE.PlaneGeometry(1.75, 0.88),
    new THREE.MeshStandardMaterial({
      map: createPlaqueTexture({
        kicker: 'GALLERY 02  ·  WAVE CAUSTICS',
        title: '鲲鹏 · 水镜厅',
        subtitle: '自由水波频域演化与岭回归反演\n131,072 条斯涅尔折射光线焦散',
        accent: '#6cc8bf'
      }),
      roughness: 0.65
    })
  )
  room2Plaque.position.set(4.08, 2.15, -3.7)
  room2Plaque.rotation.y = -Math.PI / 2
  group.add(room2Plaque)

  // 4. 建筑顶棚沉静光槽与环境照明（物理衰减适配，凸显东方极简建筑层次与暗木格栅质感）
  const hemi = new THREE.HemisphereLight(0xdce4ea, 0x262a2e, 1.35)
  group.add(hemi)

  // 序厅主照壁洗墙射灯
  const foyerLight = new THREE.SpotLight(0xf8edd8, 85, 22, Math.PI / 2.6, 0.68, 1.35)
  foyerLight.position.set(0, 5.4, -0.6)
  foyerLight.target.position.set(0, 2.1, -6.7)
  group.add(foyerLight, foyerLight.target)

  // 序厅玄关与暗木格栅洗墙暖光
  const foyerFill = new THREE.PointLight(0xe6e0d4, 38, 18, 1.35)
  foyerFill.position.set(0, 4.5, 3.2)
  group.add(foyerFill)

  for (const side of [-1, 1]) {
    const portalLight = new THREE.SpotLight(side < 0 ? 0xf5e5cb : 0xc8efe9, 58, 16, Math.PI / 2.8, 0.72, 1.35)
    portalLight.position.set(side * 3.1, 5.2, 2.2)
    portalLight.target.position.set(side * 4.6, 1.8, -1.6)
    group.add(portalLight, portalLight.target)
  }

  // 顶棚格栅灯槽装饰条
  const coveGeo = new THREE.BoxGeometry(6.8, 0.04, 0.08)
  for (const cx of [-11.2, 0, 11.2]) {
    const cove = new THREE.Mesh(coveGeo, cx > 4 ? coolStripMat : warmStripMat)
    cove.position.set(cx, H - 0.03, -5.8)
    group.add(cove)
  }

  scene.add(group)

  return group
}
