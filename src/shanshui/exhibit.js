import * as THREE from 'three'
import { createStation, slab } from '../museum/station.js'
import { createFormation, layer } from './formation.js'
import {
  size, works, getWork, GLAZE_PRESETS,
  rasterTextGlyph, isPictographic,
  tourQuat, quatToMat3, mulQuat, slerpQuat,
  quatFromAxisAngle, quatAngleDeg, sphericalAngles,
  worldMatrixFromLight, projectBoxZonogon, randomSequence
} from './sculpture.mjs'

// 移植自 shanshui-shadow-sculpture/dist/metal.mjs 的纯刚体 WebGL2/GLSL3 着色器
const SCULPTURE_VERT = `
in vec3 position;
in vec3 normal;
in vec3 aCenter;
in vec3 aDims;
in float aTone;
in float aLayer;
uniform float uFront;

uniform mat4 modelMatrix;
uniform mat4 viewMatrix;
uniform mat4 projectionMatrix;
uniform vec3 cameraPosition;

uniform mat3 uBasis;
uniform float uUnits;
uniform float uScale;

out vec3 vPoint;
out vec3 vRelative;
out vec3 vViewYDown;
flat out vec3 vNormal;
flat out vec3 vRadii;
flat out float vTone;
flat out float vHeat;

void main() {
  if (aLayer > uFront) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  vHeat = 1.0 - smoothstep(0.0, 0.11, uFront - aLayer);
  vec3 corner = position * 2.0;
  vRadii = aDims * 0.5;
  vRelative = vRadii * corner;
  vPoint = aCenter + vRelative;
  vTone = aTone;
  vNormal = normal;

  vec3 p = vPoint / uUnits;
  vec3 w = uBasis * p;
  // sculpture.mjs 使用 Y-down 坐标系，转换至 Three.js Y-up 世界坐标
  vec3 localUp = vec3(w.x, -w.y, w.z) * uScale;
  vec4 wp = modelMatrix * vec4(localUp, 1.0);
  vec3 viewWorld = cameraPosition - wp.xyz;
  vViewYDown = vec3(viewWorld.x, -viewWorld.y, viewWorld.z);

  gl_Position = projectionMatrix * viewMatrix * wp;
}
`

const SCULPTURE_FRAG = `
precision highp float;
precision highp sampler3D;

uniform mat3 uBasis;
uniform vec3 uRay;
uniform vec3 uGlazeA;
uniform vec3 uGlazeB;
uniform vec3 uEdgeTint;
uniform float uUnits;
uniform sampler3D uOccupancy;

in vec3 vPoint;
in vec3 vRelative;
in vec3 vViewYDown;
flat in vec3 vNormal;
flat in vec3 vRadii;
flat in float vTone;
flat in float vHeat;
uniform vec3 uEmber;

out vec4 outColor;

float hash21(vec2 v) {
  vec3 p = fract(vec3(v.xyx) * vec3(.1031, .1030, .0973));
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
float hash31(vec3 p) {
  p = fract(p * vec3(.1031, .1030, .0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}
float vnoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float n000 = hash31(i);
  float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
  float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
  float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
  float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
  float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
  float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
  float n111 = hash31(i + vec3(1.0, 1.0, 1.0));
  float nx00 = mix(n000, n100, f.x);
  float nx10 = mix(n010, n110, f.x);
  float nx01 = mix(n001, n101, f.x);
  float nx11 = mix(n011, n111, f.x);
  return mix(mix(nx00, nx10, f.y), mix(nx01, nx11, f.y), f.z);
}
float mass(vec3 dir, float d, float lod) {
  return textureLod(uOccupancy, (vPoint + dir * d) / uUnits + 0.5, lod).r;
}

void main() {
  // 1. 细腻陶瓷边缘倒角法线与边缘距离
  vec3 margin = vRadii - abs(vRelative) + abs(vNormal) * 100.0;
  float edge = min(margin.x, min(margin.y, margin.z));
  vec3 bevel = pow(clamp(1.0 - margin / 0.46, 0.0, 1.0), vec3(1.35)) * sign(vRelative);
  vec3 n = normalize(vNormal + bevel * 0.84);
  vec3 N = normalize(uBasis * n);
  vec3 V = normalize(vViewYDown);
  vec3 L = normalize(uBasis * uRay);
  vec3 H = normalize(L + V);

  // 2. 多尺度 3D 体素环境光遮蔽
  float occ = mass(vNormal, 1.0, 0.75) * 0.68
            + mass(vNormal, 2.5, 1.65) * 0.72
            + mass(vNormal, 5.6, 2.75) * 0.66
            + mass(vNormal, 10.8, 3.65) * 0.54
            + mass(vNormal, 18.0, 4.45) * 0.38;
  float ao = exp(-occ * 0.86);
  float crevice = clamp(1.0 - ao, 0.0, 1.0);

  // 3. 10 步锥形步进柔自阴影
  float facing = max(dot(n, uRay), 0.0);
  float visibility = 1.0;
  if (facing > 0.001) {
    for (int i = 1; i <= 10; i++) {
      float fi = float(i);
      float stepSize = 0.85 + fi * fi * 1.12;
      vec3 at = (vPoint + vNormal * 0.58 + uRay * stepSize) / uUnits + 0.5;
      if (any(lessThan(at, vec3(0.0))) || any(greaterThan(at, vec3(1.0)))) break;
      float lod = log2(1.0 + stepSize * 0.24);
      float density = textureLod(uOccupancy, at, lod).r;
      visibility *= 1.0 - density * (0.82 - 0.03 * fi);
    }
  }
  visibility = smoothstep(0.04, 0.98, visibility);

  // 4. 三维物空间窑变釉色变化与细微铁星颗粒
  float kilnCloud = vnoise(vPoint * 0.11 + vec3(vTone * 7.3, 0.0, vTone * 4.1));
  float kilnFlow = vnoise(vec3(vPoint.x * 0.22, vPoint.y * 0.07, vPoint.z * 0.22) + vTone * 3.7);
  float fineClay = vnoise(vPoint * 0.72) - 0.5;
  float speck = smoothstep(0.915, 0.985, hash31(floor(vPoint * 1.65)));

  // 5. 釉面基底色：块体微差 + 窑变云气 + 凹缝积釉 + 倒角“出筋”
  float lip = 1.0 - smoothstep(0.03, 0.40, edge);
  float toneMix = clamp(0.12 + vTone * 0.52 + (kilnCloud - 0.5) * 0.22 + (kilnFlow - 0.5) * 0.12, 0.0, 1.0);
  vec3 glazeBody = mix(uGlazeA, uGlazeB, toneMix);
  glazeBody = mix(glazeBody, glazeBody * vec3(0.78, 0.84, 0.84), crevice * 0.34);
  glazeBody = mix(glazeBody, uEdgeTint, lip * 0.22);
  glazeBody *= (1.0 + fineClay * 0.042 - speck * 0.065);

  vec3 deepGlaze = mix(uGlazeA * vec3(0.24, 0.28, 0.28), vec3(0.09, 0.11, 0.11), 0.34);

  // 6. 展厅物理照明
  float sun = facing * visibility;
  float sky = smoothstep(-0.28, 0.92, -N.y);
  float leftFill = max(0.0, -N.x * 0.62 + N.z * 0.78);
  vec3 paperDir = normalize(vec3(0.92, -0.06, 0.36));
  float paperBounce = max(0.0, dot(N, paperDir)) * smoothstep(-0.20, 0.86, N.x);
  float plinthBounce = max(0.0, N.y) * smoothstep(-0.2, 0.9, N.y);

  float lit = 0.16 + 0.58 * sun + 0.21 * sky + 0.12 * leftFill;
  float shaded = mix(0.26, 1.0, ao);
  vec3 diffuse = mix(deepGlaze, glazeBody, clamp(lit * shaded, 0.03, 1.0)) * (0.76 + 0.28 * lit);

  vec3 bounce = vec3(0.96, 0.90, 0.79) * paperBounce * 0.14 * (0.35 + 0.65 * ao);
  vec3 under = mix(uGlazeA, vec3(0.24, 0.26, 0.27), 0.55) * plinthBounce * 0.095 * (0.4 + 0.6 * ao);

  // 7. 哑光釉面双叶缎面高光 + 倒角擦光 + 菲涅尔微润感
  float NdV = max(0.0, dot(N, V));
  float NdH = max(0.0, dot(N, H));
  float fresnel = pow(1.0 - NdV, 3.2);
  float satinLobe = pow(NdH, 14.0) * 0.115;
  float glazeLobe = pow(NdH, 72.0) * 0.165;
  vec3 H2 = normalize(normalize(vec3(-0.38, -0.68, 0.62)) + V);
  float fillSheen = pow(max(0.0, dot(N, H2)), 20.0) * 0.055;

  vec3 specCol = mix(vec3(0.96, 0.95, 0.91), uEdgeTint, 0.28);
  vec3 spec = specCol * ((satinLobe + glazeLobe) * (0.26 + 0.74 * visibility) * (0.32 + 0.68 * facing) + fillSheen) * (0.34 + 0.66 * ao);
  vec3 rim = mix(uEdgeTint, vec3(0.92, 0.91, 0.86), 0.30) * (fresnel * 0.13 * (0.40 + 0.60 * ao) + lip * (0.065 + 0.155 * ao) * (0.40 + 0.60 * max(sky, sun)));
  vec3 keyWarm = vec3(0.98, 0.95, 0.89) * sun * 0.065 * (0.38 + 0.62 * ao);

  vec3 rgb = diffuse + bounce + under + spec + rim + keyWarm;
  rgb = mix(rgb, uEmber * (0.75 + 0.32 * lip + 0.18 * vTone), vHeat * 0.94);
  rgb += vec3(0.46, 0.39, 0.25) * lip * vHeat;
  vec3 hi = max(rgb - vec3(0.76), vec3(0.0));
  rgb = min(rgb, vec3(0.76)) + hi / (vec3(1.0) + hi * 1.45);
  float dither = (hash21(floor(gl_FragCoord.xy)) - 0.5) / 255.0;
  outColor = vec4(clamp(rgb + dither, 0.0, 1.0), 1.0);
}
`

// 克制柔和的 3D 体积光束锥着色器
const BEAM_VERT = `
varying vec3 vNormalView;
varying vec3 vViewPos;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vViewPos = -mv.xyz;
  vNormalView = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * mv;
}
`

const BEAM_FRAG = `
uniform vec3 uColor;
uniform float uOpacity;
varying vec3 vNormalView;
varying vec3 vViewPos;
varying vec2 vUv;
void main() {
  vec3 N = normalize(vNormalView);
  vec3 V = normalize(vViewPos);
  float edge = pow(abs(dot(N, V)), 1.65);
  float axial = smoothstep(0.0, 0.18, 1.0 - vUv.y) * smoothstep(0.0, 0.82, vUv.y);
  float alpha = edge * axial * uOpacity;
  gl_FragColor = vec4(uColor, alpha);
}
`

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

export function splitGraphemes(raw) {
  const cleaned = raw.replace(/\s+/g, '')
  if (typeof Intl !== 'undefined' && Intl.Segmenter) {
    const seg = new Intl.Segmenter('zh', { granularity: 'grapheme' })
    return Array.from(seg.segment(cleaned), item => item.segment)
  }
  return [...cleaned]
}

// 预渲染暖白手工棉纸基底（含宣纸帘纹与有机微纤维）
function createPaperBaseCanvas(res, tint = [0.945, 0.925, 0.886]) {
  const c = document.createElement('canvas')
  c.width = c.height = res
  const ctx = c.getContext('2d')
  const [tr, tg, tb] = tint

  const r1 = Math.round(tr * 255), g1 = Math.round(tg * 254), b1 = Math.round(tb * 252)
  const r2 = Math.round(tr * 238), g2 = Math.round(tg * 235), b2 = Math.round(tb * 230)
  const grad = ctx.createLinearGradient(0, 0, res, res)
  grad.addColorStop(0, `rgb(${r1},${g1},${b1})`)
  grad.addColorStop(1, `rgb(${r2},${g2},${b2})`)
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, res, res)

  const rad = ctx.createRadialGradient(res * 0.45, res * 0.45, res * 0.08, res * 0.5, res * 0.5, res * 0.78)
  rad.addColorStop(0, 'rgba(255, 253, 246, 0.16)')
  rad.addColorStop(0.68, 'rgba(255, 252, 244, 0)')
  rad.addColorStop(1, 'rgba(65, 56, 44, 0.08)')
  ctx.fillStyle = rad
  ctx.fillRect(0, 0, res, res)

  const rand = randomSequence(9104)
  ctx.strokeStyle = 'rgba(104, 93, 78, 0.025)'
  ctx.lineWidth = 1
  for (let py = 0; py < res; py += 7) {
    const jitter = (rand() - 0.5) * 1.1
    ctx.beginPath()
    ctx.moveTo(0, py + jitter)
    ctx.lineTo(res, py - jitter)
    ctx.stroke()
  }

  for (let i = 0; i < 1600; i++) {
    const px = rand() * res
    const py = rand() * res
    const dark = rand() > 0.45
    const len = 3 + rand() * 7
    const ang = (rand() - 0.5) * 0.5
    ctx.fillStyle = dark ? 'rgba(94, 84, 70, 0.03)' : 'rgba(255, 253, 248, 0.055)'
    ctx.save()
    ctx.translate(px, py)
    ctx.rotate(ang)
    ctx.fillRect(0, 0, len, 1.1)
    ctx.restore()
  }

  // 内框凹槽微影
  ctx.strokeStyle = 'rgba(38, 33, 26, 0.16)'
  ctx.lineWidth = 4
  ctx.strokeRect(2, 2, res - 4, res - 4)

  return c
}

export function createShanshuiExhibit(scene, camera, domElement) {
  const root = new THREE.Group()
  root.name = 'ShanshuiExhibit'
  scene.add(root)

  const SCULPTURE_POS = new THREE.Vector3(-11.8, 2.34, -0.6)
  const SCREEN_POS = new THREE.Vector3(-8.05, 2.34, -2.55)
  const ORB_POS = new THREE.Vector3(-11.8, 1.38, 2.15)
  // 局部投影轴 +Z 指向灯头。幕心、雕塑与灯头共线，观众从侧面看到的是同一件作品。
  const lightAxis = SCULPTURE_POS.clone().sub(SCREEN_POS).normalize()
  const LAMP_POS = SCULPTURE_POS.clone().addScaledVector(lightAxis, 4.44)
  const BETA = Math.atan2(-lightAxis.x, lightAxis.z)

  // 1. 玄武岩退脚石台（Shadow-reveal recessed plinth）
  const plinthGroup = new THREE.Group()
  plinthGroup.position.set(SCULPTURE_POS.x, 0, SCULPTURE_POS.z)

  const basaltMat = new THREE.MeshStandardMaterial({
    color: 0x25292c,
    roughness: 0.72,
    metalness: 0.12
  })
  const basaltDarkMat = new THREE.MeshStandardMaterial({
    color: 0x131618,
    roughness: 0.85,
    metalness: 0.08
  })
  const bronzeRingMat = new THREE.MeshStandardMaterial({
    color: 0x8f8574,
    roughness: 0.35,
    metalness: 0.75
  })

  // 内收阴影退脚
  const recessedBase = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.94, 0.14, 48), basaltDarkMat)
  recessedBase.position.y = 0.07
  plinthGroup.add(recessedBase)

  // 主圆柱石台
  const mainPlinth = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.08, 0.88, 64), basaltMat)
  mainPlinth.position.y = 0.14 + 0.44
  plinthGroup.add(mainPlinth)

  // 顶缘微倒角台面
  const chamferTop = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1.06, 0.05, 64), basaltMat)
  chamferTop.position.y = 1.045
  plinthGroup.add(chamferTop)

  // 纤细暗铜转台刻度环
  const dialRing = new THREE.Mesh(new THREE.TorusGeometry(0.91, 0.008, 12, 72), bronzeRingMat)
  dialRing.rotation.x = Math.PI / 2
  dialRing.position.y = 1.072
  plinthGroup.add(dialRing)

  root.add(plinthGroup)

  // 2. 纯刚体雕塑 InstancedMesh + 3D 体素占用纹理
  const occField = new Uint8Array(size * size * size)
  const occTexture = new THREE.Data3DTexture(occField, size, size, size)
  occTexture.format = THREE.RedFormat
  occTexture.type = THREE.UnsignedByteType
  occTexture.minFilter = THREE.LinearMipmapLinearFilter
  occTexture.magFilter = THREE.LinearFilter
  occTexture.generateMipmaps = true
  occTexture.wrapS = occTexture.wrapT = occTexture.wrapR = THREE.ClampToEdgeWrapping
  occTexture.unpackAlignment = 1

  const sculptureUniforms = {
    uFront: { value: 2 },
    uEmber: { value: new THREE.Color() },
    uBasis: { value: new THREE.Matrix3() },
    uRay: { value: new THREE.Vector3(0, 0, 1) },
    uGlazeA: { value: new THREE.Vector3(0.34, 0.45, 0.42) },
    uGlazeB: { value: new THREE.Vector3(0.64, 0.74, 0.70) },
    uEdgeTint: { value: new THREE.Vector3(0.76, 0.75, 0.69) },
    uUnits: { value: size },
    uScale: { value: 1.72 },
    uOccupancy: { value: occTexture }
  }

  const sculptureMaterial = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    // 顶点着色器的 Y-down → Y-up 反射翻转了三角形绕序。保留朝外表面及其原始法线。
    side: THREE.BackSide,
    vertexShader: SCULPTURE_VERT,
    fragmentShader: SCULPTURE_FRAG,
    uniforms: sculptureUniforms
  })

  const unitBox = new THREE.BoxGeometry(1, 1, 1)
  let sculptureMesh = null

  // 用于射线拾取雕塑的透明包围球
  const sculptureHitSphere = new THREE.Mesh(
    new THREE.SphereGeometry(1.02, 24, 18),
    new THREE.MeshBasicMaterial({ visible: false })
  )
  sculptureHitSphere.position.copy(SCULPTURE_POS)
  root.add(sculptureHitSphere)

  // 3. 右侧实体装裱暖白棉纸荧幕（CanvasTexture 零误差实时绘制 projectBoxZonogon 双层半影）
  const SCREEN_RES = 1024
  const screenCanvas = document.createElement('canvas')
  screenCanvas.width = screenCanvas.height = SCREEN_RES
  const screenCtx = screenCanvas.getContext('2d')
  let paperBase = createPaperBaseCanvas(SCREEN_RES)

  const screenTexture = new THREE.CanvasTexture(screenCanvas)
  screenTexture.colorSpace = THREE.SRGBColorSpace
  screenTexture.anisotropy = 8

  const screenGroup = new THREE.Group()
  screenGroup.position.copy(SCREEN_POS)
  // 面向雕塑与来光方向微倾
  screenGroup.lookAt(SCULPTURE_POS)

  const screenW = 2.86
  const screenH = 2.86
  const paperPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(screenW, screenH),
    new THREE.MeshBasicMaterial({ map: screenTexture })
  )
  paperPlane.position.z = 0.045
  screenGroup.add(paperPlane)

  // 深烟熏胡桃/氧化暗铜实体装裱画框
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x2d2a27,
    roughness: 0.48,
    metalness: 0.45
  })
  const frameDepth = 0.09
  const frameThick = 0.055
  const frameBack = new THREE.Mesh(new THREE.BoxGeometry(screenW + frameThick * 2, screenH + frameThick * 2, frameDepth), frameMat)
  frameBack.position.z = -0.005
  screenGroup.add(frameBack)

  // 画框支撑立柱（落于地面）
  const standMat = new THREE.MeshStandardMaterial({ color: 0x1e2022, roughness: 0.65, metalness: 0.3 })
  for (const sx of [-1.05, 1.05]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, SCREEN_POS.y - screenH / 2, 0.08), standMat)
    leg.position.set(sx, -(screenH / 2 + (SCREEN_POS.y - screenH / 2) / 2), -0.02)
    screenGroup.add(leg)
  }

  root.add(screenGroup)

  // 4. 左侧实体轨道射灯 + 克制柔和的 3D 体积光锥
  const trackRail = new THREE.Mesh(
    new THREE.BoxGeometry(0.1, 0.06, 5.2),
    new THREE.MeshStandardMaterial({ color: 0x1a1c1e, roughness: 0.5, metalness: 0.6 })
  )
  trackRail.position.set(LAMP_POS.x, 5.72, LAMP_POS.z)
  root.add(trackRail)

  // 吊杆
  const stemH = 5.72 - LAMP_POS.y
  const lampStem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.025, stemH, 12),
    new THREE.MeshStandardMaterial({ color: 0x202225, roughness: 0.45, metalness: 0.65 })
  )
  lampStem.position.set(LAMP_POS.x, LAMP_POS.y + stemH / 2, LAMP_POS.z)
  root.add(lampStem)

  // 射灯灯筒
  const lampGroup = new THREE.Group()
  lampGroup.position.copy(LAMP_POS)
  lampGroup.lookAt(SCULPTURE_POS)

  const housing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.15, 0.38, 24),
    new THREE.MeshStandardMaterial({ color: 0x242628, roughness: 0.4, metalness: 0.7 })
  )
  housing.rotation.x = Math.PI / 2
  lampGroup.add(housing)

  const lens = new THREE.Mesh(
    new THREE.CircleGeometry(0.125, 24),
    new THREE.MeshBasicMaterial({ color: 0xfff5e0 })
  )
  lens.position.z = 0.192
  lampGroup.add(lens)
  root.add(lampGroup)

  // 3D 体积光束锥（从射灯口指向雕塑与纸幕）
  const beamDir = new THREE.Vector3().subVectors(SCREEN_POS, LAMP_POS)
  const beamLen = beamDir.length() * 0.88
  const beamGeo = new THREE.ConeGeometry(1.52, beamLen, 40, 1, true)
  // 默认圆锥尖端在 +Y/2，底面在 -Y/2；翻转平移使其从原点沿 +Z 发出
  beamGeo.translate(0, -beamLen / 2, 0)
  beamGeo.rotateX(-Math.PI / 2)

  const beamMat = new THREE.ShaderMaterial({
    vertexShader: BEAM_VERT,
    fragmentShader: BEAM_FRAG,
    uniforms: {
      uColor: { value: new THREE.Color(0xf6ecd8) },
      uOpacity: { value: 0.115 }
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
  })
  const beamMesh = new THREE.Mesh(beamGeo, beamMat)
  beamMesh.position.copy(LAMP_POS)
  beamMesh.lookAt(SCREEN_POS)
  root.add(beamMesh)

  // 一号厅真实展厅照明
  const room1Spot = new THREE.SpotLight(0xfff1d8, 26, 18, Math.PI / 4.2, 0.65, 1.35)
  room1Spot.position.copy(LAMP_POS)
  room1Spot.target.position.copy(SCULPTURE_POS)
  root.add(room1Spot, room1Spot.target)

  const room1Fill = new THREE.PointLight(0xeae3d4, 7, 14, 1.6)
  room1Fill.position.set(-10.2, 4.7, 2.5)
  root.add(room1Fill)

  // 5. 雕塑前方“魔法球”3D 交互控制台（Trackball Orb）
  const consoleGroup = new THREE.Group()
  consoleGroup.position.set(ORB_POS.x, 0, ORB_POS.z)

  // 晶球和斜触屏共用退脚石台。两者拾取范围分离，按住晶球只转动作品。
  slab(consoleGroup, basaltDarkMat, [1.87, 0.11, 0.57], [0.67, 0.055, 0])
  const desk = slab(consoleGroup, basaltMat, [2.04, 0.9, 0.68], [0.67, 0.56, 0])
  slab(consoleGroup, bronzeRingMat, [2, 0.018, 0.65], [0.67, 1.019, 0])
  slab(consoleGroup, basaltMat, [2.06, 0.068, 0.7], [0.67, 1.062, 0])
  slab(consoleGroup, basaltDarkMat, [1.22, 0.16, 0.25], [1.0, 1.16, 0.08])
  const station = createStation(consoleGroup, {
    kind: 'text', width: 1.21, center: [1.0, 1.217, 0.28], tilt: 0.56
  })

  // 暗铜托碗（承托魔法球）
  const cradleRing = new THREE.Mesh(new THREE.TorusGeometry(0.245, 0.016, 16, 48), bronzeRingMat)
  cradleRing.rotation.x = Math.PI / 2
  cradleRing.position.y = 1.16
  consoleGroup.add(cradleRing)

  const cradleBase = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.20, 0.09, 36), basaltMat)
  cradleBase.position.y = 1.12
  consoleGroup.add(cradleBase)

  // 晶石魔法球本体 + 随四元数同步旋转的经纬环与字形停驻发光锚点
  const orbPivot = new THREE.Group()
  orbPivot.position.y = ORB_POS.y

  const orbCoreMat = new THREE.MeshPhysicalMaterial({
    color: 0x3b4d4a,
    emissive: 0x20322e,
    emissiveIntensity: 0.65,
    roughness: 0.16,
    metalness: 0.08,
    // 使用透明高光层，避免为一颗晶球额外离屏渲染整座展馆。
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
    transparent: true,
    opacity: 0.78
  })
  const orbMesh = new THREE.Mesh(new THREE.SphereGeometry(0.225, 40, 32), orbCoreMat)
  orbPivot.add(orbMesh)

  // 精密经纬环（与当前四元数同步旋转，给用户直观的球面转动反馈）
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xb9d0c4, transparent: true, opacity: 0.55 })
  const eqRing = new THREE.Mesh(new THREE.TorusGeometry(0.232, 0.004, 10, 64), ringMat)
  eqRing.rotation.x = Math.PI / 2
  const merRing1 = new THREE.Mesh(new THREE.TorusGeometry(0.232, 0.004, 10, 64), ringMat)
  const merRing2 = new THREE.Mesh(new THREE.TorusGeometry(0.232, 0.0035, 10, 64), ringMat)
  merRing2.rotation.y = Math.PI / 2
  orbPivot.add(eqRing, merRing1, merRing2)

  // 字形停驻发光锚点容器
  const anchorsGroup = new THREE.Group()
  orbPivot.add(anchorsGroup)

  // 外圈悬浮提示环（静态底座光环）
  const haloRingMat = new THREE.MeshBasicMaterial({ color: 0x9ab8aa, transparent: true, opacity: 0.35 })
  const haloRing = new THREE.Mesh(new THREE.TorusGeometry(0.295, 0.004, 8, 64), haloRingMat)
  haloRing.rotation.x = Math.PI / 2
  haloRing.position.y = ORB_POS.y - 0.16
  consoleGroup.add(haloRing)

  // 魔法球微弱柔和补光
  const orbGlowLight = new THREE.PointLight(0x98c0b0, 1.8, 3.2, 1.8)
  orbGlowLight.position.set(0, ORB_POS.y + 0.05, 0)
  consoleGroup.add(orbGlowLight)

  consoleGroup.add(orbPivot)
  root.add(consoleGroup)

  // ---------------- 核心算法状态（100% 复用 sculpture.mjs） ----------------
  let activeWork = getWork(works[0].id)
  let solver = null, pending = null
  let selectedGlaze = GLAZE_PRESETS[0].id
  let selectedStyle = 'auto'
  let currentQ = activeWork.stops[0].q
  let tourDeg = 0
  let onTour = true
  let motion = null
  let isActiveRoom = false
  let firstVisit = true
  let formation = null
  const effects = createFormation(root, SCULPTURE_POS, sculptureUniforms.uScale.value)
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  let shadowDirty = true
  const polyBuf = new Float64Array(12)
  const listeners = new Set()

  function notify() {
    const M = quatToMat3(currentQ)
    let matchedStopIdx = -1
    for (let i = 0; i < activeWork.stops.length; i++) {
      if (quatAngleDeg(currentQ, activeWork.stops[i].q) < 2.2) {
        matchedStopIdx = i
        break
      }
    }
    const angles = sphericalAngles(M)
    const state = {
      work: activeWork,
      formation: formation?.phase || null,
      glazeId: selectedGlaze,
      style: selectedStyle,
      tourDeg,
      onTour,
      playing: Boolean(motion?.repeat),
      matchedStopIdx,
      angles
    }
    for (const fn of listeners) fn(state)
  }

  function rebuildOrbAnchors(work) {
    while (anchorsGroup.children.length) {
      const ch = anchorsGroup.children[0]
      anchorsGroup.remove(ch)
      ch.geometry.dispose()
      ch.material.dispose()
    }
    const anchorGeo = new THREE.SphereGeometry(0.019, 16, 12)
    for (let i = 0; i < work.stops.length; i++) {
      const st = work.stops[i]
      const M = quatToMat3(st.q)
      // 灯光方向在雕塑局部坐标系下为 M 的第三行 (M[6], M[7], M[8])
      const dir = new THREE.Vector3(M[6], -M[7], M[8]).normalize()
      const mat = new THREE.MeshBasicMaterial({
        color: i === 0 ? 0xf2d9a0 : 0xaad9cc
      })
      const dot = new THREE.Mesh(anchorGeo, mat)
      dot.position.copy(dir).multiplyScalar(0.236)
      anchorsGroup.add(dot)
    }
  }

  function rebuildSculptureGeometry(work) {
    if (sculptureMesh) {
      root.remove(sculptureMesh)
      sculptureMesh.geometry.dispose()
      sculptureMesh = null
    }
    const blocks = work.blocks
    const count = blocks.length
    const instGeo = new THREE.InstancedBufferGeometry()
    instGeo.index = unitBox.index
    instGeo.attributes.position = unitBox.attributes.position
    instGeo.attributes.normal = unitBox.attributes.normal

    const centers = new Float32Array(count * 3)
    const dims = new Float32Array(count * 3)
    const tones = new Float32Array(count)

    for (let i = 0; i < count; i++) {
      const { x, y, z, w, h, d, tone } = blocks[i]
      centers[i * 3] = x + (w - size) * 0.5
      centers[i * 3 + 1] = y + (h - size) * 0.5
      centers[i * 3 + 2] = z + (d - size) * 0.5
      dims[i * 3] = w
      dims[i * 3 + 1] = h
      dims[i * 3 + 2] = d
      tones[i] = tone
    }

    instGeo.setAttribute('aCenter', new THREE.InstancedBufferAttribute(centers, 3))
    instGeo.setAttribute('aDims', new THREE.InstancedBufferAttribute(dims, 3))
    instGeo.setAttribute('aTone', new THREE.InstancedBufferAttribute(tones, 1))
    instGeo.setAttribute('aLayer', new THREE.InstancedBufferAttribute(new Float32Array(count), 1))
    instGeo.instanceCount = count

    sculptureMesh = new THREE.Mesh(instGeo, sculptureMaterial)
    sculptureMesh.position.copy(SCULPTURE_POS)
    // 顶点着色器会对所有体素作刚体旋转，包围球要覆盖整个体积而非单个方块。
    instGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Math.sqrt(3) * 0.5 * sculptureUniforms.uScale.value)
    root.add(sculptureMesh)

    // 更新 3D 体素占用纹理（用于精确 AO 与 10 步锥形软自阴影）
    occField.fill(0)
    for (const { x, y, z, w, h, d } of blocks) {
      const x0 = Math.max(0, Math.floor(x)), x1 = Math.min(size, Math.ceil(x + w))
      const y0 = Math.max(0, Math.floor(y)), y1 = Math.min(size, Math.ceil(y + h))
      const z0 = Math.max(0, Math.floor(z)), z1 = Math.min(size, Math.ceil(z + d))
      for (let k = z0; k < z1; ++k) {
        for (let j = y0; j < y1; ++j) {
          const start = (k * size + j) * size
          occField.fill(255, start + x0, start + x1)
        }
      }
    }
    occTexture.needsUpdate = true

    applyGlazeUniforms(work.theme)
    rebuildOrbAnchors(work)
  }

  function applyGlazeUniforms(theme) {
    sculptureUniforms.uGlazeA.value.set(...theme.glazeA)
    sculptureUniforms.uGlazeB.value.set(...theme.glazeB)
    const et = theme.edgeTint || theme.glazeB
    sculptureUniforms.uEdgeTint.value.set(...et)

    // 同步魔法球釉色微光
    orbCoreMat.color.setRGB(theme.glazeA[0] * 0.85, theme.glazeA[1] * 0.85, theme.glazeA[2] * 0.85)
    orbCoreMat.emissive.setRGB(theme.glazeA[0] * 0.42, theme.glazeA[1] * 0.42, theme.glazeA[2] * 0.42)
    ringMat.color.set(theme.accent)
    haloRingMat.color.set(theme.accent)
    orbGlowLight.color.set(theme.accent)

    paperBase = createPaperBaseCanvas(SCREEN_RES, theme.wallTint || [0.945, 0.925, 0.886])
    shadowDirty = true
  }

  function drawShadowToScreen(M, field = null, front = 2) {
    screenCtx.drawImage(paperBase, 0, 0)
    const pad = SCREEN_RES * 0.14
    const scalePx = (SCREEN_RES - pad * 2) / size
    const cx = SCREEN_RES * 0.5
    const cy = SCREEN_RES * 0.5

    screenCtx.save()
    screenCtx.beginPath()
    screenCtx.rect(18, 18, SCREEN_RES - 36, SCREEN_RES - 36)
    screenCtx.clip()

    screenCtx.beginPath()
    const work = field?.work ?? activeWork
    const blocks = work.blocks
    for (let i = 0; i < blocks.length; i++) {
      if (field && field.order[i] > front) continue
      projectBoxZonogon(blocks[i], M, polyBuf)
      screenCtx.moveTo(cx + polyBuf[0] * scalePx, cy + polyBuf[1] * scalePx)
      screenCtx.lineTo(cx + polyBuf[2] * scalePx, cy + polyBuf[3] * scalePx)
      screenCtx.lineTo(cx + polyBuf[4] * scalePx, cy + polyBuf[5] * scalePx)
      screenCtx.lineTo(cx + polyBuf[6] * scalePx, cy + polyBuf[7] * scalePx)
      screenCtx.lineTo(cx + polyBuf[8] * scalePx, cy + polyBuf[9] * scalePx)
      screenCtx.lineTo(cx + polyBuf[10] * scalePx, cy + polyBuf[11] * scalePx)
      screenCtx.closePath()
    }

    const [sr, sg, sb] = hexToRgb(work.theme.shadow)
    screenCtx.globalCompositeOperation = 'multiply'

    // 1. 平行光外半影
    screenCtx.save()
    screenCtx.globalAlpha = 0.25
    screenCtx.shadowColor = `rgba(${sr},${sg},${sb},0.85)`
    screenCtx.shadowBlur = 9
    screenCtx.fillStyle = `rgb(${sr},${sg},${sb})`
    screenCtx.fill()
    screenCtx.restore()

    // 2. 松烟墨本影
    const inkGrad = screenCtx.createLinearGradient(0, 0, SCREEN_RES, SCREEN_RES)
    inkGrad.addColorStop(0, `rgba(${sr},${sg},${sb},0.90)`)
    inkGrad.addColorStop(0.55, `rgba(${sr},${sg},${sb},0.86)`)
    inkGrad.addColorStop(1, `rgba(${sr},${sg},${sb},0.81)`)
    screenCtx.globalAlpha = 1
    screenCtx.fillStyle = inkGrad
    screenCtx.fill()
    screenCtx.restore()

    screenTexture.needsUpdate = true
    shadowDirty = false
  }

  function orient(M) {
    const W = worldMatrixFromLight(M, BETA)

    // Three.js Matrix3.set 接受行主序，与 sculpture.mjs 的 9 元行主序数组一致
    sculptureUniforms.uBasis.value.set(
      W[0], W[1], W[2],
      W[3], W[4], W[5],
      W[6], W[7], W[8]
    )
    sculptureUniforms.uRay.value.set(M[6], M[7], M[8])

    // 同步魔法球三维姿态（将 Y-down 的 W 转换为 Y-up 旋转矩阵）
    const rot4 = new THREE.Matrix4().set(
      W[0], -W[1], W[2], 0,
      -W[3], W[4], -W[5], 0,
      W[6], -W[7], W[8], 0,
      0, 0, 0, 1
    )
    orbPivot.quaternion.setFromRotationMatrix(rot4)
  }

  function applyQuat(q, pathDeg = null) {
    currentQ = q
    const M = quatToMat3(q)
    orient(M)
    drawShadowToScreen(M)

    let matchedStop = null
    for (const st of activeWork.stops) {
      if (quatAngleDeg(q, st.q) < 2.2) { matchedStop = st; break }
    }
    if (pathDeg !== null) {
      onTour = true
      tourDeg = Math.max(0, Math.min(activeWork.maxDegrees, pathDeg))
    } else if (matchedStop) {
      onTour = true
      tourDeg = matchedStop.degrees
    } else {
      onTour = false
    }
    notify()
  }

  function stopMotion() {
    finishFormation()
    motion = null
    notify()
  }

  function setTourDegrees(deg) {
    stopMotion()
    const clamped = Math.max(0, Math.min(activeWork.maxDegrees, deg))
    applyQuat(tourQuat(activeWork, clamped), clamped)
  }

  function nearestStopIdx() {
    let best = 0, bestAng = Infinity
    for (let i = 0; i < activeWork.stops.length; i++) {
      const a = quatAngleDeg(currentQ, activeWork.stops[i].q)
      if (a < bestAng) { bestAng = a; best = i }
    }
    return best
  }

  function turnToStop(stopIdx, repeat = false) {
    finishFormation()
    const target = activeWork.stops[stopIdx]
    if (!target) return
    const ang = quatAngleDeg(currentQ, target.q)
    if (!repeat && ang < 0.25) {
      motion = null
      applyQuat(target.q, target.degrees)
      return
    }
    const duration = repeat
      ? Math.max(950, (ang / 90) * 3600)
      : 280 + Math.min(ang / 90, 2) * 900
    if (onTour && Math.abs(target.degrees - tourDeg) <= 90.5) {
      motion = {
        kind: 'tour', fromDeg: tourDeg, toDeg: target.degrees,
        stopIdx, begin: performance.now(), duration, repeat
      }
    } else {
      motion = {
        kind: 'slerp', fromQ: currentQ, toQ: target.q, targetDeg: target.degrees,
        stopIdx, begin: performance.now(), duration, repeat
      }
    }
    notify()
  }

  function toggleAutoTour() {
    if (motion?.repeat) {
      stopMotion()
    } else {
      const cur = nearestStopIdx()
      turnToStop((cur + 1) % activeWork.stops.length, true)
    }
  }

  function useLayer(field, outgoing) {
    const attr = sculptureMesh.geometry.getAttribute('aLayer')
    attr.array.set(field.order)
    attr.needsUpdate = true
    sculptureUniforms.uEmber.value.setRGB(...(outgoing ? [1.5, 0.78, 0.28] : [0.69, 1.18, 1.02]))
    orient(field.M)
  }

  function startFormation(old, front = 1) {
    const incoming = layer(activeWork, quatToMat3(currentQ), BETA)
    // 仍在消散时，保留当前块体和进度，只替换即将成形的作品。
    if (formation?.phase === 'dissolve') {
      formation.incoming = incoming
      effects.retarget(incoming)
      notify()
      return
    }
    formation = { old, incoming, phase: old ? 'dissolve' : 'assemble' }
    effects.start(old, incoming, front)
    useLayer(old ?? incoming, !!old)
    sculptureUniforms.uFront.value = old ? front : 0
    if (!old) drawShadowToScreen(incoming.M, incoming, 0)
    notify()
  }

  // 用户拖球、换釉、跳到某一面或离开时，立刻回到新作品的精确完整几何。
  function finishFormation() {
    if (!formation) return
    if (formation.phase === 'dissolve') rebuildSculptureGeometry(activeWork)
    formation = null
    effects.stop()
    sculptureUniforms.uFront.value = 2
    applyQuat(currentQ, onTour ? tourDeg : null)
  }

  function stepFormation(dt) {
    const { front, outgoing, done } = effects.advance(dt)
    if (done) return finishFormation()
    if (!outgoing && formation.phase === 'dissolve') {
      rebuildSculptureGeometry(activeWork)
      useLayer(formation.incoming, false)
      formation.old = null
      formation.phase = 'assemble'
      notify()
    }
    const field = outgoing ? formation.old : formation.incoming
    if (!field) return
    sculptureUniforms.uFront.value = front
    drawShadowToScreen(field.M, field, front)
  }

  function replayFormation() {
    if (formation) return finishFormation()
    motion = null
    startFormation(layer(activeWork, quatToMat3(currentQ), BETA))
  }

  function activateWork(next) {
    const animate = isActiveRoom && !reducedMotion.matches
    if (!animate) finishFormation()
    const old = animate ? (formation?.old ?? formation?.incoming ?? layer(activeWork, quatToMat3(currentQ), BETA)) : null
    const front = formation ? sculptureUniforms.uFront.value : 1
    motion = null
    activeWork = next
    selectedGlaze = next.theme.id
    tourDeg = 0
    onTour = true
    currentQ = activeWork.stops[0].q
    if (old) return startFormation(old, front)
    rebuildSculptureGeometry(activeWork)
    applyQuat(currentQ, 0)
  }

  function selectWork(id) {
    cancelSolve()
    const next = getWork(id)
    if (next.id === activeWork.id) return
    activateWork(next)
  }

  function setGlaze(glazeId) {
    finishFormation()
    const preset = GLAZE_PRESETS.find(g => g.id === glazeId) || GLAZE_PRESETS[0]
    selectedGlaze = preset.id
    activeWork = { ...activeWork, theme: preset, craft: preset.name + activeWork.craft.slice(2) }
    applyGlazeUniforms(preset)
    drawShadowToScreen(quatToMat3(currentQ))
    notify()
  }

  function setStyle(style) {
    selectedStyle = style
    notify()
    if (pending?.text || activeWork.id === 'custom') return applyCustomText(pending?.text || activeWork.title)
  }

  function cancelSolve() {
    if (!pending) return
    solver.terminate()
    solver = null
    pending.resolve({ cancelled: true })
    pending = null
  }

  function solve(labels, grids, drawing = false, note = '') {
    cancelSolve()
    return new Promise(resolve => {
      const worker = solver ??= new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })
      pending = { resolve, text: drawing ? null : labels.join('') }
      worker.onerror = () => {
        if (worker !== solver) return
        pending = null
        worker.terminate()
        solver = null
        resolve({ ok: false, message: '求解进程启动失败，请重新生成。' })
      }
      worker.onmessage = ({ data: { work, message } }) => {
        if (worker !== solver) return
        pending = null
        if (!work) return resolve({ ok: false, message })
        if (drawing) {
          work.id = 'drawing'
          work.title = '手绘' + ['双面', '三面', '四面'][grids.length - 2]
        }
        const theme = GLAZE_PRESETS.find(g => g.id === selectedGlaze)
        work.theme = theme
        work.craft = theme.name + work.craft.slice(2)
        activateWork(work)
        resolve({ ok: true, message: note || '已生成「' + work.title + '」 · ' + work.blocks.length + ' 块体', title: work.title })
      }
      worker.postMessage({ labels, grids, glazeId: selectedGlaze })
    })
  }

  function applyDrawing(grids) {
    return solve(['图一', '图二', '图三', '图四'].slice(0, grids.length), grids, true)
  }

  async function applyCustomText(raw) {
    cancelSolve()
    let chars = splitGraphemes(raw)
    if (chars.length < 2) {
      return { ok: false, message: '请至少输入 2 个汉字、字母或 Emoji' }
    }
    let note = ''
    if (chars.length > 4) {
      chars = chars.slice(0, 4)
      note = '纯刚体模式最多支持 4 个字，已取前 4 字'
    }
    const grids = []
    for (const ch of chars) {
      const g = rasterTextGlyph(ch, { style: selectedStyle })
      if (!g) {
        return { ok: false, message: `无法识别字符“${ch}”，请更换常见汉字或 Emoji` }
      }
      grids.push(g)
    }
    return solve(chars, grids, false, note)
  }

  // 与触屏、展台一起做最近交点测试，避免从石台背后选中晶球。
  const spin = {
    label: '按住旋转作品',
    hover(active) {
      orbCoreMat.emissiveIntensity = active ? 1.15 : 0.65
      haloRingMat.opacity = active ? 0.72 : 0.35
    },
    start: stopMotion,
    drag(dx, dy, shift) {
      const sens = 0.0085
      const turn = shift
        ? quatFromAxisAngle(0, 0, 1, dx * sens)
        : mulQuat(quatFromAxisAngle(1, 0, 0, -dy * sens), quatFromAxisAngle(0, 1, 0, dx * sens))
      applyQuat(mulQuat(turn, currentQ), null)
    },
    end() {
      const i = nearestStopIdx()
      if (quatAngleDeg(currentQ, activeWork.stops[i].q) < 10) turnToStop(i, false)
    }
  }
  const pickables = [station.hit, desk, orbMesh, sculptureHitSphere, mainPlinth, frameBack]
  function pick(raycaster) {
    const hit = raycaster.intersectObjects(pickables, false)[0]?.object
    if (hit === station.hit) return station
    if (hit === orbMesh || hit === sculptureHitSphere) return spin
    return null
  }

  // 从门外便可看到一号厅。初次入场前先留空展台，避免整件作品先闪现再消失。
  rebuildSculptureGeometry(activeWork)
  if (reducedMotion.matches) applyQuat(currentQ, 0)
  else {
    sculptureUniforms.uFront.value = -1
    screenCtx.drawImage(paperBase, 0, 0)
    screenTexture.needsUpdate = true
    shadowDirty = false
  }

  function setRoomActive(active) {
    isActiveRoom = active
    if (active && firstVisit) {
      firstVisit = false
      if (!reducedMotion.matches) startFormation(null)
      else if (sculptureUniforms.uFront.value < 0) {
        sculptureUniforms.uFront.value = 2
        applyQuat(currentQ, 0)
      }
    }
    if (!active) finishFormation()
    if (!active && motion?.repeat) {
      // 离开一号厅时休眠自动巡游，避免无效重绘
      stopMotion()
    }
  }

  function update(dt, now) {
    if (formation) {
      stepFormation(dt)
      return true
    }
    // 魔法球轻微呼吸光晕
    if (isActiveRoom) {
      const pulse = 0.5 + 0.5 * Math.sin(now * 0.0022)
      haloRing.scale.setScalar(1 + pulse * 0.035)
    }

    if (motion) {
      if (now < motion.begin) return
      const t = Math.min(1, (now - motion.begin) / motion.duration)
      const eased = 0.5 - 0.5 * Math.cos(Math.PI * t)
      if (motion.kind === 'tour') {
        const deg = motion.fromDeg + (motion.toDeg - motion.fromDeg) * eased
        applyQuat(tourQuat(activeWork, deg), deg)
      } else {
        const q = slerpQuat(motion.fromQ, motion.toQ, eased)
        applyQuat(q, t === 1 ? motion.targetDeg : null)
      }
      if (t === 1) {
        if (!motion.repeat) {
          stopMotion()
          return
        }
        const count = activeWork.stops.length
        const nextIdx = (motion.stopIdx + 1) % count
        const fromStop = activeWork.stops[motion.stopIdx]
        const toStop = activeWork.stops[nextIdx]
        const ang = quatAngleDeg(fromStop.q, toStop.q)
        const duration = Math.max(1350, (ang / 90) * 3600)
        if (nextIdx === motion.stopIdx + 1) {
          motion = {
            kind: 'tour', fromDeg: fromStop.degrees, toDeg: toStop.degrees,
            stopIdx: nextIdx, begin: now + 1850, duration, repeat: true
          }
        } else {
          motion = {
            kind: 'slerp', fromQ: fromStop.q, toQ: toStop.q, targetDeg: toStop.degrees,
            stopIdx: nextIdx, begin: now + 1850, duration, repeat: true
          }
        }
      }
    } else if (shadowDirty) {
      drawShadowToScreen(quatToMat3(currentQ))
    }
  }

  // 辅助：返回魔法球在屏幕空间的投影坐标（便于调试与交互提示）
  function getOrbScreenPos() {
    const p = ORB_POS.clone().project(camera)
    const rect = domElement.getBoundingClientRect()
    return {
      x: rect.left + (p.x * 0.5 + 0.5) * rect.width,
      y: rect.top + (-p.y * 0.5 + 0.5) * rect.height
    }
  }

  return {
    station,
    pick,
    works,
    GLAZE_PRESETS,
    isPictographic,
    selectWork,
    setGlaze,
    setStyle,
    applyCustomText,
    applyDrawing,
    cancelSolve,
    setTourDegrees,
    turnToStop,
    toggleAutoTour,
    replayFormation,
    stopMotion,
    setRoomActive,
    update,
    getOrbScreenPos,
    getState() {
      const M = quatToMat3(currentQ)
      let matchedStopIdx = -1
      for (let i = 0; i < activeWork.stops.length; i++) {
        if (quatAngleDeg(currentQ, activeWork.stops[i].q) < 2.2) { matchedStopIdx = i; break }
      }
      return {
        work: activeWork,
        formation: formation?.phase || null,
        front: sculptureUniforms.uFront.value,
        glazeId: selectedGlaze,
        style: selectedStyle,
        tourDeg,
        onTour,
        playing: Boolean(motion?.repeat),
        matchedStopIdx,
        angles: sphericalAngles(M)
      }
    },
    onChange(fn) {
      listeners.add(fn)
      return () => listeners.delete(fn)
    }
  }
}
