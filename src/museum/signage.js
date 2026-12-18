import * as THREE from 'three'
import valuesPoster from './core-values.svg'

const serif = '"STSong", "Songti SC", "SimSun", serif'
function print(parent, w, h, x, y, z, paint, rotation = 0) {
  const canvas = document.createElement('canvas')
  canvas.width = 2048
  canvas.height = Math.round(2048 * h / w)
  const ctx = canvas.getContext('2d')
  paint(ctx, canvas.width, canvas.height)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map, transparent: true, toneMapped: false, depthWrite: false }))
  panel.position.set(x, y, z)
  panel.rotation.y = rotation
  parent.add(panel)
  return panel
}

// 一条绵延的等高线，从山的折面渐变为水的弧线。所有铭文都是实体展墙的贴图。
function landscape(ctx, w, h) {
  const paper = ctx.createLinearGradient(0, 0, w, h)
  paper.addColorStop(0, '#36312a')
  paper.addColorStop(0.52, '#1b2222')
  paper.addColorStop(1, '#153037')
  ctx.fillStyle = paper
  ctx.fillRect(0, 0, w, h)
  const stroke = ctx.createLinearGradient(0, 0, w, 0)
  stroke.addColorStop(0, '#ddbc85')
  stroke.addColorStop(0.48, '#70877c')
  stroke.addColorStop(1, '#75d9ce')
  ctx.strokeStyle = stroke
  for (let line = 0; line < 54; line++) {
    const t = line / 54
    ctx.globalAlpha = 0.22 + 0.18 * Math.cos(t * 8)
    ctx.lineWidth = line % 9 ? 1.35 : 2.6
    ctx.beginPath()
    for (let x = 0; x <= w; x += 3) {
      const u = x / w, m = u + t * 0.035
      const peaks = Math.max(0, 1 - Math.abs(m - 0.12) * 6.8, 0.61 - Math.abs(m - 0.224) * 7.8)
      const mist = Math.sin(118 * m) + Math.sin(345 * m) * 0.45 + Math.sin(621 * m) * 0.31
      const wave = (Math.sin(24 * u + t * 4) + 0.4 * Math.sin(42 * u - t)) * Math.max(0, u - 0.56)
      const y = 0.62 + 0.25 * t - peaks * (0.36 - 0.2 * t + 0.018 * mist) - 0.34 * wave
      ctx.lineTo(x, y * h)
    }
    ctx.stroke()
  }
  ctx.globalAlpha = 1
  ctx.fillStyle = '#dec299'
  ctx.beginPath()
  ctx.arc(w * 0.197, 172, 43, 0, Math.PI * 2)
  ctx.fill()
  ctx.textAlign = 'center'
  ctx.fillStyle = '#f5edde'
  ctx.font = '600 128px ' + serif
  ctx.fillText('光 影 博 物 馆', w / 2, 312)
  ctx.font = '32px Georgia, serif'
  ctx.fillStyle = '#cbc9b9'
  ctx.fillText('M U S E U M   O F   L I G H T   &   S H A D O W', w / 2, 390)
  ctx.fillStyle = '#a94736'
  ctx.fillRect(1470, 211, 48, 94)
  ctx.font = 'bold 35px ' + serif
  ctx.fillStyle = '#fff8ea'
  ctx.fillText('光', 1494, 248)
  ctx.fillText('影', 1494, 292)
  ctx.font = '600 54px ' + serif
  ctx.fillStyle = '#f4dcb5'
  ctx.fillText('←   01   山水', 245, h - 64)
  ctx.fillStyle = '#b9e6e0'
  ctx.fillText('02   鲲鹏   →', w - 245, h - 64)
}

// 序厅南墙内表面 z = 8.8。两侧格栅之间的挂画与对面馆名照壁等宽。
function installValuesPoster(group, bronze) {
  const wall = new THREE.Group()
  wall.name = '序厅 · 社会主义核心价值观'
  wall.position.set(0, 2.88, 8.8)
  wall.rotation.y = Math.PI
  group.add(wall)

  print(wall, 8.8, 5.54, 0, 0, 0.004, (ctx, w, h) => {
    ctx.scale(w, h)
    const wash = ctx.createRadialGradient(.5, .32, 0, .5, .5, .5)
    wash.addColorStop(0, '#f9d89a56')
    wash.addColorStop(.55, '#efc57a1e')
    wash.addColorStop(1, '#efc57a00')
    ctx.fillStyle = wash
    ctx.fillRect(0, 0, 1, 1)
    ctx.shadowColor = '#000c'
    ctx.shadowBlur = 30
    ctx.shadowOffsetY = 19
    ctx.fillStyle = '#171615'
    ctx.fillRect(.088, .245, .824, .51)
  })

  const frame = new THREE.Mesh(new THREE.BoxGeometry(7.26, 2.81, 0.08), bronze)
  frame.position.z = 0.043
  const trim = new THREE.Mesh(new THREE.BoxGeometry(7.076, 2.676, 0.012),
    new THREE.MeshBasicMaterial({ color: 0xb4945e, toneMapped: false }))
  trim.position.z = 0.087
  const map = new THREE.TextureLoader().load(valuesPoster)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  const picture = new THREE.Mesh(new THREE.PlaneGeometry(7.04, 2.64),
    new THREE.MeshBasicMaterial({ map, toneMapped: false }))
  picture.position.z = 0.094
  wall.add(frame, trim, picture)
}

export function installSignage(group, bronze) {
  installValuesPoster(group, bronze)
  const frame = new THREE.Mesh(new THREE.BoxGeometry(7.26, 2.86, 0.12), bronze)
  frame.position.set(0, 2.76, -6.74)
  group.add(frame)
  print(group, 7.18, 2.78, 0, 2.76, -6.675, landscape)

  for (const side of [-1, 1]) {
    const ink = side < 0 ? '#dfc29a' : '#8eccca'
    // 从连廊能看见对面墙上的展名。观众走到展品跟前时，标题留在侧面。
    const [titleY, titleZ] = side < 0 ? [3.28, 3.1] : [2.7, 0]
    print(group, 6, 2.4, side * 17.77, titleY, titleZ, (ctx, w) => {
      ctx.textAlign = 'center'
      ctx.fillStyle = ink
      ctx.font = '58px Georgia, serif'
      ctx.fillText(side < 0 ? '01     /     R I G I D   S H A D O W' : '02     /     W A V E   C A U S T I C S', w / 2, 188)
      ctx.font = '600 164px ' + serif
      ctx.fillStyle = '#efe9d9'
      ctx.fillText(side < 0 ? '山水 · 刚体光影' : '鲲鹏 · 北冥水镜', w / 2, 461)
      ctx.fillStyle = ink
      ctx.fillRect(w / 2 - 76, 540, 152, 4)
      ctx.font = '54px ' + serif
      ctx.fillText(side < 0 ? '转动晶球，观察同一座雕塑投下不同的字。' : '一次扰动，水波先后聚成两幅图案。', w / 2, 680)
    }, -side * Math.PI / 2)

    // 背墙的洗墙光与金属踢脚线，保留展品周围的暗部层次。
    print(group, 12.94, 5.6, side * 11.29, 2.95, -6.79, (ctx, w, h) => {
      ctx.scale(1, 0.74)
      const glow = ctx.createRadialGradient(w / 2, 0, 0, w / 2, 0, w * 0.63)
      glow.addColorStop(0, ink + '65')
      glow.addColorStop(0.56, ink + '26')
      glow.addColorStop(1, ink + '00')
      ctx.fillStyle = glow
      ctx.fillRect(0, 0, w, h / 0.74)
    })
    const rim = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.017, 0.024),
      new THREE.MeshBasicMaterial({color: side < 0 ? 0x836f51 : 0x417a7b}))
    rim.position.set(side * 11.3, 0.12, -6.76)
    group.add(rim)
  }
}

// 静态退脚的接触阴影和反射光，避免在漫游时反复渲染整馆的阴影贴图。
export function installFloorLighting(group) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')
  const fade = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  fade.addColorStop(0, '#ffffff')
  fade.addColorStop(0.42, '#ffffffaa')
  fade.addColorStop(1, '#ffffff00')
  ctx.fillStyle = fade
  ctx.fillRect(0, 0, 128, 128)
  const map = new THREE.CanvasTexture(canvas)
  function patch(x, z, w, d, color, opacity) {
    const m = new THREE.MeshBasicMaterial({
      map, color, transparent: true, opacity, depthWrite: false,
      blending: color ? THREE.AdditiveBlending : THREE.NormalBlending,
      toneMapped: false
    })
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m)
    mesh.rotation.x = -Math.PI / 2
    mesh.position.set(x, 0.006, z)
    mesh.renderOrder = color ? -2 : -1
    group.add(mesh)
  }
  patch(-11.8, -0.6, 9.5, 8, 0xb9a27d, 0.24)
  patch(-8.05, -2.55, 4.6, 6.5, 0xf9eed8, 0.13)
  patch(11, -0.5, 10.8, 7, 0x459da7, 0.26)
  patch(-11.8, -0.6, 3.8, 3.8, 0, 0.97)
  patch(-11.13, 2.15, 3.6, 1.75, 0, 0.96)
  patch(11, -0.5, 7.6, 4.35, 0, 0.97)
  patch(11, 0.84, 3.7, 1.65, 0, 0.88)
  patch(0, -4.15, 5.3, 2.3, 0, 0.82)
}
