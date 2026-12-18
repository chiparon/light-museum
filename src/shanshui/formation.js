import * as THREE from 'three'
import { size, randomSequence, worldMatrixFromLight } from './sculpture.mjs'

// 整块出现/消隐，不缩放、扭曲或改写求解器的块体。纸面与着色器共用这张时序表。
export function layer(work, M, beta) {
  const basis = worldMatrixFromLight(M, beta)
  const order = new Float32Array(work.blocks.length)
  let lo = Infinity, hi = -Infinity
  work.blocks.forEach((b, i) => {
    const x = b.x + b.w / 2 - size / 2
    const y = b.y + b.h / 2 - size / 2
    const z = b.z + b.d / 2 - size / 2
    const height = -(basis[3] * x + basis[4] * y + basis[5] * z)
    const level = height + 3 * Math.sin(0.09 * x + 0.05 * z) + (b.tone - 0.5) * 9
    order[i] = level
    lo = Math.min(lo, level)
    hi = Math.max(hi, level)
  })
  for (let i = 0; i < order.length; i++) order[i] = 0.05 + 0.87 * (order[i] - lo) / (hi - lo || 1)
  return { work, M, basis, order }
}

// 从旧块体的表面采样，经过展台上方的旋流，抵达新块体。坐标转换与雕塑顶点着色器相同。
function surface(field, i, rand, scale, out, offset) {
  const b = field.work.blocks[i], m = field.basis
  const side = Math.floor(rand() * 3), edge = rand() < 0.5 ? 0 : 1
  const x = b.x + b.w * (side === 0 ? edge : rand()) - size / 2
  const y = b.y + b.h * (side === 1 ? edge : rand()) - size / 2
  const z = b.z + b.d * (side === 2 ? edge : rand()) - size / 2
  out[offset] = (m[0] * x + m[1] * y + m[2] * z) * scale / size
  out[offset + 1] = -(m[3] * x + m[4] * y + m[5] * z) * scale / size
  out[offset + 2] = (m[6] * x + m[7] * y + m[8] * z) * scale / size
}

const dustVertex = `
  attribute vec3 aLanding;
  attribute vec4 aFlight;
  uniform float uTime;
  uniform float uPixels;
  varying float vLight;
  varying float vCool;
  varying float vRay;
  void main() {
    float p = clamp((uTime - aFlight.x) / (aFlight.y - aFlight.x), 0., 1.);
    float lift = sin(p * 3.14159265);
    float seed = aFlight.z;
    float a = 6.2831853 * (seed + p * (0.27 + 0.37 * aFlight.w));
    vec3 point = mix(position, aLanding, smoothstep(0., 1., p));
    vec3 orbit = vec3(cos(a), 0., sin(a));
    point += lift * (orbit * (0.2 + aFlight.w * 0.72) + vec3(0., 0.25 + 0.56 * seed, 0.));
    point.y += lift * 0.095 * sin(2. * a + 5. * p);
    vec4 mv = modelViewMatrix * vec4(point, 1.);
    gl_Position = projectionMatrix * mv;
    vRay = step(0.978, aFlight.w);
    float pulse = 0.75 + 0.25 * sin(seed * 314. + uTime * 11.);
    vLight = smoothstep(0., 0.08, p) * (1. - smoothstep(0.89, 1., p)) * pulse;
    vCool = smoothstep(0.37, 0.97, p + 0.26 * (seed - 0.5));
    float radius = (0.013 + 0.047 * seed * seed + 0.085 * vRay) * pulse;
    gl_PointSize = clamp(radius * uPixels / max(0.2, -mv.z), 1., 42.);
  }
`

const dustFragment = `
  varying float vLight;
  varying float vCool;
  varying float vRay;
  void main() {
    vec2 p = gl_PointCoord * 2. - 1.;
    float r2 = dot(p,p);
    float core = exp(-15. * r2);
    float haze = exp(-4.2 * r2) * 0.24;
    float star = vRay * exp(-34. * min(abs(p.x),abs(p.y))) * max(0., 1. - sqrt(r2));
    vec3 col = mix(vec3(1., 0.62, 0.22), vec3(0.42, 0.95, 0.87), vCool);
    col = mix(col, vec3(1., 0.99, 0.79), core * 0.65);
    gl_FragColor = vec4(col, vLight * (core + haze + star) * 0.84);
  }
`

export function createFormation(root, center, scale) {
  const count = 3200
  const from = new Float32Array(count * 3), to = new Float32Array(count * 3)
  const times = new Float32Array(count * 4)
  const geo = new THREE.BufferGeometry()
  for (const [name, values, width] of [['position', from, 3], ['aLanding', to, 3], ['aFlight', times, 4]]) {
    geo.setAttribute(name, new THREE.BufferAttribute(values, width).setUsage(THREE.DynamicDrawUsage))
  }
  const dust = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPixels: { value: 1 } },
    vertexShader: dustVertex, fragmentShader: dustFragment,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false
  }))
  dust.position.copy(center)
  dust.frustumCulled = false
  dust.renderOrder = 3
  dust.onBeforeRender = (renderer, scene, camera) => {
    dust.material.uniforms.uPixels.value = renderer.domElement.height * camera.projectionMatrix.elements[5] * 0.5
  }
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.988, 1, 128),
    new THREE.MeshBasicMaterial({ color: 0xffd89b, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false }))
  ring.rotation.x = -Math.PI / 2
  ring.position.set(center.x, 1.08, center.z)
  root.add(dust, ring)
  dust.visible = ring.visible = false
  let elapsed = 0, split = 0, duration = 0, extent = 1
  function retarget(next) {
    const rand = randomSequence(5317 + next.order.length)
    for (let i = 0; i < count; i++) {
      const j = Math.floor(rand() * next.order.length)
      surface(next, j, rand, scale, to, 3 * i)
      times[4 * i + 1] = split + (duration - split) * next.order[j]
    }
    geo.attributes.aLanding.needsUpdate = geo.attributes.aFlight.needsUpdate = true
  }
  function start(old, next, front) {
    const rand = randomSequence(3923)
    elapsed = 0
    extent = front
    // 连续点选时只从当前已显现的部分取样，避免先闪出完整的中间作品。
    const visible = []
    if (old) old.order.forEach((level, i) => { if (level <= front) visible.push(i) })
    split = visible.length ? Math.max(0.28, 0.94 * extent) : 0.28
    duration = split + 1.48
    for (let i = 0; i < count; i++) {
      const k = i * 3, t = i * 4
      if (visible.length) {
        const j = visible[Math.floor(rand() * visible.length)]
        surface(old, j, rand, scale, from, k)
        times[t] = split * (1 - old.order[j] / extent)
      } else {
        const a = rand() * Math.PI * 2, radius = 0.55 + rand() * 0.38
        from[k] = Math.cos(a) * radius
        from[k + 1] = 1.08 - center.y
        from[k + 2] = Math.sin(a) * radius
        times[t] = rand() * split
      }
      times[t + 2] = rand()
      times[t + 3] = rand()
    }
    geo.attributes.position.needsUpdate = true
    retarget(next)
    dust.visible = ring.visible = true
    dust.material.uniforms.uTime.value = 0
    ring.material.opacity = 0
  }
  function advance(dt) {
    elapsed = Math.min(duration, elapsed + Math.min(dt, 0.065))
    const outgoing = elapsed < split
    const front = outgoing ? extent * (1 - elapsed / split) : (elapsed - split) / (duration - split)
    const pulse = Math.sin(Math.PI * elapsed / duration)
    dust.material.uniforms.uTime.value = elapsed
    ring.scale.setScalar(0.91 + 0.128 * pulse)
    ring.material.opacity = pulse * 0.78
    return { outgoing, front: Math.fround(front), done: elapsed >= duration }
  }
  return { start, retarget, advance, stop() { dust.visible = ring.visible = false } }
}
