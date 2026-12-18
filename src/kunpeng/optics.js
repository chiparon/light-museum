// 移植自 kun-peng/Kun-Peng/index.html 的双精度 2D FFT 频域演化、岭回归反演与斯涅尔折射光线累积引擎
// 额外提供 computeInitialFields() 精确计算 t = 0 的初始波高 A 与初始垂直速度 ωB，供 3D 初始扰动可视化使用。

export const W = 512
export const H = 256
export const N = W * H
export const DX = 4 / W
export const DEPTH = 1.2
export const ETA = 1 / 1.333

export function decodeMask(b64) {
  const bytes = atob(b64)
  const data = new Float64Array(N)
  let i = 0
  for (let j = 0; j < bytes.length; j += 2) {
    const n = bytes.charCodeAt(j)
    data.fill(bytes.charCodeAt(j + 1) / 255, i, i + n)
    i += n
  }
  if (i !== N) throw new Error('目标图不完整')
  return data
}

export function createOptics() {
  const dx = DX, D = DEPTH, eta = ETA
  const field = () => new Float64Array(N)
  const wave = field(), inverse = field(), height = field(), power = field()
  const initHeight = field(), initVelocity = field()
  let state = [field(), field(), field(), field()]

  for (let i = 1; i < N; i++) {
    const x = i % W, y = Math.floor(i / W)
    const kx = 2 * Math.PI * Math.min(x, W - x) / (W * dx)
    const ky = 2 * Math.PI * Math.min(y, H - y) / (H * dx)
    const k2 = kx * kx + ky * ky, k = Math.sqrt(k2)
    wave[i] = Math.sqrt((9.81 + 0.000072 * k2) * k * Math.tanh(k * D))
    inverse[i] = Math.exp(-0.5 * k2 * (0.82 * dx) ** 2) / ((k2 + 4) * (1 - eta) * D * N)
  }

  function fftPass(n) {
    const order = new Int32Array(n), cos = new Float64Array(n), sin = new Float64Array(n)
    for (let j = 0; j < n; j++) {
      order[j] = (order[j >> 1] >> 1) | ((j & 1) ? n >> 1 : 0)
      cos[j] = Math.cos(2 * Math.PI * j / n)
      sin[j] = Math.sin(2 * Math.PI * j / n)
    }
    return (r, z, dir) => {
      for (let off = 0; off < r.length; off += n) {
        for (let j = 1; j < n; j++) if (j < order[j]) {
          const a = off + j, b = off + order[j]
          let tmp = r[a]; r[a] = r[b]; r[b] = tmp
          tmp = z[a]; z[a] = z[b]; z[b] = tmp
        }
        for (let len = 2; len <= n; len *= 2) {
          const half = len / 2
          for (let j = 0; j < n; j += len) for (let i = 0; i < half; i++) {
            const u = off + j + i, v = u + half, k = i * (n / len)
            const x = r[v] * cos[k] - z[v] * dir * sin[k]
            const y = r[v] * dir * sin[k] + z[v] * cos[k]
            r[v] = r[u] - x; z[v] = z[u] - y
            r[u] += x; z[u] += y
          }
        }
      }
    }
  }

  const rows = fftPass(W), cols = fftPass(H), halfCols = fftPass(H / 2)
  const tmpR = field(), tmpI = field()
  function transpose(r, s, width, rowsCount) {
    for (let j = 0; j < rowsCount; j += 16) for (let i = 0; i < width; i += 16)
      for (let x = i; x < i + 16; x++) for (let y = j; y < j + 16; y++) s[x * rowsCount + y] = r[y * width + x]
  }
  function fft(r, z, dir) {
    rows(r, z, dir)
    transpose(r, tmpR, W, H); transpose(z, tmpI, W, H)
    cols(tmpR, tmpI, dir)
    transpose(tmpR, r, H, W); transpose(tmpI, z, H, W)
  }

  const packedR = tmpR.subarray(0, N / 2), packedI = tmpI.subarray(0, N / 2)
  const colR = tmpR.subarray(N / 2), colI = tmpI.subarray(N / 2)
  const ct = new Float64Array(N / 2 + W), st = new Float64Array(N / 2 + W)

  function inverseRealPacked(specR, specI, out) {
    for (let y = 0; y < H / 2; y++) {
      const c = Math.cos(2 * Math.PI * y / H), s = Math.sin(2 * Math.PI * y / H)
      for (let x = 0; x < W; x++) {
        const i = y * W + x, j = i + N / 2
        const r0 = specR[i], r1 = specR[j]
        const i0 = specI[i], i1 = specI[j]
        packedR[i] = r0 + r1 - s * (r0 - r1) - c * (i0 - i1)
        packedI[i] = i0 + i1 + c * (r0 - r1) - s * (i0 - i1)
      }
    }
    rows(packedR, packedI, 1)
    transpose(packedR, colR, W, H / 2); transpose(packedI, colI, W, H / 2)
    halfCols(colR, colI, 1)
    for (let j = 0; j < H / 2; j += 16) for (let x = 0; x < W; x++) for (let y = j; y < j + 16; y++) {
      out[2 * y * W + x] = colR[x * H / 2 + y]
      out[(2 * y + 1) * W + x] = colI[x * H / 2 + y]
    }
  }

  function evolve(t) {
    const [aR, aI, bR, bI] = state
    for (let y = 0; y <= H / 2; y++) for (let x = 0; x <= W / 2; x++) {
      const i = y * W + x, phase = wave[i] * t
      ct[i] = Math.cos(phase); st[i] = Math.sin(phase)
    }
    for (let y = 0; y < H / 2; y++) {
      const c = Math.cos(2 * Math.PI * y / H), s = Math.sin(2 * Math.PI * y / H)
      for (let x = 0; x < W; x++) {
        const i = y * W + x, j = i + N / 2, xk = x <= W / 2 ? x : W - x
        const u = y * W + xk, v = (H / 2 - y) * W + xk
        const r0 = ct[u] * aR[i] + st[u] * bR[i], r1 = ct[v] * aR[j] + st[v] * bR[j]
        const i0 = ct[u] * aI[i] + st[u] * bI[i], i1 = ct[v] * aI[j] + st[v] * bI[j]
        packedR[i] = r0 + r1 - s * (r0 - r1) - c * (i0 - i1)
        packedI[i] = i0 + i1 + c * (r0 - r1) - s * (i0 - i1)
      }
    }
    rows(packedR, packedI, 1)
    transpose(packedR, colR, W, H / 2); transpose(packedI, colI, W, H / 2)
    halfCols(colR, colI, 1)
    for (let j = 0; j < H / 2; j += 16) for (let x = 0; x < W; x++) for (let y = j; y < j + 16; y++) {
      height[2 * y * W + x] = colR[x * H / 2 + y]
      height[(2 * y + 1) * W + x] = colI[x * H / 2 + y]
    }
  }

  // 精确计算 t = 0 的初始波高 A(x,y) 与初始垂直速度 ∂h/∂t(x,y,0) = IFFT(ωB)
  const velSpecR = field(), velSpecI = field()
  function computeInitialFields() {
    const [aR, aI, bR, bI] = state
    inverseRealPacked(aR, aI, initHeight)
    for (let i = 0; i < N; i++) {
      velSpecR[i] = wave[i] * bR[i]
      velSpecI[i] = wave[i] * bI[i]
    }
    inverseRealPacked(velSpecR, velSpecI, initVelocity)
    let peakH = 0, peakV = 0
    for (let i = 0; i < N; i++) {
      const ah = Math.abs(initHeight[i])
      const av = Math.abs(initVelocity[i])
      if (ah > peakH) peakH = ah
      if (av > peakV) peakV = av
    }
    return { peakHmm: peakH * 1000, peakVmms: peakV * 1000 }
  }

  function target(mask) {
    let sum = 0
    for (let i = 0; i < N; i++) sum += mask[i]
    const mean = sum / N
    return mask.map(v => 0.102 * (v - mean))
  }

  function fit([first, second], atRest, gap, step, lambda) {
    const f = first.slice(), g = second.slice(), fi = field(), gi = field()
    fft(f, fi, -1); fft(g, gi, -1)
    const [aR, aI, bR, bI] = state
    const p = 1 + lambda
    for (let i = 1; i < N; i++) {
      const w = wave[i], c = Math.cos(w), s = Math.sin(w)
      const u = Math.cos((1 + gap) * w), v = Math.sin((1 + gap) * w)
      const scale = step * inverse[i]
      if (atRest) {
        const m = scale / (c * c + u * u + lambda)
        aR[i] += m * (c * f[i] + u * g[i]); aI[i] += m * (c * fi[i] + u * gi[i])
      } else {
        const dot = Math.cos(w * gap), m = scale / (p * p - dot * dot)
        const aa = m * (p * c - dot * u), ab = m * (p * u - dot * c)
        const ba = m * (p * s - dot * v), bb = m * (p * v - dot * s)
        aR[i] += aa * f[i] + ab * g[i]; aI[i] += aa * fi[i] + ab * gi[i]
        bR[i] += ba * f[i] + bb * g[i]; bI[i] += ba * fi[i] + bb * gi[i]
      }
    }
  }

  function design(goals, mode, gap) {
    for (const f of state) f.fill(0)
    const lambda = mode === 'lasting' ? 0.12 : mode === 'balanced' ? 0.04 : 0.004
    fit(goals, mode === 'height_only', gap, 1, lambda)
    if (['refined', 'balanced', 'lasting'].includes(mode)) {
      for (let n = 0; n < 2; n++) {
        const residual = goals.map((goal, j) => {
          simulate(1 + j * gap)
          return goal.map((x, i) => x - (power[i] - 1))
        })
        fit(residual, false, gap, 0.75, lambda)
      }
    }
    return state
  }

  function simulate(t) {
    evolve(t)
    power.fill(0)
    let maxSlope2 = 0, peak = 0
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const id = j * W + i
      const gx = (height[j * W + ((i + 1) & (W - 1))] - height[j * W + ((i - 1) & (W - 1))]) / (2 * dx)
      const gy = (height[(id + W) & (N - 1)] - height[(id - W) & (N - 1)]) / (2 * dx)
      const g2 = gx * gx + gy * gy
      peak = Math.max(peak, Math.abs(height[id]))
      maxSlope2 = Math.max(maxSlope2, g2)
      const ci = 1 / Math.sqrt(1 + g2)
      const b = (Math.sqrt(1 - eta * eta * (1 - ci * ci)) - eta * ci) * ci
      const factor = (D + height[id]) * b / (eta + b) / dx
      const x = i + gx * factor, y = j + gy * factor
      const u = Math.floor(x), v = Math.floor(y), a = x - u, d = y - v
      const x0 = u & (W - 1), x1 = (u + 1) & (W - 1)
      const y0 = (v & (H - 1)) * W, y1 = ((v + 1) & (H - 1)) * W
      power[y0 + x0] += (1 - a) * (1 - d)
      power[y0 + x1] += a * (1 - d)
      power[y1 + x0] += (1 - a) * d
      power[y1 + x1] += a * d
    }
    return { slope: Math.sqrt(maxSlope2), mm: 1000 * peak }
  }

  const integral = field()
  function expose(t, shutter) {
    if (!shutter) return simulate(t)
    const half = 0.5 / shutter, lo = Math.max(0, t - half), hi = t + half
    integral.fill(0)
    for (const [x, w] of [[0.906179845938664, 0.118463442528095], [0.538469310105683, 0.239314335249683]]) {
      for (const sign of [-1, 1]) {
        simulate((lo + hi + sign * x * (hi - lo)) * 0.5)
        for (let i = 0; i < N; i++) integral[i] += w * power[i]
      }
    }
    const lastFrame = simulate((lo + hi) * 0.5)
    for (let i = 0; i < N; i++) integral[i] += (64 / 225) * power[i]
    const frame = t < half ? simulate(t) : lastFrame
    power.set(integral)
    return frame
  }

  function compare(expected) {
    let xx = 0, yy = 0, xy = 0, sse = 0, flux = 0
    for (let i = 0; i < N; i++) {
      const x = power[i] - 1, y = expected[i]
      xx += x * x; yy += y * y; xy += x * y; sse += (x - y) ** 2; flux += power[i]
    }
    if (!(Math.abs(flux / N - 1) < 1e-10)) throw new Error('光通量超出容差')
    return { r: xx * yy > 0 ? xy / Math.sqrt(xx * yy) : null, error: Math.sqrt(sse / N), flux: flux / N }
  }

  return {
    height, power, initHeight, initVelocity,
    design, simulate, expose, compare, target,
    computeInitialFields,
    setState: s => { state = s }
  }
}

export function createScanner(send) {
  const model = createOptics()
  let version = 0, paused = false, timer = 0, goals, queue, cache, shutter = 0

  function scan() {
    if (paused || !queue?.length) return
    const t = queue.shift(), row = sample(t)
    send({ version, row, left: queue.length })
    if (queue.length) timer = setTimeout(scan, 2)
  }

  function sample(t) {
    if (cache.has(t)) return cache.get(t)
    const phys = model.expose(t / 1000, shutter)
    const row = { t, ...phys, stats: goals.map(model.compare) }
    cache.set(t, row)
    return row
  }

  return msg => {
    if (msg.pause !== undefined) {
      paused = msg.pause
      clearTimeout(timer)
      if (!paused && queue?.length) timer = setTimeout(scan, 8)
      return
    }
    clearTimeout(timer)
    paused = false
    version = msg.version
    shutter = msg.shutter || 0
    const at = [1000, 1000 + msg.gap]
    goals = msg.masks.map(model.target)
    cache = new Map()
    const state = model.design(goals, msg.mode, msg.gap / 1000)
    const all = new Set(at)
    for (let t = 0; t <= 3000; t += 50) all.add(t)
    for (let i = 5; i <= 100; i += 5) for (const k of at) { all.add(k - i); all.add(k + i) }
    queue = Array.from(all).slice(2)
    send({ version, state, points: at.map(sample), left: queue.length, total: all.size })
    timer = setTimeout(scan, 16)
  }
}
