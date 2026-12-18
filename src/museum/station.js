import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

export function slab(parent, material, size, center, radius = 0.018) {
  const mesh = new THREE.Mesh(new RoundedBoxGeometry(...size, 2, radius), material)
  mesh.position.set(...center)
  parent.add(mesh)
  return mesh
}

// 斜嵌在展台上的触屏。外框和屏幕共用一个拾取面，背面不能穿透点击。
export function createStation(parent, { kind, width, center, tilt }) {
  const isText = kind === 'text'
  const label = isText ? '编辑文字与手绘' : '编辑图像'
  const accent = isText ? '#eed9af' : '#73e1d4'
  const height = width * 0.32
  const frame = new THREE.Group()
  frame.name = label
  frame.position.set(...center)
  frame.rotation.x = -tilt
  parent.add(frame)

  const shell = new THREE.MeshStandardMaterial({ color: 0x242829, metalness: 0.6, roughness: 0.38 })
  const trim = new THREE.MeshBasicMaterial({ color: accent, toneMapped: false })
  slab(frame, shell, [width + 0.09, height + 0.09, 0.084], [0, 0, -0.051], 0.032)
  slab(frame, trim, [width + 0.052, height + 0.052, 0.014], [0, 0, -0.011], 0.006)

  const panel = document.createElement('canvas')
  panel.width = 1200
  panel.height = 384
  const ctx = panel.getContext('2d')
  const texture = new THREE.CanvasTexture(panel)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }))
  frame.add(glass)
  const hit = new THREE.Mesh(new THREE.PlaneGeometry(width + 0.096, height + 0.096),
    new THREE.MeshBasicMaterial({ visible: false }))
  hit.position.z = 0.002
  frame.add(hit)

  function draw(title, images) {
    const wash = ctx.createLinearGradient(0, 0, 920, 580)
    wash.addColorStop(0, isText ? '#383c37' : '#123d46')
    wash.addColorStop(1, '#0d151a')
    ctx.fillStyle = wash
    ctx.fillRect(0, 0, panel.width, panel.height)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    if (isText && images) {
      const n = images.length, side = 156
      for (let i = 0; i < n; i++) {
        const row = Math.floor(i / 2)
        const x = i === 2 && n === 3 ? 148 : 60 + (i % 2) * 176
        ctx.drawImage(images[i], x, n === 2 ? 114 : 26 + row * 176, side, side)
      }
    } else if (isText) {
      ctx.fillStyle = accent
      const family = '"STSong","SimSun","Segoe UI Emoji",serif'
      ctx.font = 'bold 156px ' + family
      const size = 156 * Math.min(1, 364 / ctx.measureText(title).width)
      ctx.font = 'bold ' + size + 'px ' + family
      ctx.fillText(title, 227, 197)
    } else {
      // 复用两幅当前目标缩略图，改画后展台也随之更新。
      ctx.drawImage(images[0], 12, 28, 315, 158)
      ctx.drawImage(images[1], 109, 184, 315, 158)
    }
    ctx.fillStyle = accent
    ctx.globalAlpha = 0.45
    ctx.fillRect(444, 75, 3, 234)
    ctx.globalAlpha = 1
    ctx.font = '600 110px "Microsoft YaHei","PingFang SC",sans-serif'
    ctx.fillStyle = '#fffaf0'
    ctx.fillText(isText ? '文字·手绘' : label, 732, 199)
    ctx.lineWidth = 14
    ctx.lineCap = ctx.lineJoin = 'round'
    ctx.strokeStyle = accent
    ctx.beginPath()
    ctx.moveTo(1042, 238)
    ctx.lineTo(1132, 148)
    ctx.lineTo(1051, 148)
    ctx.moveTo(1132, 148)
    ctx.lineTo(1132, 229)
    ctx.stroke()
    texture.needsUpdate = true
  }

  function hover(active) {
    trim.color.set(accent).multiplyScalar(active ? 1.1 : 0.28)
    glass.material.color.setScalar(active ? 1.4 : 1)
  }
  hover(false)
  return { hit, label, hover, draw }
}
