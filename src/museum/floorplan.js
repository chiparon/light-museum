import * as THREE from 'three'

// XZ 平面上的相机净空。手动行走、环绕和导览共用这一组边界。
export const bounds = { minX: -17.3, maxX: 17.3, minZ: -6.3, maxZ: 8.3, minY: 0.92, maxY: 4.43 }
const rect = (minX, maxX, minZ, maxZ) => ({ minX, maxX, minZ, maxZ })
export const colliders = [
  rect(-5.1, -3.85, -7, -2.04), rect(-5.1, -3.85, 3.42, 9),
  rect(3.85, 5.1, -7, -2.04), rect(3.85, 5.1, 3.42, 9),
  rect(-1.85, 1.85, -4.8, -3.5), // 序厅长凳
  rect(-13.12, -10.48, -1.92, 0.72), // 雕塑
  rect(-12.45, -9.82, 1.52, 2.85), // 晶球台
  rect(-9.05, -7.05, -4.15, -0.95), // 斜置纸幕和支脚
  rect(-16.12, -15.36, 1.07, 1.8), // 轨道灯
  rect(8.6, 13.4, -1.95, 0.98), // 水箱
  rect(9.86, 12.14, 0.96, 1.16) // 低于视线的触屏，俯视机位在它上方
]

const inside = (x, z, b) => x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ
const within = (x, z) => x >= bounds.minX && x <= bounds.maxX && z >= bounds.minZ && z <= bounds.maxZ
const clear = (x, z) => within(x, z) && !colliders.some(b => inside(x, z, b))

// 逐轴滑动，只撤销被挡住的位移。低帧率下也不会越过薄墙或弹到障碍物另一侧。
export function walk(pos, dx, dz) {
  const steps = Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / 0.08)
  for (let i = 0; i < steps; i++) {
    const x = THREE.MathUtils.clamp(pos.x + dx / steps, bounds.minX, bounds.maxX)
    const z = THREE.MathUtils.clamp(pos.z + dz / steps, bounds.minZ, bounds.maxZ)
    if (clear(x, pos.z)) pos.x = x
    if (clear(pos.x, z)) pos.z = z
  }
}

// 检验整段而非只看终点。与边界相切时允许沿边通过。
export function canTravel(a, b) {
  if (!within(b.x, b.z)) return false
  for (const box of colliders) {
    let lo = 0, hi = 1
    for (const axis of ['X', 'Z']) {
      const p = axis === 'X' ? a.x : a.z
      const d = (axis === 'X' ? b.x : b.z) - p
      const min = box['min' + axis], max = box['max' + axis]
      if (Math.abs(d) < 1e-10) {
        if (p <= min || p >= max) { hi = 0; break }
      } else {
        const t0 = (min - p) / d, t1 = (max - p) / d
        lo = Math.max(lo, Math.min(t0, t1))
        hi = Math.min(hi, Math.max(t0, t1))
      }
    }
    if (hi - lo > 1e-9) return false
  }
  return true
}

// 从任意漫游位置（包括展品背面）回到导览点。以障碍物四角组成可见图，
// 仅在直线被挡时求最短路，给转弯留出圆角余量。
const corners = []
for (const b of colliders) {
  for (const x of [b.minX - 0.18, b.maxX + 0.18]) {
    for (const z of [b.minZ - 0.18, b.maxZ + 0.18]) {
      if (clear(x, z)) corners.push(new THREE.Vector3(x, 0, z))
    }
  }
}
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
function detour(a, b) {
  if (canTravel(a, b)) return [b]
  const nodes = [a, b, ...corners]
  const costs = nodes.map(() => Infinity), via = [], done = new Set()
  costs[0] = 0
  while (true) {
    let i = -1
    for (let j = 0; j < nodes.length; j++) {
      if (!done.has(j) && costs[j] < (i < 0 ? Infinity : costs[i])) i = j
    }
    if (i < 0) throw new Error('导览点不在可通行区域')
    if (i === 1) break
    done.add(i)
    for (let j = 1; j < nodes.length; j++) {
      if (done.has(j)) continue
      const cost = costs[i] + distance(nodes[i], nodes[j])
      if (cost < costs[j] && canTravel(nodes[i], nodes[j])) {
        costs[j] = cost
        via[j] = i
      }
    }
  }
  const path = []
  for (let i = 1; i !== 0; i = via[i]) path.unshift(nodes[i])
  return path
}

export function planRoute(from, to) {
  // 穿厅时沿展品前方的观展通道通过门洞，避开门框和格栅。
  const turns = [from]
  const sign = Math.sign(to.x - from.x)
  for (const door of [-4.6 * sign, 4.6 * sign]) {
    if ((from.x - door) * (to.x - door) >= 0) continue
    for (const x of [door - sign * 1.55, door + sign * 1.55]) {
      if ((from.x - x) * (to.x - x) < 0) turns.push(new THREE.Vector3(x, 0, 2.2))
    }
  }
  turns.push(to)
  const points = [from]
  for (let i = 1; i < turns.length; i++) points.push(...detour(turns[i - 1], turns[i]))

  // 平面路线按弧长取样，高度独立插值。圆角必须整个落在可行走区域内。
  const flat = points.map(p => new THREE.Vector3(p.x, 0, p.z))
  const path = new THREE.CurvePath()
  let last = flat[0]
  for (let i = 1; i < flat.length - 1; i++) {
    const p = flat[i], prev = flat[i - 1], next = flat[i + 1]
    const d1 = distance(p, prev), d2 = distance(p, next)
    if (Math.min(d1, d2) < 1e-6) continue
    let radius = Math.min(1.6, 0.45 * d1, 0.45 * d2)
    let begin, end
    do {
      begin = p.clone().lerp(prev, radius / d1)
      end = p.clone().lerp(next, radius / d2)
      radius *= 0.5
    } while (!canTravel(begin, end) && radius > 0.001)
    path.add(new THREE.LineCurve3(last, begin))
    path.add(new THREE.QuadraticBezierCurve3(begin, p, end))
    last = end
  }
  path.add(new THREE.LineCurve3(last, flat.at(-1)))
  const length = path.getLength()
  return {
    length,
    sample(t, out) {
      if (length < 1e-6 || t >= 1) out.copy(to)
      else path.getPoint(t, out)
      out.y = THREE.MathUtils.lerp(from.y, to.y, t)
      return out
    }
  }
}
