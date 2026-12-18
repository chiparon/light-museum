// 100% 纯刚体光影雕塑引擎：
// - 五组原创宋体风格内置作品（四组双面 + 一组三面正交）
// - 支持任意 2–4 个自定义汉字/字母实时求解纯刚体三维体素视觉外壳（零块体移动/变形）
// - 基于单位四元数 SO(3) 支持绕雕塑球心任意 360° 自由旋转与精确六边形平行光投影
export const size = 120

const GLYPHS = {
  山: [
    [[43,0],[56,2],[60,4],[56,8],[56,87],[44,87],[44,12]],
    [[6,26],[19,29],[22,31],[18,34],[18,85],[84,85],[84,91],[18,91],[17,97],[7,100],[6,99],[7,81],[7,37]],
    [[81,23],[95,26],[98,28],[94,31],[94,97],[83,100],[81,99],[82,74],[82,34]]
  ],
  水: [
    [[42,0],[55,2],[60,5],[55,8],[55,87],[54,92],[51,96],[45,99],[39,100],
     [37,96],[34,93],[23,89],[23,87],[40,88],[43,87],[43,12]],
    [[4,33],[28,33],[34,27],[44,37],[38,40],[33,53],[27,63],[19,72],
     [9,80],[0,85],[0,82],[10,72],[18,61],[24,49],[28,37],[6,37]],
    [[54,16],[59,32],[65,44],[74,32],[81,17],[95,26],[90,28],[78,38],[66,47],
     [72,54],[81,62],[90,68],[100,73],[100,75],[93,77],[88,83],[82,79],
     [73,70],[66,59],[60,46],[53,22]]
  ],
  风: [
    [[14,4],[26,7],[28,10],[25,13],[25,44],[24,62],[20,76],[14,88],[6,97],[2,100],[1,98],[8,88],[13,75],[16,58],[17,38],[17,13]],
    [[16,7],[74,7],[80,0],[90,8],[85,12],[83,38],[83,61],[86,78],[90,87],[93,86],[96,72],[98,72],[98,89],[100,97],[96,100],[88,98],[81,90],[76,77],[74,58],[74,13],[18,13]],
    [[61,21],[73,27],[69,31],[62,48],[53,63],[42,76],[29,85],[27,83],[39,71],[49,57],[56,41],[60,26]],
    [[35,32],[46,42],[57,55],[66,68],[70,77],[68,84],[63,83],[56,72],[46,56],[33,36]]
  ],
  月: [
    [[22,2],[34,6],[36,9],[33,12],[33,48],[31,66],[26,80],[19,91],[11,99],[9,100],[8,98],[16,87],[21,74],[24,57],[24,36],[24,12]],
    [[25,7],[73,7],[79,0],[89,8],[84,12],[84,88],[83,94],[79,98],[72,100],[69,95],[65,91],[55,88],[55,85],[71,86],[74,85],[74,12],[27,12]],
    [[29,34],[78,34],[78,40],[29,40]],
    [[27,59],[78,59],[78,65],[27,65]]
  ],
  林: [
    [[3,31],[36,31],[42,24],[49,31],[46,36],[4,36]],
    [[21,0],[34,3],[37,6],[33,10],[33,97],[24,100],[22,99],[23,12]],
    [[25,35],[28,44],[21,60],[12,73],[2,83],[0,81],[10,67],[18,52],[23,36]],
    [[31,42],[40,48],[46,56],[47,63],[43,66],[38,61],[30,46]],
    [[48,29],[86,29],[92,22],[99,29],[96,34],[49,34]],
    [[65,0],[78,3],[81,6],[77,10],[77,97],[68,100],[66,99],[67,12]],
    [[68,33],[71,42],[64,59],[55,74],[44,85],[42,83],[53,68],[61,51],[66,34]],
    [[74,35],[81,52],[89,66],[100,77],[100,80],[93,81],[88,86],[82,78],[75,64],[71,45]]
  ],
  雨: [
    [[9,7],[82,7],[89,0],[97,8],[93,13],[11,13]],
    [[44,9],[56,9],[56,97],[47,100],[45,98],[45,12]],
    [[5,26],[17,29],[19,32],[16,35],[16,96],[7,99],[5,97],[6,35]],
    [[10,29],[84,29],[90,22],[99,30],[94,34],[94,88],[93,94],[89,98],[82,100],[79,95],[75,91],[66,88],[66,85],[81,86],[84,85],[84,34],[12,34]],
    [[23,44],[33,47],[39,53],[39,59],[34,60],[29,54],[22,47]],
    [[22,68],[33,71],[40,78],[39,84],[34,85],[29,78],[21,71]],
    [[60,44],[70,48],[76,54],[76,60],[71,61],[66,55],[59,47]],
    [[60,67],[70,71],[76,77],[76,83],[71,84],[66,77],[59,70]]
  ],
  春: [
    [[14,13],[79,13],[85,7],[92,14],[89,18],[16,18]],
    [[19,27],[75,27],[81,21],[88,28],[85,32],[21,32]],
    [[4,41],[87,41],[93,35],[100,42],[96,46],[5,46]],
    [[44,0],[57,3],[60,6],[56,10],[52,26],[45,44],[35,60],[21,73],[3,83],[1,80],[17,68],[30,54],[39,37],[44,20],[46,8]],
    [[54,30],[64,44],[76,56],[89,65],[100,70],[100,73],[92,74],[87,80],[78,72],[66,59],[56,45],[49,33]],
    [[27,54],[37,57],[37,98],[29,100],[27,98]],
    [[30,57],[66,57],[71,52],[78,58],[75,61],[75,97],[67,100],[65,98],[65,62],[32,62]],
    [[33,74],[69,74],[69,79],[33,79]],
    [[33,91],[70,91],[70,96],[33,96]]
  ],
  秋: [
    [[35,0],[46,7],[41,10],[27,16],[10,20],[9,18],[25,11],[34,4]],
    [[3,36],[37,36],[43,30],[49,37],[46,41],[5,41]],
    [[23,11],[34,13],[34,97],[25,100],[23,98]],
    [[26,40],[29,48],[22,64],[13,77],[2,88],[0,85],[10,72],[18,56],[24,41]],
    [[32,47],[40,53],[45,61],[45,67],[41,69],[36,63],[31,50]],
    [[50,27],[56,37],[57,49],[54,56],[49,54],[49,43],[47,29]],
    [[84,22],[96,29],[91,32],[82,45],[74,54],[72,52],[79,39],[84,26]],
    [[64,0],[77,3],[80,6],[76,10],[75,40],[72,60],[66,76],[56,89],[42,99],[40,97],[52,85],[60,71],[64,53],[65,33],[65,10]],
    [[71,44],[78,61],[87,75],[100,88],[100,91],[92,92],[87,98],[80,89],[73,74],[67,55]]
  ],
  日_tri: [
    [[14,4],[27,8],[28,11],[27,14],[27,94],[18,97],[14,95]],
    [[16,8],[73,8],[79,2],[85,9],[85,94],[75,97],[73,95],[73,14],[18,14]],
    [[22,46],[77,46],[77,53],[22,53]],
    [[22,82],[77,82],[77,90],[22,90]]
  ],
  月_tri: [
    [[24,3],[35,7],[37,10],[35,13],[35,47],[33,66],[29,80],[25,90],[21,96],[20,97],[20,90],[22,80],[25,68],[27,54],[27,34],[27,13]],
    [[26,8],[73,8],[79,2],[85,9],[85,86],[84,92],[80,96],[73,97],[70,93],[66,89],[56,86],[56,83],[72,84],[75,83],[75,13],[28,13]],
    [[29,34],[79,34],[79,40],[29,40]],
    [[27,59],[79,59],[79,65],[27,65]]
  ],
  明_tri: [
    [[20,17],[30,20],[30,82],[22,84],[20,82]],
    [[22,20],[40,20],[45,15],[50,21],[48,25],[48,81],[40,84],[38,82],[38,25],[24,25]],
    [[26,48],[43,48],[43,54],[26,54]],
    [[26,74],[43,74],[43,80],[26,80]],
    [[56,14],[65,17],[65,48],[63,63],[58,76],[51,84],[47,85],[46,83],[53,74],[57,62],[58,46],[58,20]],
    [[58,18],[76,18],[81,14],[85,18],[85,78],[84,83],[80,85],[74,85],[71,82],[66,78],[66,75],[75,76],[77,75],[77,22],[60,22]],
    [[60,40],[80,40],[80,46],[60,46]],
    [[60,60],[80,60],[80,66],[60,66]]
  ]
}

export const GLAZE_PRESETS = [
  {
    id: 'celadon',
    name: '青灰',
    accent: '#8ca599',
    accentSoft: 'rgba(140, 165, 153, 0.17)',
    shadow: '#1e211f',
    glazeA: [0.34, 0.45, 0.42],
    glazeB: [0.64, 0.74, 0.70],
    edgeTint: [0.76, 0.75, 0.69],
    wallTint: [0.945, 0.925, 0.886],
    hsl: [158, 14]
  },
  {
    id: 'bamboo',
    name: '苍苔',
    accent: '#8ca17d',
    accentSoft: 'rgba(140, 161, 125, 0.17)',
    shadow: '#1f211c',
    glazeA: [0.34, 0.43, 0.31],
    glazeB: [0.62, 0.70, 0.56],
    edgeTint: [0.74, 0.72, 0.60],
    wallTint: [0.944, 0.926, 0.883],
    hsl: [104, 17]
  },
  {
    id: 'sky',
    name: '雾岚',
    accent: '#829bb0',
    accentSoft: 'rgba(130, 155, 176, 0.17)',
    shadow: '#1c1f23',
    glazeA: [0.33, 0.41, 0.49],
    glazeB: [0.62, 0.70, 0.78],
    edgeTint: [0.75, 0.78, 0.81],
    wallTint: [0.942, 0.925, 0.892],
    hsl: [208, 18]
  },
  {
    id: 'blossom',
    name: '素陶',
    accent: '#b89681',
    accentSoft: 'rgba(184, 150, 129, 0.18)',
    shadow: '#221e1b',
    glazeA: [0.55, 0.44, 0.37],
    glazeB: [0.81, 0.72, 0.64],
    edgeTint: [0.88, 0.80, 0.71],
    wallTint: [0.950, 0.927, 0.885],
    hsl: [24, 21]
  },
  {
    id: 'aqua',
    name: '月白',
    accent: '#c2ccc7',
    accentSoft: 'rgba(194, 204, 199, 0.16)',
    shadow: '#1e2021',
    glazeA: [0.60, 0.65, 0.64],
    glazeB: [0.87, 0.89, 0.87],
    edgeTint: [0.94, 0.93, 0.89],
    wallTint: [0.944, 0.926, 0.888],
    hsl: [168, 7]
  }
]

// --- SO(3) 矩阵与单位四元数运算（行主序 3×3，四元数为 [w, x, y, z]）---
export function mul3(A, B) {
  return [
    A[0]*B[0]+A[1]*B[3]+A[2]*B[6], A[0]*B[1]+A[1]*B[4]+A[2]*B[7], A[0]*B[2]+A[1]*B[5]+A[2]*B[8],
    A[3]*B[0]+A[4]*B[3]+A[5]*B[6], A[3]*B[1]+A[4]*B[4]+A[5]*B[7], A[3]*B[2]+A[4]*B[5]+A[5]*B[8],
    A[6]*B[0]+A[7]*B[3]+A[8]*B[6], A[6]*B[1]+A[7]*B[4]+A[8]*B[7], A[6]*B[2]+A[7]*B[5]+A[8]*B[8]
  ]
}
export function rotX(deg) {
  const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a)
  return [1, 0, 0,  0, c, -s,  0, s, c]
}
export function rotY(deg) {
  const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a)
  return [c, 0, s,  0, 1, 0,  -s, 0, c]
}
export function rotZ(deg) {
  const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a)
  return [c, -s, 0,  s, c, 0,  0, 0, 1]
}

export function normQuat([w, x, y, z]) {
  const l = Math.hypot(w, x, y, z) || 1
  return [w / l, x / l, y / l, z / l]
}
export function mulQuat(a, b) {
  return normQuat([
    a[0]*b[0] - a[1]*b[1] - a[2]*b[2] - a[3]*b[3],
    a[0]*b[1] + a[1]*b[0] + a[2]*b[3] - a[3]*b[2],
    a[0]*b[2] - a[1]*b[3] + a[2]*b[0] + a[3]*b[1],
    a[0]*b[3] + a[1]*b[2] - a[2]*b[1] + a[3]*b[0]
  ])
}
export function quatFromAxisAngle(ax, ay, az, rad) {
  const l = Math.hypot(ax, ay, az) || 1
  const h = rad * 0.5, s = Math.sin(h) / l
  return [Math.cos(h), ax * s, ay * s, az * s]
}
export function quatToMat3([w, x, y, z]) {
  const xx = x*x, yy = y*y, zz = z*z, xy = x*y, xz = x*z, yz = y*z, wx = w*x, wy = w*y, wz = w*z
  return [
    1 - 2*(yy + zz), 2*(xy - wz),     2*(xz + wy),
    2*(xy + wz),     1 - 2*(xx + zz), 2*(yz - wx),
    2*(xz - wy),     2*(yz + wx),     1 - 2*(xx + yy)
  ]
}
export function mat3ToQuat(m) {
  const tr = m[0] + m[4] + m[8]
  let w, x, y, z
  if (tr > 0) {
    const s = Math.sqrt(tr + 1) * 2
    w = 0.25 * s; x = (m[7] - m[5]) / s; y = (m[2] - m[6]) / s; z = (m[3] - m[1]) / s
  } else if (m[0] > m[4] && m[0] > m[8]) {
    const s = Math.sqrt(1 + m[0] - m[4] - m[8]) * 2
    w = (m[7] - m[5]) / s; x = 0.25 * s; y = (m[1] + m[3]) / s; z = (m[2] + m[6]) / s
  } else if (m[4] > m[8]) {
    const s = Math.sqrt(1 + m[4] - m[0] - m[8]) * 2
    w = (m[2] - m[6]) / s; x = (m[1] + m[3]) / s; y = 0.25 * s; z = (m[5] + m[7]) / s
  } else {
    const s = Math.sqrt(1 + m[8] - m[0] - m[4]) * 2
    w = (m[3] - m[1]) / s; x = (m[2] + m[6]) / s; y = (m[5] + m[7]) / s; z = 0.25 * s
  }
  return normQuat([w, x, y, z])
}
export function slerpQuat(a, b, t) {
  let dot = a[0]*b[0] + a[1]*b[1] + a[2]*b[2] + a[3]*b[3]
  let bx = b[1], by = b[2], bz = b[3], bw = b[0]
  if (dot < 0) { dot = -dot; bw = -bw; bx = -bx; by = -by; bz = -bz }
  if (dot > 0.9995) {
    return normQuat([a[0]+(bw-a[0])*t, a[1]+(bx-a[1])*t, a[2]+(by-a[2])*t, a[3]+(bz-a[3])*t])
  }
  const theta = Math.acos(Math.min(1, dot))
  const sinT = Math.sin(theta)
  const w1 = Math.sin((1 - t) * theta) / sinT
  const w2 = Math.sin(t * theta) / sinT
  return [a[0]*w1 + bw*w2, a[1]*w1 + bx*w2, a[2]*w1 + by*w2, a[3]*w1 + bz*w2]
}
export function quatAngleDeg(a, b) {
  const dot = Math.min(1, Math.abs(a[0]*b[0] + a[1]*b[1] + a[2]*b[2] + a[3]*b[3]))
  return 2 * Math.acos(dot) * 180 / Math.PI
}
// 由旋转矩阵读出球面偏航角（-180°..180°）与俯仰角（-90°..90°），供自由拖拽时显示姿态。
export function sphericalAngles(M) {
  // 光线在雕塑局部坐标中的方向为 M 的第三行 (M[6], M[7], M[8])
  const yaw = Math.atan2(-M[6], M[8]) * 180 / Math.PI
  const pitch = Math.asin(Math.max(-1, Math.min(1, M[7]))) * 180 / Math.PI
  return { yaw: Math.round(yaw), pitch: Math.round(pitch) }
}
// 将光坐标系矩阵 M 左乘 R_y(-beta) 转换到展厅世界坐标系
export function worldMatrixFromLight(M, beta) {
  const cb = Math.cos(beta), sb = Math.sin(beta)
  return [
    cb * M[0] - sb * M[6], cb * M[1] - sb * M[7], cb * M[2] - sb * M[8],
    M[3],                  M[4],                  M[5],
    sb * M[0] + cb * M[6], sb * M[1] + cb * M[7], sb * M[2] + cb * M[8]
  ]
}

// 兼容旧调用的辅助矩阵函数
export function lightMatrix(degrees, mode = 'tri') {
  if (mode !== 'tri' || degrees <= 90) return rotY(degrees)
  return mul3(rotX(degrees - 90), rotY(90))
}
export function worldMatrix(degrees, beta, mode = 'tri') {
  return worldMatrixFromLight(lightMatrix(degrees, mode), beta)
}

function raster(strokes) {
  return Array.from({ length: size }, (_, row) => {
    const y = (row + 0.5) * 100 / size
    const line = new Uint8Array(size)
    for (const stroke of strokes) {
      const cuts = []
      let prev = stroke.at(-1)
      for (const next of stroke) {
        if ((prev[1] > y) !== (next[1] > y)) {
          const fraction = (y - prev[1]) / (next[1] - prev[1])
          cuts.push(Math.round((prev[0] + fraction * (next[0] - prev[0])) * size / 100))
        }
        prev = next
      }
      cuts.sort((a, b) => a - b)
      for (let i = 0; i < cuts.length; i += 2) {
        const l = Math.max(0, Math.min(size, cuts[i]))
        const r = Math.max(0, Math.min(size, cuts[i + 1]))
        line.fill(1, l, r)
      }
    }
    return line
  })
}

export function randomSequence(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

function segment(row, random, minW, spanW) {
  const runs = []
  for (let i = 0; i < row.length; ++i) {
    if (!row[i]) continue
    const start = i
    while (row[i]) ++i
    runs.push([start, i - start])
  }
  let [start, length] = runs[Math.floor(random() * runs.length)]
  const limit = Math.floor(minW + random() * spanW)
  if (length > limit + 2) {
    if (random() > 0.5) start += length - limit
    length = limit
  }
  return [start, length]
}

// 精确双面纯刚体雕刻（行覆盖一致时 100% 像素级精确，零误差、零溢影）
export function buildDual([a, b], { seed, minW = 5, spanW = 14, minH = 4, spanH = 18 }) {
  const random = randomSequence(seed)
  const pieces = []
  for (let y = 0; y < size; ++y) {
    const front = a[y].slice(), side = b[y].slice()
    if (front.includes(1) !== side.includes(1)) throw Error('字形在第 ' + y + ' 行不相容')
    for (const block of pieces) if (block.y + block.h > y) {
      front.fill(0, block.x, block.x + block.w)
      side.fill(0, block.z, block.z + block.d)
    }
    while (front.includes(1) || side.includes(1)) {
      const [x, w] = segment(front.includes(1) ? front : a[y], random, minW, spanW)
      const [z, d] = segment(side.includes(1) ? side : b[y], random, minW, spanW)
      const stop = Math.min(size - y, Math.floor(minH + random() * spanH))
      let h = 1
      while (h < stop && !a[y + h].subarray(x, x + w).includes(0) &&
              !b[y + h].subarray(z, z + d).includes(0)) ++h
      pieces.push({ x, y, z, w, h, d, tone: random() })
      front.fill(0, x, x + w)
      side.fill(0, z, z + d)
    }
  }
  return pieces
}

// 统计体素网格中的 6-邻接（共面）连通分量数与体积，用于三维整体性定量对比。
export function analyzeConnectivity(blocks) {
  const N = size * size * size, N2 = size * size
  const occ = new Uint8Array(N)
  let voxels = 0, overlap = 0
  for (const b of blocks) {
    for (let y = b.y; y < b.y + b.h; y++)
      for (let x = b.x; x < b.x + b.w; x++) {
        const base = (y * size + x) * size
        for (let z = b.z; z < b.z + b.d; z++) {
          if (occ[base + z]) overlap++
          else { occ[base + z] = 1; voxels++ }
        }
      }
  }
  const vis = new Uint8Array(N)
  const q = new Int32Array(voxels)
  const componentSizes = []
  for (let i = 0; i < N; i++) {
    if (!occ[i] || vis[i]) continue
    let head = 0, tail = 0
    vis[i] = 1
    q[tail++] = i
    while (head < tail) {
      const cur = q[head++]
      const z = cur % size
      const xy = (cur - z) / size
      const x = xy % size
      const y = (xy - x) / size
      if (x > 0 && occ[cur - size] && !vis[cur - size]) { vis[cur - size] = 1; q[tail++] = cur - size }
      if (x + 1 < size && occ[cur + size] && !vis[cur + size]) { vis[cur + size] = 1; q[tail++] = cur + size }
      if (y > 0 && occ[cur - N2] && !vis[cur - N2]) { vis[cur - N2] = 1; q[tail++] = cur - N2 }
      if (y + 1 < size && occ[cur + N2] && !vis[cur + N2]) { vis[cur + N2] = 1; q[tail++] = cur + N2 }
      if (z > 0 && occ[cur - 1] && !vis[cur - 1]) { vis[cur - 1] = 1; q[tail++] = cur - 1 }
      if (z + 1 < size && occ[cur + 1] && !vis[cur + 1]) { vis[cur + 1] = 1; q[tail++] = cur + 1 }
    }
    componentSizes.push(tail)
  }
  componentSizes.sort((u, v) => v - u)
  return { blocks: blocks.length, voxels, overlap, components: componentSizes.length, componentSizes }
}

// 在允许视觉外壳 allowed 内部，对所有 6-连通体素分量做多区域 0-1 BFS 最小体积桥接：
// 当视觉外壳本身由多个不连通区域组成（如「秋」的禾/火、「风」的外框/乂、「雨」的雨点）时，
// 逐区域收敛至各自理论最少连通分量数，严格保证零重叠、零投影误差且不臃肿。
function connectVoxelsInHull(occ, allowed, pieces, random, { axisPref = 'xz', ribMode = 1 } = {}) {
  const N = size * size * size, N2 = size * size
  const label = new Int32Array(N)
  const compVoxels = [null]
  const bfsQ = new Int32Array(N)
  for (let i = 0; i < N; i++) {
    if (!occ[i] || label[i]) continue
    const cid = compVoxels.length
    let head = 0, tail = 0
    label[i] = cid
    bfsQ[tail++] = i
    while (head < tail) {
      const cur = bfsQ[head++]
      const z = cur % size
      const xy = (cur - z) / size
      const x = xy % size
      const y = (xy - x) / size
      if (x > 0 && occ[cur - size] && !label[cur - size]) { label[cur - size] = cid; bfsQ[tail++] = cur - size }
      if (x + 1 < size && occ[cur + size] && !label[cur + size]) { label[cur + size] = cid; bfsQ[tail++] = cur + size }
      if (y > 0 && occ[cur - N2] && !label[cur - N2]) { label[cur - N2] = cid; bfsQ[tail++] = cur - N2 }
      if (y + 1 < size && occ[cur + N2] && !label[cur + N2]) { label[cur + N2] = cid; bfsQ[tail++] = cur + N2 }
      if (z > 0 && occ[cur - 1] && !label[cur - 1]) { label[cur - 1] = cid; bfsQ[tail++] = cur - 1 }
      if (z + 1 < size && occ[cur + 1] && !label[cur + 1]) { label[cur + 1] = cid; bfsQ[tail++] = cur + 1 }
    }
    compVoxels.push(bfsQ.slice(0, tail))
  }

  const totalComps = compVoxels.length - 1
  if (totalComps <= 1) return

  const merged = new Uint8Array(totalComps + 1)
  let remaining = totalComps
  const bridgeOcc = new Uint8Array(N)
  const dist = new Int16Array(N).fill(32767)
  const parent = new Int32Array(N).fill(-1)

  const ribOffsets = ribMode === 2
    ? [[1, 0, 0], [0, 0, 1], [1, 0, 1], [-1, 0, 0], [0, 0, -1], [0, 1, 0]]
    : [[1, 0, 0], [0, 0, 1], [0, 1, 0]]

  while (remaining > 0) {
    let seedCid = -1, bestLen = -1
    for (let cid = 1; cid <= totalComps; cid++) {
      if (!merged[cid] && compVoxels[cid].length > bestLen) {
        bestLen = compVoxels[cid].length
        seedCid = cid
      }
    }
    if (seedCid < 0) break
    merged[seedCid] = 1
    remaining--
    if (remaining === 0) break

    const buckets = [[]]
    let minD = 0
    const pushZero = idx => {
      if (dist[idx] === 0) return
      dist[idx] = 0
      parent[idx] = -1
      buckets[0].push(idx)
      minD = 0
    }
    for (const v of compVoxels[seedCid]) pushZero(v)

    while (remaining > 0) {
      while (minD < buckets.length && (!buckets[minD] || buckets[minD].length === 0)) minD++
      if (minD >= buckets.length) break
      const cur = buckets[minD].pop()
      if (minD > dist[cur]) continue

      const cid = label[cur]
      if (cid > 0 && !merged[cid]) {
        merged[cid] = 1
        remaining--
        // 先完整回溯最短桥路径，再写入桥体素与 2×2 陶瓷立肋（严格限于允许格网内），避免细丝感
        const path = []
        for (let p = parent[cur]; p >= 0 && dist[p] > 0; p = parent[p]) path.push(p)
        for (const p of path) {
          if (!occ[p]) { occ[p] = 1; bridgeOcc[p] = 1 }
          pushZero(p)
          const pz = p % size, pxy = (p - pz) / size, px = pxy % size, py = (pxy - px) / size
          for (const [dx, dy, dz] of ribOffsets) {
            const nx = px + dx, ny = py + dy, nz = pz + dz
            if (nx < 0 || nx >= size || ny < 0 || ny >= size || nz < 0 || nz >= size) continue
            const q = (ny * size + nx) * size + nz
            if (allowed[q] && !occ[q]) {
              occ[q] = 1
              bridgeOcc[q] = 1
              pushZero(q)
            }
          }
        }
        for (const v of compVoxels[cid]) pushZero(v)
        continue
      }

      const nd = minD + 1
      const z = cur % size
      const xy = (cur - z) / size
      const x = xy % size
      const y = (xy - x) / size
      const step = n => {
        if (!allowed[n] || nd >= dist[n]) return
        dist[n] = nd
        parent[n] = cur
        if (!buckets[nd]) buckets[nd] = []
        buckets[nd].push(n)
      }
      if (x > 0) step(cur - size)
      if (x + 1 < size) step(cur + size)
      if (y > 0) step(cur - N2)
      if (y + 1 < size) step(cur + N2)
      if (z > 0) step(cur - 1)
      if (z + 1 < size) step(cur + 1)
    }
  }

  const canBridgeBox = (x, y, z, w, h, d) => {
    if (x < 0 || y < 0 || z < 0 || x + w > size || y + h > size || z + d > size) return false
    for (let yy = y; yy < y + h; yy++)
      for (let xx = x; xx < x + w; xx++) {
        const base = (yy * size + xx) * size
        for (let zz = z; zz < z + d; zz++) if (!bridgeOcc[base + zz]) return false
      }
    return true
  }
  const growOrder = axisPref === 'y'
    ? [[1, 18], [0, 10], [2, 10]]
    : [[0, 14], [2, 14], [1, 12]]
  for (let sy = 0; sy < size; sy++) for (let sx = 0; sx < size; sx++) {
    const base = (sy * size + sx) * size
    for (let sz = 0; sz < size; sz++) {
      if (!bridgeOcc[base + sz]) continue
      let x = sx, y = sy, z = sz, w = 1, h = 1, d = 1
      let grew = true
      while (grew) {
        grew = false
        for (const [ax, lim] of growOrder) {
          if (ax === 0 && w < lim) {
            if (canBridgeBox(x, y, z, w + 1, h, d)) { w++; grew = true }
            else if (canBridgeBox(x - 1, y, z, w + 1, h, d)) { x--; w++; grew = true }
          } else if (ax === 1 && h < lim) {
            if (canBridgeBox(x, y, z, w, h + 1, d)) { h++; grew = true }
            else if (canBridgeBox(x, y - 1, z, w, h + 1, d)) { y--; h++; grew = true }
          } else if (ax === 2 && d < lim) {
            if (canBridgeBox(x, y, z, w, h, d + 1)) { d++; grew = true }
            else if (canBridgeBox(x, y, z - 1, w, h, d + 1)) { z--; d++; grew = true }
          }
        }
      }
      for (let yy = y; yy < y + h; yy++)
        for (let xx = x; xx < x + w; xx++) {
          const b2 = (yy * size + xx) * size
          bridgeOcc.fill(0, b2 + z, b2 + z + d)
        }
      pieces.push({ x, y, z, w, h, d, tone: 0.34 + random() * 0.34 })
    }
  }
}

// 影子严格逐像素不变（diffA === 0 && diffB === 0）前提下的双面整体性雕刻：
// 1) 逐层排块优先与上层及同层已有块体共面接触，减少悬空碎块且不增加多余体积；
// 2) 在两目标投影均允许的公共格网 A[y][x] && B[y][z] 内，按每个视觉外壳区域做最短陶瓷肋桥接；
// 3) 保持每件作品的块体比例韵律（叠石、竖简、云层、裁玉），并收敛至视觉外壳允许的最少连通分量数。
export function buildDualConnected([a, b], { seed, minW = 5, spanW = 14, minH = 4, spanH = 18, axisPref = 'xz', ribMode = 1 }) {
  const random = randomSequence(seed)
  const N = size * size * size, N2 = size * size
  const occ = new Uint8Array(N)
  const pieces = []

  const getRuns = row => {
    const runs = []
    for (let i = 0; i < row.length; ++i) {
      if (!row[i]) continue
      const start = i
      while (row[i]) ++i
      runs.push([start, i - start])
    }
    return runs
  }

  function contactScore(x0, w0, z0, d0, y) {
    let touch = 0
    if (y > 0) {
      const prevBase = (y - 1) * N2
      for (let x = x0; x < x0 + w0; x++) {
        const rowOff = prevBase + x * size
        for (let z = z0; z < z0 + d0; z++) if (occ[rowOff + z]) touch += 2
      }
    }
    const curBase = y * N2
    if (x0 > 0) {
      const rowOff = curBase + (x0 - 1) * size
      for (let z = z0; z < z0 + d0; z++) if (occ[rowOff + z]) touch++
    }
    if (x0 + w0 < size) {
      const rowOff = curBase + (x0 + w0) * size
      for (let z = z0; z < z0 + d0; z++) if (occ[rowOff + z]) touch++
    }
    if (z0 > 0) {
      for (let x = x0; x < x0 + w0; x++) if (occ[curBase + x * size + z0 - 1]) touch++
    }
    if (z0 + d0 < size) {
      for (let x = x0; x < x0 + w0; x++) if (occ[curBase + x * size + z0 + d0]) touch++
    }
    return touch
  }

  function runCandidates(row) {
    const runs = getRuns(row)
    const limit = Math.floor(minW + random() * spanW)
    const cands = []
    for (const [rs, rl] of runs) {
      const len = rl > limit + 2 ? limit : rl
      if (rl > limit + 2) {
        cands.push([rs, len], [rs + rl - len, len], [rs + Math.floor((rl - len) / 2), len])
      } else {
        cands.push([rs, len])
      }
    }
    return cands
  }

  function pickTouching(row, otherStart, otherLen, y, isFront) {
    const cands = runCandidates(row)
    let best = cands[0], bestScore = -1
    for (const [s0, len] of cands) {
      const touch = isFront
        ? contactScore(s0, len, otherStart, otherLen, y)
        : contactScore(otherStart, otherLen, s0, len, y)
      const score = touch * 10 + random()
      if (score > bestScore) { bestScore = score; best = [s0, len] }
    }
    return best
  }

  function pickTouchingPair(frontRow, sideRow, y) {
    const fCands = runCandidates(frontRow)
    const sCands = runCandidates(sideRow)
    let best = [fCands[0][0], fCands[0][1], sCands[0][0], sCands[0][1]], bestScore = -1
    for (const [fx, fw] of fCands) {
      for (const [sz, sd] of sCands) {
        const touch = contactScore(fx, fw, sz, sd, y)
        // 优先保证与上层/邻块共面接触，同时偏好横纵跨度均衡的厚实块体，避免产生薄片细针
        const balance = Math.min(fw, sd) * 1.6 - Math.abs(fw - sd) * 0.15
        const score = (touch > 0 ? 40 + Math.min(touch, 16) * 6 : 0) + balance + random() * 2
        if (score > bestScore) { bestScore = score; best = [fx, fw, sz, sd] }
      }
    }
    return best
  }

  for (let y = 0; y < size; ++y) {
    const front = a[y].slice(), side = b[y].slice()
    if (front.includes(1) !== side.includes(1)) throw Error('字形在第 ' + y + ' 行不相容')
    for (const block of pieces) if (block.y + block.h > y) {
      front.fill(0, block.x, block.x + block.w)
      side.fill(0, block.z, block.z + block.d)
    }
    while (front.includes(1) || side.includes(1)) {
      const needF = front.includes(1), needS = side.includes(1)
      let x, w, z, d
      if (needF && !needS) {
        const [rx, rw] = segment(front, random, minW, spanW)
        x = rx; w = rw
        ;[z, d] = pickTouching(b[y], x, w, y, false)
      } else if (!needF && needS) {
        const [rz, rd] = segment(side, random, minW, spanW)
        z = rz; d = rd
        ;[x, w] = pickTouching(a[y], z, d, y, true)
      } else {
        ;[x, w, z, d] = pickTouchingPair(front, side, y)
      }
      const stop = Math.min(size - y, Math.floor(minH + random() * spanH))
      let h = 1
      while (h < stop && !a[y + h].subarray(x, x + w).includes(0) &&
              !b[y + h].subarray(z, z + d).includes(0)) ++h
      pieces.push({ x, y, z, w, h, d, tone: random() })
      for (let yy = y; yy < y + h; yy++)
        for (let xx = x; xx < x + w; xx++) {
          const base = (yy * size + xx) * size
          occ.fill(1, base + z, base + z + d)
        }
      front.fill(0, x, x + w)
      side.fill(0, z, z + d)
    }
  }

  const allowed = new Uint8Array(N)
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) if (a[y][x]) {
      const base = (y * size + x) * size
      for (let z = 0; z < size; z++) if (b[y][z]) allowed[base + z] = 1
    }

  connectVoxelsInHull(occ, allowed, pieces, random, { axisPref, ribMode })
  return pieces
}

// 精确双面俯仰纯刚体雕刻：正面投影 (x, y) = A，前俯 90° 投影 (z, x) = B（共享 x 轴，解决“云雨”“一丨”）
function buildDualPitch([A, B], opts) {
  const AT = Array.from({ length: size }, (_, x) => {
    const row = new Uint8Array(size)
    for (let y = 0; y < size; y++) row[y] = A[y][x]
    return row
  })
  const raw = opts.connected ? buildDualConnected([AT, B], opts) : buildDual([AT, B], opts)
  return raw.map(({ x: y, y: x, z, w: h, h: w, d, tone }) => ({ x, y, z, w, h, d, tone }))
}

// 精确双面侧滚纯刚体雕刻：正面投影 (x, y) = A，侧滚 90° 投影 (y, -z) = B（共享 y 轴到 B 的列）
function buildDualRoll([A, B], opts) {
  // B[v][u] = B[size-1-z][y] -> 需要以 y 为行索引：BT[y][z] = B[size - 1 - z][y]
  const BT = Array.from({ length: size }, (_, y) => {
    const row = new Uint8Array(size)
    for (let z = 0; z < size; z++) row[z] = B[size - 1 - z][y]
    return row
  })
  return opts.connected ? buildDualConnected([A, BT], opts) : buildDual([A, BT], opts)
}

// 精确三面正交纯刚体雕刻：XY ∩ ZY ∩ ZX
function buildTri([A, B, C], { seed, connected = false }) {
  const random = randomSequence(seed)
  const remA = A.map(r => r.slice())
  const remB = B.map(r => r.slice())
  const remC = C.map(r => r.slice())
  const used = new Uint8Array(size * size * size)

  const canUse = (x, y, z) => A[y][x] && B[y][z] && C[x][z] && !used[(y * size + x) * size + z]
  const canBox = (x, y, z, w, h, d) => {
    if (x < 0 || y < 0 || z < 0 || x + w > size || y + h > size || z + d > size) return false
    for (let j = y; j < y + h; j++)
      for (let i = x; i < x + w; i++) {
        if (!A[j][i]) return false
        for (let k = z; k < z + d; k++) {
          if (!B[j][k] || !C[i][k] || used[(j * size + i) * size + k]) return false
        }
      }
    return true
  }

  const pieces = []
  function growFrom(sx, sy, sz) {
    let x = sx, y = sy, z = sz, w = 1, h = 1, d = 1
    const maxW = 3 + Math.floor(random() * 10)
    const maxH = 3 + Math.floor(random() * 12)
    const maxD = 3 + Math.floor(random() * 10)
    let grew = true
    while (grew) {
      grew = false
      const axes = [0, 1, 2].sort(() => random() - 0.5)
      for (const ax of axes) {
        if (ax === 0 && w < maxW) {
          if (canBox(x, y, z, w + 1, h, d)) { w++; grew = true }
          else if (canBox(x - 1, y, z, w + 1, h, d)) { x--; w++; grew = true }
        } else if (ax === 1 && h < maxH) {
          if (canBox(x, y, z, w, h + 1, d)) { h++; grew = true }
          else if (canBox(x, y - 1, z, w, h + 1, d)) { y--; h++; grew = true }
        } else if (ax === 2 && d < maxD) {
          if (canBox(x, y, z, w, h, d + 1)) { d++; grew = true }
          else if (canBox(x, y, z - 1, w, h, d + 1)) { z--; d++; grew = true }
        }
      }
    }
    for (let j = y; j < y + h; j++) {
      remA[j].fill(0, x, x + w)
      remB[j].fill(0, z, z + d)
      for (let i = x; i < x + w; i++) {
        remC[i].fill(0, z, z + d)
        const base = (j * size + i) * size
        used.fill(1, base + z, base + z + d)
      }
    }
    pieces.push({ x, y, z, w, h, d, tone: random() })
  }

  for (let x = 0; x < size; x++) for (let z = 0; z < size; z++) {
    if (!remC[x][z]) continue
    const ys = []
    for (let y = 0; y < size; y++) if (canUse(x, y, z)) ys.push(y)
    if (!ys.length) continue
    const best = ys.filter(y => remA[y][x] || remB[y][z])
    const pool = best.length ? best : ys
    growFrom(x, pool[Math.floor(random() * pool.length)], z)
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    if (!remA[y][x]) continue
    const zs = []
    for (let z = 0; z < size; z++) if (canUse(x, y, z)) zs.push(z)
    if (!zs.length) continue
    const best = zs.filter(z => remB[y][z])
    const pool = best.length ? best : zs
    growFrom(x, y, pool[Math.floor(random() * pool.length)])
  }
  for (let y = 0; y < size; y++) for (let z = 0; z < size; z++) {
    if (!remB[y][z]) continue
    const xs = []
    for (let x = 0; x < size; x++) if (canUse(x, y, z)) xs.push(x)
    if (!xs.length) continue
    growFrom(xs[Math.floor(random() * xs.length)], y, z)
  }
  if (connected) {
    const allowed = new Uint8Array(size * size * size)
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) if (A[y][x]) {
        const base = (y * size + x) * size
        for (let z = 0; z < size; z++) if (B[y][z] && C[x][z]) allowed[base + z] = 1
      }
    connectVoxelsInHull(used, allowed, pieces, random, { axisPref: 'xz', ribMode: 1 })
  }
  return pieces
}

// --- 通用 SO(3) 纯刚体 Shadow Art 求解器（支持任意 2–4 字，正八面体球面分布视角）---
// 四方向采用立方体四条体对角线法向（RP^2 上四轴最优等距分布，两两夹角 70.53°），
// 搭配不同面内滚转角打破笔画轴向锁定；全程静态刚体，零块体移动。
const SO3_VIEWSETS = {
  2: [
    [1, 0, 0,  0, 1, 0,  0, 0, 1],
    mul3(rotZ(30), mul3(rotX(35), rotY(76)))
  ],
  3: [
    mul3(rotZ(0),   mul3(rotX(35.264),  rotY(45))),
    mul3(rotZ(45),  mul3(rotX(-35.264), rotY(45))),
    mul3(rotZ(-42), mul3(rotX(35.264),  rotY(-45)))
  ],
  4: [
    mul3(rotZ(0),   mul3(rotX(35.264),  rotY(45))),
    mul3(rotZ(42),  mul3(rotX(-35.264), rotY(45))),
    mul3(rotZ(-38), mul3(rotX(35.264),  rotY(-45))),
    mul3(rotZ(24),  mul3(rotX(-35.264), rotY(-45)))
  ]
}

function downsample(grid, T) {
  const out = new Uint8Array(T * T)
  for (let y = 0; y < T; y++) {
    const sy0 = Math.floor(y * size / T), sy1 = Math.max(sy0 + 1, Math.floor((y + 1) * size / T))
    for (let x = 0; x < T; x++) {
      const sx0 = Math.floor(x * size / T), sx1 = Math.max(sx0 + 1, Math.floor((x + 1) * size / T))
      let hits = 0, tot = 0
      for (let sy = sy0; sy < sy1; sy++) for (let sx = sx0; sx < sx1; sx++) { tot++; if (grid[sy][sx]) hits++ }
      if (hits * 2 >= tot) out[y * T + x] = 1
    }
  }
  return out
}

function distanceField(bin, T, maxR) {
  const dist = new Float32Array(T * T).fill(99)
  const offs = []
  for (let dy = -maxR; dy <= maxR; dy++) for (let dx = -maxR; dx <= maxR; dx++) {
    const r = Math.hypot(dx, dy)
    if (r <= maxR) offs.push([dx, dy, r])
  }
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    if (!bin[y * T + x]) continue
    for (const [dx, dy, r] of offs) {
      const nx = x + dx, ny = y + dy
      if (nx >= 0 && nx < T && ny >= 0 && ny < T) {
        const idx = ny * T + nx
        if (r < dist[idx]) dist[idx] = r
      }
    }
  }
  return dist
}

// 在体素域内计算严格零溢影核心 + 极窄贴边补全，并按实际包络自适应放大到接近 1:1 投影尺度（互不重叠）。
export function buildRigidSO3(grids, mats, { seed = 2026, maxHalo = 1.45 } = {}) {
  const T = 72, G = 88
  const tHalf = (T - 1) / 2, gHalf = (G - 1) / 2
  const n = grids.length
  const bins = grids.map(g => downsample(g, T))
  const resScale = T / 62
  const haloLimit = maxHalo * resScale
  const scanHalo = (maxHalo + 0.65) * resScale
  const dists = bins.map(b => distanceField(b, T, Math.ceil(scanHalo)))

  // occ: 1 = 零溢影核心体素, 2 = 紧贴边缘补全体素（独立小块合并，避免膨胀糊住细笔画缝隙）
  const occ = new Uint8Array(G * G * G)
  const haloList = []
  const covered = bins.map(() => new Uint8Array(T * T))
  const fgTotal = bins.map(b => { let s = 0; for (let i = 0; i < b.length; i++) if (b[i]) s++; return s || 1 })
  const fgHit = new Int32Array(n)
  const M = mats.map(m => ({ m0: m[0], m1: m[1], m2: m[2], m3: m[3], m4: m[4], m5: m[5] }))

  const markVoxel = (cx, cy, cz) => {
    for (let k = 0; k < n; k++) {
      const mk = M[k]
      const u = Math.round(mk.m0 * cx + mk.m1 * cy + mk.m2 * cz + tHalf)
      const v = Math.round(mk.m3 * cx + mk.m4 * cy + mk.m5 * cz + tHalf)
      const pi = v * T + u
      if (!covered[k][pi]) {
        covered[k][pi] = 1
        if (bins[k][pi]) fgHit[k]++
      }
    }
  }

  for (let z = 0; z < G; z++) {
    const cz = z - gHalf
    for (let y = 0; y < G; y++) {
      const cy = y - gHalf
      const rowBase = (z * G + y) * G
      for (let x = 0; x < G; x++) {
        const cx = x - gHalf
        let maxD = 0, sumD = 0, ok = true
        for (let k = 0; k < n; k++) {
          const mk = M[k]
          const u = Math.round(mk.m0 * cx + mk.m1 * cy + mk.m2 * cz + tHalf)
          const v = Math.round(mk.m3 * cx + mk.m4 * cy + mk.m5 * cz + tHalf)
          if (u < 0 || u >= T || v < 0 || v >= T) { ok = false; break }
          const d = dists[k][v * T + u]
          if (d > scanHalo) { ok = false; break }
          if (d > maxD) maxD = d
          sumD += d
        }
        if (!ok) continue
        const idx = rowBase + x
        if (maxD === 0) {
          occ[idx] = 1
          markVoxel(cx, cy, cz)
        } else {
          haloList.push({ idx, x, y, z, maxD, sumD })
        }
      }
    }
  }

  haloList.sort((a, b) => (a.maxD - b.maxD) || (a.sumD - b.sumD))
  for (const h of haloList) {
    const cx = h.x - gHalf, cy = h.y - gHalf, cz = h.z - gHalf
    const strictPhase = h.maxD <= haloLimit
    let useful = false
    for (let k = 0; k < n; k++) {
      if (!strictPhase && fgHit[k] / fgTotal[k] >= 0.86) continue
      const mk = M[k]
      const u = Math.round(mk.m0 * cx + mk.m1 * cy + mk.m2 * cz + tHalf)
      const v = Math.round(mk.m3 * cx + mk.m4 * cy + mk.m5 * cz + tHalf)
      if (bins[k][v * T + u] && !covered[k][v * T + u]) { useful = true; break }
    }
    if (useful) {
      occ[h.idx] = 2
      markVoxel(cx, cy, cz)
    }
  }

  const random = randomSequence(seed)
  const used = new Uint8Array(G * G * G)
  const rem = covered.map(c => c.slice())
  const rawPieces = []

  const canBox = (x, y, z, w, h, d, kind) => {
    if (x < 0 || y < 0 || z < 0 || x + w > G || y + h > G || z + d > G) return false
    for (let k = z; k < z + d; k++) for (let j = y; j < y + h; j++) {
      const base = (k * G + j) * G
      for (let i = x; i < x + w; i++) if (occ[base + i] !== kind || used[base + i]) return false
    }
    return true
  }

  function grow(sx, sy, sz, kind) {
    let x = sx, y = sy, z = sz, w = 1, h = 1, d = 1
    const maxW = kind === 1 ? 2 + Math.floor(random() * 4) : 2
    const maxH = kind === 1 ? 2 + Math.floor(random() * 5) : 2
    const maxD = kind === 1 ? 2 + Math.floor(random() * 4) : 2
    let grew = true
    while (grew) {
      grew = false
      for (const ax of [0, 1, 2]) {
        if (ax === 0 && w < maxW) {
          if (canBox(x, y, z, w + 1, h, d, kind)) { w++; grew = true }
          else if (canBox(x - 1, y, z, w + 1, h, d, kind)) { x--; w++; grew = true }
        } else if (ax === 1 && h < maxH) {
          if (canBox(x, y, z, w, h + 1, d, kind)) { h++; grew = true }
          else if (canBox(x, y - 1, z, w, h + 1, d, kind)) { y--; h++; grew = true }
        } else if (ax === 2 && d < maxD) {
          if (canBox(x, y, z, w, h, d + 1, kind)) { d++; grew = true }
          else if (canBox(x, y, z - 1, w, h, d + 1, kind)) { z--; d++; grew = true }
        }
      }
    }
    for (let k = z; k < z + d; k++) {
      const cz = k - gHalf
      for (let j = y; j < y + h; j++) {
        const cy = j - gHalf, base = (k * G + j) * G
        for (let i = x; i < x + w; i++) {
          used[base + i] = 1
          const cx = i - gHalf
          for (let m = 0; m < n; m++) {
            const mk = M[m]
            const u = Math.round(mk.m0 * cx + mk.m1 * cy + mk.m2 * cz + tHalf)
            const v = Math.round(mk.m3 * cx + mk.m4 * cy + mk.m5 * cz + tHalf)
            if (u >= 0 && u < T && v >= 0 && v < T) rem[m][v * T + u] = 0
          }
        }
      }
    }
    rawPieces.push({ x, y, z, w, h, d, tone: random() })
  }

  for (const kind of [1, 2]) {
    const occV = []
    for (let z = 0; z < G; z++) for (let y = 0; y < G; y++) {
      const base = (z * G + y) * G
      for (let x = 0; x < G; x++) if (occ[base + x] === kind) occV.push([x, y, z])
    }
    for (let i = occV.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1))
      const tmp = occV[i]; occV[i] = occV[j]; occV[j] = tmp
    }
    for (const [x, y, z] of occV) {
      if (used[(z * G + y) * G + x]) continue
      const cx = x - gHalf, cy = y - gHalf, cz = z - gHalf
      let needed = false
      for (let m = 0; m < n; m++) {
        const mk = M[m]
        const u = Math.round(mk.m0 * cx + mk.m1 * cy + mk.m2 * cz + tHalf)
        const v = Math.round(mk.m3 * cx + mk.m4 * cy + mk.m5 * cz + tHalf)
        if (rem[m][v * T + u]) { needed = true; break }
      }
      if (needed) grow(x, y, z, kind)
    }
  }

  // 根据实际占用包络自适应放大至接近 1:1 目标尺寸（同时严格留在 [0, size]³ 网格内，避免旧版缩水 22%）
  let maxHalf = G * 0.5
  if (rawPieces.length) {
    maxHalf = 1
    for (const p of rawPieces) {
      maxHalf = Math.max(
        maxHalf,
        Math.abs(p.x - G * 0.5), Math.abs(p.x + p.w - G * 0.5),
        Math.abs(p.y - G * 0.5), Math.abs(p.y + p.h - G * 0.5),
        Math.abs(p.z - G * 0.5), Math.abs(p.z + p.d - G * 0.5)
      )
    }
  }
  const sc = Math.min(size / T, (size - 2) / (2 * maxHalf))
  const off = size * 0.5 - G * 0.5 * sc
  const pieces = rawPieces.map(p => ({
    x: p.x * sc + off,
    y: p.y * sc + off,
    z: p.z * sc + off,
    w: p.w * sc,
    h: p.h * sc,
    d: p.d * sc,
    tone: p.tone
  }))

  const recalls = bins.map((bin, k) => {
    let hit = 0, tot = 0
    for (let i = 0; i < bin.length; i++) if (bin[i]) { tot++; if (covered[k][i]) hit++ }
    return tot ? hit / tot : 0
  })
  return { pieces, recalls }
}

function rowCompat(a, b) {
  for (let y = 0; y < size; y++) if (a[y].includes(1) !== b[y].includes(1)) return false
  return true
}
function colRowCompat(a, b) {
  for (let x = 0; x < size; x++) {
    let hasCol = false
    for (let y = 0; y < size; y++) if (a[y][x]) { hasCol = true; break }
    if (hasCol !== b[x].includes(1)) return false
  }
  return true
}
function rowColCompat(a, b) {
  for (let y = 0; y < size; y++) {
    let hasCol = false
    for (let z = 0; z < size; z++) if (b[z][y]) { hasCol = true; break }
    if (a[y].includes(1) !== hasCol) return false
  }
  return true
}

function makeStops(labels, mats) {
  return labels.map((label, i) => ({
    label,
    mat: mats[i],
    q: mat3ToQuat(mats[i]),
    degrees: i * 90
  }))
}

const COUNT_LABEL = ['', '', '双面刚体', '三面刚体', '四面刚体']

// --- 2D 掩码无裁切缩放、平移与连续面内滚转辅助（用于三面纯刚体对齐优化）---
function maskBounds(grid) {
  let minX = size, minY = size, maxX = -1, maxY = -1
  for (let y = 0; y < size; y++) {
    const row = grid[y]
    for (let x = 0; x < size; x++) {
      if (row[x]) {
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
  }
  return { minX, minY, maxX, maxY, w: maxX - minX + 1, h: maxY - minY + 1 }
}

function popcnt32(v) {
  v = v - ((v >>> 1) & 0x55555555)
  v = (v & 0x33333333) + ((v >>> 2) & 0x33333333)
  return (((v + (v >>> 4)) & 0x0F0F0F0F) * 0x01010101) >>> 24
}

// 计算二值图在面内滚转 deg° 后的紧密包围盒（对应观测矩阵左乘 rotZ(deg)，保证墙面投影始终正立）。
function rotatedBounds(grid, b, deg) {
  const cx = (b.minX + b.maxX) * 0.5, cy = (b.minY + b.maxY) * 0.5
  if (deg === 0) {
    return { cx, cy, c: 1, s: 0, minU: b.minX - cx, maxU: b.maxX - cx, minV: b.minY - cy, maxV: b.maxY - cy }
  }
  const rad = deg * Math.PI / 180, c = Math.cos(rad), s = Math.sin(rad)
  let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity
  for (let y = b.minY; y <= b.maxY; y++) {
    const dy = y - cy, row = grid[y]
    for (let x = b.minX; x <= b.maxX; x++) {
      if (!row[x]) continue
      const dx = x - cx
      const u = c * dx + s * dy, v = -s * dx + c * dy
      if (u < minU) minU = u
      if (u > maxU) maxU = u
      if (v < minV) minV = v
      if (v > maxV) maxV = v
    }
  }
  return { cx, cy, c, s, minU, maxU, minV, maxV }
}

// 将 120×120 二值字形按连续滚转角 deg、等比缩放 scale 与安全平移 (fx, fy ∈ [-1, 1]) 放置到 sz×sz 网格。
function placeRotatedFlat(grid, rb, sz, scale = 1, fx = 0, fy = 0) {
  const rw = Math.max(1, rb.maxU - rb.minU + 1)
  const rh = Math.max(1, rb.maxV - rb.minV + 1)
  const pad = Math.max(1, Math.floor(sz / 24))
  const avail = sz - pad * 2
  const sc = (avail * scale) / Math.max(rw, rh)
  const nw = Math.max(4, Math.round(rw * sc))
  const nh = Math.max(4, Math.round(rh * sc))
  const ox = Math.round(pad + (avail - nw) * (0.5 + 0.5 * fx))
  const oy = Math.round(pad + (avail - nh) * (0.5 + 0.5 * fy))

  const out = new Uint8Array(sz * sz)
  const { cx, cy, c, s, minU, minV } = rb
  for (let y = 0; y < nh; y++) {
    const v = minV + (y + 0.5) * rh / nh
    const dstOff = (oy + y) * sz + ox
    for (let x = 0; x < nw; x++) {
      const u = minU + (x + 0.5) * rw / nw
      const sx = Math.round(cx + c * u - s * v)
      const sy = Math.round(cy + s * u + c * v)
      if (sx >= 0 && sx < size && sy >= 0 && sy < size && grid[sy][sx]) out[dstOff + x] = 1
    }
  }
  return out
}

// 生成 32×32 位掩码与 1px 轮廓位掩码，用于毫秒级搜索全空间连续面内姿态。
function placeRotatedBits(grid, rb, scale = 1, fx = 0, fy = 0) {
  const P = 32
  const rw = Math.max(1, rb.maxU - rb.minU + 1)
  const rh = Math.max(1, rb.maxV - rb.minV + 1)
  const pad = 1, avail = P - pad * 2
  const sc = (avail * scale) / Math.max(rw, rh)
  const nw = Math.max(4, Math.round(rw * sc))
  const nh = Math.max(4, Math.round(rh * sc))
  const ox = Math.round(pad + (avail - nw) * (0.5 + 0.5 * fx))
  const oy = Math.round(pad + (avail - nh) * (0.5 + 0.5 * fy))

  const rows = new Uint32Array(P)
  const { cx, cy, c, s, minU, minV } = rb
  for (let y = 0; y < nh; y++) {
    const v = minV + (y + 0.5) * rh / nh
    let bits = 0
    for (let x = 0; x < nw; x++) {
      const u = minU + (x + 0.5) * rw / nw
      const sx = Math.round(cx + c * u - s * v)
      const sy = Math.round(cy + s * u + c * v)
      if (sx >= 0 && sx < size && sy >= 0 && sy < size && grid[sy][sx]) bits |= (1 << (ox + x))
    }
    rows[oy + y] = bits >>> 0
  }
  const bRows = new Uint32Array(P)
  let aTot = 0, bTot = 0
  for (let y = 0; y < P; y++) {
    const r = rows[y]
    if (!r) continue
    const up = y > 0 ? rows[y - 1] : 0
    const dn = y < P - 1 ? rows[y + 1] : 0
    const interior = r & (r << 1) & (r >>> 1) & up & dn
    const bnd = (r & ~interior) >>> 0
    bRows[y] = bnd
    aTot += popcnt32(r)
    bTot += popcnt32(bnd)
  }
  return { rows, bRows, aTot: aTot || 1, bTot: bTot || 1 }
}

const bitScratchA = new Uint32Array(32)
const bitScratchB = new Uint32Array(32)
const bitScratchC = new Uint32Array(32)

// 用 32 位位运算快速评估三面正交交集 A[y,x] ∩ B[y,z] ∩ C[x,z] 的面积 + 轮廓加权零溢影覆盖率
function evalOrthoBits(A, B, C) {
  bitScratchA.fill(0)
  bitScratchB.fill(0)
  bitScratchC.fill(0)
  const aR = A.rows, bR = B.rows, cR = C.rows
  for (let y = 0; y < 32; y++) {
    let ar = aR[y]
    if (!ar) continue
    const br = bR[y]
    if (!br) continue
    let pa = 0, pb = 0
    while (ar) {
      const lsb = ar & -ar
      const x = 31 - Math.clz32(lsb)
      const ov = (br & cR[x]) >>> 0
      if (ov) {
        pa |= lsb
        pb |= ov
        bitScratchC[x] = (bitScratchC[x] | ov) >>> 0
      }
      ar ^= lsb
    }
    bitScratchA[y] = pa >>> 0
    bitScratchB[y] = pb >>> 0
  }
  let ahA = 0, bhA = 0, ahB = 0, bhB = 0, ahC = 0, bhC = 0
  const abA = A.bRows, abB = B.bRows, abC = C.bRows
  for (let i = 0; i < 32; i++) {
    const u = bitScratchA[i], v = bitScratchB[i], w = bitScratchC[i]
    if (u) { ahA += popcnt32(u); bhA += popcnt32(u & abA[i]) }
    if (v) { ahB += popcnt32(v); bhB += popcnt32(v & abB[i]) }
    if (w) { ahC += popcnt32(w); bhC += popcnt32(w & abC[i]) }
  }
  const rA = 0.5 * (ahA / A.aTot) + 0.5 * (bhA / A.bTot)
  const rB = 0.5 * (ahB / B.aTot) + 0.5 * (bhB / B.bTot)
  const rC = 0.5 * (ahC / C.aTot) + 0.5 * (bhC / C.bTot)
  return Math.min(rA, rB, rC) + 0.35 * (rA + rB + rC) / 3
}

function flatToRows(flat, sz) {
  return Array.from({ length: sz }, (_, y) => flat.slice(y * sz, (y + 1) * sz))
}

// 在极窄贴边容差（<= maxBleed 像素，仅占 120 网格的 ~2%）内补全正交交集遗漏的细小光芒/细缝，
// 并把补全的体素贪心合并为紧致刚体块体，兼顾高完整度与高轮廓精度。
function repairTriMissing(A, B, C, flatA, flatB, flatC, pA, pB, pC, blocks, { seed = 2026, maxBleed = 2.6 } = {}) {
  const used = new Uint8Array(size * size * size)
  for (const b of blocks) {
    for (let j = b.y; j < b.y + b.h; j++) {
      for (let i = b.x; i < b.x + b.w; i++) {
        const base = (j * size + i) * size
        used.fill(1, base + b.z, base + b.z + b.d)
      }
    }
  }
  const maxR = Math.ceil(maxBleed)
  const dA = distanceField(flatA, size, maxR)
  const dB = distanceField(flatB, size, maxR)
  const dC = distanceField(flatC, size, maxR)

  const repOcc = new Uint8Array(size * size * size)
  const added = []
  const addVoxel = (x, y, z) => {
    const idx = (y * size + x) * size + z
    if (used[idx] || repOcc[idx]) return
    repOcc[idx] = 1
    added.push([x, y, z])
    pA[y][x] = 1
    pB[y][z] = 1
    pC[x][z] = 1
  }

  for (const cap of [1.5, maxBleed]) {
    // 优先补全 C、A、B 尚未被核心块覆盖的前景像素，单次仅选贴边代价最低的一个体素
    for (let x = 0; x < size; x++) {
      const cRow = C[x], pcRow = pC[x]
      for (let z = 0; z < size; z++) {
        if (!cRow[z] || pcRow[z]) continue
        let bestY = -1, bestCost = 1e9
        for (let y = 0; y < size; y++) {
          const ca = dA[y * size + x], cb = dB[y * size + z]
          const mx = ca > cb ? ca : cb
          if (mx <= cap) {
            const cost = mx * 3 + ca + cb
            if (cost < bestCost) { bestCost = cost; bestY = y }
          }
        }
        if (bestY >= 0) addVoxel(x, bestY, z)
      }
    }
    for (let y = 0; y < size; y++) {
      const aRow = A[y], paRow = pA[y], bOff = y * size
      for (let x = 0; x < size; x++) {
        if (!aRow[x] || paRow[x]) continue
        let bestZ = -1, bestCost = 1e9
        const cOff = x * size
        for (let z = 0; z < size; z++) {
          const cb = dB[bOff + z], cc = dC[cOff + z]
          const mx = cb > cc ? cb : cc
          if (mx <= cap) {
            const cost = mx * 3 + cb + cc
            if (cost < bestCost) { bestCost = cost; bestZ = z }
          }
        }
        if (bestZ >= 0) addVoxel(x, y, bestZ)
      }
    }
    for (let y = 0; y < size; y++) {
      const bRow = B[y], pbRow = pB[y], aOff = y * size
      for (let z = 0; z < size; z++) {
        if (!bRow[z] || pbRow[z]) continue
        let bestX = -1, bestCost = 1e9
        for (let x = 0; x < size; x++) {
          const ca = dA[aOff + x], cc = dC[x * size + z]
          const mx = ca > cc ? ca : cc
          if (mx <= cap) {
            const cost = mx * 3 + ca + cc
            if (cost < bestCost) { bestCost = cost; bestX = x }
          }
        }
        if (bestX >= 0) addVoxel(bestX, y, z)
      }
    }
  }

  if (!added.length) return
  const random = randomSequence(seed ^ 0x9e3779b9)
  const canRepBox = (x, y, z, w, h, d) => {
    if (x < 0 || y < 0 || z < 0 || x + w > size || y + h > size || z + d > size) return false
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) {
      const base = (j * size + i) * size
      for (let k = z; k < z + d; k++) if (!repOcc[base + k]) return false
    }
    return true
  }
  for (const [sx, sy, sz] of added) {
    if (!repOcc[(sy * size + sx) * size + sz]) continue
    let x = sx, y = sy, z = sz, w = 1, h = 1, d = 1
    let grew = true
    while (grew) {
      grew = false
      if (w < 6) {
        if (canRepBox(x, y, z, w + 1, h, d)) { w++; grew = true }
        else if (canRepBox(x - 1, y, z, w + 1, h, d)) { x--; w++; grew = true }
      }
      if (h < 6) {
        if (canRepBox(x, y, z, w, h + 1, d)) { h++; grew = true }
        else if (canRepBox(x, y - 1, z, w, h + 1, d)) { y--; h++; grew = true }
      }
      if (d < 6) {
        if (canRepBox(x, y, z, w, h, d + 1)) { d++; grew = true }
        else if (canRepBox(x, y, z - 1, w, h, d + 1)) { z--; d++; grew = true }
      }
    }
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) {
      const base = (j * size + i) * size
      repOcc.fill(0, base + z, base + z + d)
    }
    blocks.push({ x, y, z, w, h, d, tone: random() })
  }
}

// 正交 90° 三面纯刚体优化求解器（全 120×120 清晰分辨率 + 连续面内姿态优化 + 极窄贴边补全）：
// 在三个正交投影轴上同时搜索轴分配、连续面内滚转角（配合观测矩阵 rotZ 保持墙面投影绝对正立）、
// 等比缩放与无裁切平移，优先保住完整外形轮廓（如太阳八道光芒、月牙尖角、汉字笔锋），
// 再在 120×120 全分辨率下雕出纯静态正交块体。
export function buildTriOptimized(grids, { seed = 2026, maxBleed = 2.6 } = {}) {
  const allBounds = grids.map(maskBounds)
  const rbCache = [new Map(), new Map(), new Map()]
  const getRB = (gi, deg) => {
    const key = ((deg % 360) + 360) % 360
    let rb = rbCache[gi].get(key)
    if (!rb) {
      rb = rotatedBounds(grids[gi], allBounds[gi], key)
      rbCache[gi].set(key, rb)
    }
    return rb
  }

  const perms = [[0, 1, 2], [0, 2, 1], [1, 2, 0]]
  const coarseAngles = [0, 22.5, 45, 67.5, 90, 112.5, 135, 157.5, 180, 202.5, 225, 247.5, 270, 292.5, 315, 337.5]
  const scaleVals = [0.64, 0.70, 0.76, 0.82, 0.88, 0.94, 1.0]
  const shiftVals = [-1, -0.5, 0, 0.5, 1]
  const cardinalBonus = (a0, a1, a2) => (a0 % 90 === 0 && a1 % 90 === 0 && a2 % 90 === 0) ? 0.006 : 0

  const pre = grids.map((g, gi) => coarseAngles.map(a => ({
    a,
    bits: placeRotatedBits(g, getRB(gi, a), 0.92, 0, 0)
  })))

  let best = { score: -1, perm: [0, 1, 2], st: null }

  for (const perm of perms) {
    const p0 = pre[perm[0]], p1 = pre[perm[1]], p2 = pre[perm[2]]
    const top = []
    let bestCard = { sc: -1, ang: [0, 0, 0] }

    // 1. 32 位位掩码毫秒级全空间粗筛（同时保留最优 90° 正交姿态与前 4 组连续姿态）
    for (let i = 0; i < 16; i++) {
      const m0 = p0[i].bits, c0 = p0[i].a % 90 === 0
      for (let j = 0; j < 16; j++) {
        const m1 = p1[j].bits, c01 = c0 && (p1[j].a % 90 === 0)
        for (let k = 0; k < 16; k++) {
          const isCard = c01 && (p2[k].a % 90 === 0)
          const sc = evalOrthoBits(m0, m1, p2[k].bits) + (isCard ? 0.006 : 0)
          if (isCard && sc > bestCard.sc) bestCard = { sc, ang: [p0[i].a, p1[j].a, p2[k].a] }
          if (top.length < 4 || sc > top[top.length - 1].sc) {
            top.push({ sc, ang: [p0[i].a, p1[j].a, p2[k].a] })
            top.sort((x, y) => y.sc - x.sc)
            if (top.length > 4) top.length = 4
          }
        }
      }
    }
    if (!top.some(t => t.ang[0] === bestCard.ang[0] && t.ang[1] === bestCard.ang[1] && t.ang[2] === bestCard.ang[2])) {
      top.push(bestCard)
    }

    // 2. 对候选姿态做两轮坐标上升（缩放、无裁切平移与 ±11.25° 细调）
    for (const cand of top) {
      const st = {
        a0: cand.ang[0], a1: cand.ang[1], a2: cand.ang[2],
        s0: 0.92, s1: 0.92, s2: 0.92,
        x0: 0, y0: 0, x1: 0, y1: 0, x2: 0, y2: 0
      }
      const memo = new Map()
      const getBits = slot => {
        const gi = perm[slot]
        const a = st['a' + slot], s = st['s' + slot], x = st['x' + slot], y = st['y' + slot]
        const k = `${slot},${a},${s},${x},${y}`
        let v = memo.get(k)
        if (!v) {
          v = placeRotatedBits(grids[gi], getRB(gi, a), s, x, y)
          memo.set(k, v)
        }
        return v
      }
      const evalSt = () => evalOrthoBits(getBits(0), getBits(1), getBits(2)) + cardinalBonus(st.a0, st.a1, st.a2)
      let sc = evalSt()
      const fineAngles = a => [a - 11.25, a - 5.625, a, a + 5.625, a + 11.25].map(v => ((v % 360) + 360) % 360)
      for (let round = 0; round < 2; round++) {
        const paramKeys = [
          ['s0', scaleVals], ['s1', scaleVals], ['s2', scaleVals],
          ['x0', shiftVals], ['y0', shiftVals],
          ['x1', shiftVals], ['y1', shiftVals],
          ['x2', shiftVals], ['y2', shiftVals],
          ['a0', fineAngles(st.a0)], ['a1', fineAngles(st.a1)], ['a2', fineAngles(st.a2)]
        ]
        for (const [key, vals] of paramKeys) {
          let curBest = st[key]
          for (const v of vals) {
            if (v === curBest) continue
            st[key] = v
            const nsc = evalSt()
            if (nsc > sc) { sc = nsc; curBest = v }
          }
          st[key] = curBest
        }
      }
      if (sc > best.score) best = { score: sc, perm, st: { ...st } }
    }
  }

  // 3. 在 120×120 全分辨率下雕出零溢影核心块体，并在必要时进行极窄贴边补全
  const { perm, st } = best
  const flatA = placeRotatedFlat(grids[perm[0]], getRB(perm[0], st.a0), size, st.s0, st.x0, st.y0)
  const flatB = placeRotatedFlat(grids[perm[1]], getRB(perm[1], st.a1), size, st.s1, st.x1, st.y1)
  const flatC = placeRotatedFlat(grids[perm[2]], getRB(perm[2], st.a2), size, st.s2, st.x2, st.y2)
  const A = flatToRows(flatA, size)
  const B = flatToRows(flatB, size)
  const C = flatToRows(flatC, size)
  const blocks = buildTri([A, B, C], { seed })

  const pA = Array.from({ length: size }, () => new Uint8Array(size))
  const pB = Array.from({ length: size }, () => new Uint8Array(size))
  const pC = Array.from({ length: size }, () => new Uint8Array(size))
  for (const b of blocks) {
    for (let j = b.y; j < b.y + b.h; j++) {
      pA[j].fill(1, b.x, b.x + b.w)
      pB[j].fill(1, b.z, b.z + b.d)
    }
    for (let i = b.x; i < b.x + b.w; i++) pC[i].fill(1, b.z, b.z + b.d)
  }

  const metricsOf = (tgt, act) => {
    let hit = 0, tot = 0, fp = 0
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      if (tgt[y][x]) { tot++; if (act[y][x]) hit++ }
      else if (act[y][x]) fp++
    }
    return { recall: tot ? hit / tot : 0, precision: (hit + fp) ? hit / (hit + fp) : 1 }
  }

  let m0 = metricsOf(A, pA), m1 = metricsOf(B, pB), m2 = metricsOf(C, pC)
  if (maxBleed > 0 && Math.min(m0.recall, m1.recall, m2.recall) < 0.992) {
    repairTriMissing(A, B, C, flatA, flatB, flatC, pA, pB, pC, blocks, { seed, maxBleed })
    m0 = metricsOf(A, pA); m1 = metricsOf(B, pB); m2 = metricsOf(C, pC)
  }

  const slotRecalls = [m0.recall, m1.recall, m2.recall]
  const slotPrecisions = [m0.precision, m1.precision, m2.precision]
  const slotAngles = [st.a0, st.a1, st.a2]
  const baseMats = [rotY(0), rotY(90), mul3(rotX(90), rotY(90))]
  const slotMats = baseMats.map((m, i) => slotAngles[i] ? mul3(rotZ(slotAngles[i]), m) : m)

  const mats = new Array(3)
  const recalls = new Array(3)
  const precisions = new Array(3)
  perm.forEach((origIdx, slot) => {
    mats[origIdx] = slotMats[slot]
    recalls[origIdx] = slotRecalls[slot]
    precisions[origIdx] = slotPrecisions[slot]
  })
  return { blocks, mats, recalls, precisions }
}

// 尝试将两幅高宽不同的图案等比缩放到相同竖直高度区间，使两者行覆盖精确一致（如 🐈🐟、🦋梦）。
function tryAlignDualHeight(A, B) {
  const bA = maskBounds(A), bB = maskBounds(B)
  const targetH = Math.min(bA.h, bB.h)
  if (targetH < 18) return null
  const rescale = (grid, b) => {
    const sc = targetH / b.h
    const nw = Math.max(8, Math.min(size - 8, Math.round(b.w * sc)))
    const nh = targetH
    const ox = Math.round((size - nw) / 2)
    const oy = Math.round((size - nh) / 2)
    const out = Array.from({ length: size }, () => new Uint8Array(size))
    for (let y = 0; y < nh; y++) {
      const sy = Math.min(b.maxY, b.minY + Math.floor((y + 0.5) * b.h / nh))
      for (let x = 0; x < nw; x++) {
        const sx = Math.min(b.maxX, b.minX + Math.floor((x + 0.5) * b.w / nw))
        if (grid[sy][sx]) out[oy + y][ox + x] = 1
      }
    }
    return out
  }
  const nA = rescale(A, bA), nB = rescale(B, bB)
  return rowCompat(nA, nB) ? [nA, nB] : null
}

// 根据用户输入（2–4 个字符或图案）实时构建 100% 纯刚体光影雕塑。
export function createCustomWork(chars, silhouettes, { glazeId = 'celadon' } = {}) {
  if (chars.length < 2 || chars.length > 4 || chars.length !== silhouettes.length) {
    throw Error('纯刚体自定义支持 2 至 4 个字符')
  }
  for (const g of silhouettes) {
    if (!g.some(row => row.includes(1))) throw Error('输入字形为空，请更换字符')
  }
  const n = chars.length
  const seed = chars.reduce((acc, ch, i) => (acc * 131 + ch.codePointAt(0) * (i + 7)) >>> 0, 2026)
  let blocks, mats

  if (n === 2) {
    const [A, B] = silhouettes
    const opts = { seed, minW: 5, spanW: 12, minH: 4, spanH: 15, connected: true }
    if (rowCompat(A, B)) {
      blocks = buildDualConnected([A, B], opts)
      mats = [rotY(0), rotY(90)]
    } else if (colRowCompat(A, B)) {
      blocks = buildDualPitch([A, B], opts)
      mats = [rotY(0), mul3(rotX(90), rotY(90))]
    } else if (rowColCompat(A, B)) {
      blocks = buildDualRoll([A, B], opts)
      mats = [rotY(0), mul3(rotZ(-90), rotY(90))]
    } else {
      const aligned = tryAlignDualHeight(A, B)
      if (aligned) {
        blocks = buildDualConnected(aligned, opts)
        mats = [rotY(0), rotY(90)]
      } else {
        mats = SO3_VIEWSETS[2]
        blocks = buildRigidSO3(silhouettes, mats, { seed, maxHalo: 1.0 }).pieces
      }
    }
  } else if (n === 3) {
    // 优先采用全分辨率 90° 正交三面零溢影对齐优化（彻底避免 70.5° 斜角互相咬缺与锯齿）
    const tri = buildTriOptimized(silhouettes, { seed })
    if (Math.min(...tri.recalls) >= 0.72) {
      blocks = tri.blocks
      mats = tri.mats
    } else {
      mats = SO3_VIEWSETS[3]
      blocks = buildRigidSO3(silhouettes, mats, { seed, maxHalo: 1.15 }).pieces
    }
  } else {
    mats = SO3_VIEWSETS[4]
    blocks = buildRigidSO3(silhouettes, mats, { seed, maxHalo: 1.2 }).pieces
  }

  const theme = GLAZE_PRESETS.find(g => g.id === glazeId) || GLAZE_PRESETS[0]
  return {
    id: 'custom',
    title: chars.join(''),
    craft: theme.name + ' ' + COUNT_LABEL[n],
    mode: 'so3',
    rigid: true,
    maxDegrees: (n - 1) * 90,
    stops: makeStops(chars, mats),
    silhouettes,
    blocks,
    theme
  }
}

export function isPictographic(ch) {
  return /\p{Extended_Pictographic}/u.test(ch) || ch.includes('\uFE0F') || ch.includes('\u200D')
}

// 将彩色图像/Emoji 的 RGBA 像素转为 120×120 二值投影矩阵：
// - silhouette（剪影）：保留外轮廓剪影，适合蝴蝶、猫、月亮、树等辨识度高的外形
// - woodcut（版画）：提取外描边 + 局部自适应暗部五官/纹理，适合笑脸、熊猫、墨镜脸、花朵及人像照片
// - auto（自动）：根据图形实心度与内部暗部特征占比自动切换
export function imageRgbaToGrid(data, nw, nh, style = 'auto') {
  const N = size * size
  const mask = new Uint8Array(N)
  const lum = new Float32Array(N)
  const insideLums = []

  for (let i = 0; i < N; i++) {
    const a = data[i * 4 + 3]
    if (a >= 96) {
      mask[i] = 1
      const y = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]
      lum[i] = y
      insideLums.push(y)
    }
  }
  if (!insideLums.length) return null

  insideLums.sort((a, b) => a - b)
  const p78 = insideLums[Math.min(insideLums.length - 1, Math.floor(insideLums.length * 0.78))]
  const p05 = insideLums[Math.floor(insideLums.length * 0.05)]

  let darkCount = 0
  for (let i = 0; i < insideLums.length; i++) {
    if (insideLums[i] < p78 - 46) darkCount++
  }
  const fillRatio = insideLums.length / Math.max(1, nw * nh)
  const darkRatio = darkCount / insideLums.length

  const useWoodcut = style === 'woodcut' || (
    style === 'auto' &&
    fillRatio > 0.58 &&
    darkRatio > 0.04 &&
    darkRatio < 0.68 &&
    (p78 - p05) > 45
  )

  if (!useWoodcut) {
    return Array.from({ length: size }, (_, y) => mask.slice(y * size, (y + 1) * size))
  }

  // 1. 计算外轮廓 4px 描边（确保圆形脸庞/花瓣具有清晰完整的结构边框）
  const border = new Uint8Array(N)
  const br = 3
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const idx = y * size + x
    if (!mask[idx]) continue
    let nearEdge = false
    for (let dy = -br; dy <= br && !nearEdge; dy++) {
      const ny = y + dy
      if (ny < 0 || ny >= size) { nearEdge = true; break }
      for (let dx = -br; dx <= br; dx++) {
        if (dx * dx + dy * dy > 10) continue
        const nx = x + dx
        if (nx < 0 || nx >= size || !mask[ny * size + nx]) { nearEdge = true; break }
      }
    }
    if (nearEdge) border[idx] = 1
  }

  // 2. 用积分图快速计算 17×17 局部亮度均值，提取眼睛、嘴、墨镜、花蕊等暗部五官
  const W1 = size + 1
  const sumLum = new Float64Array(W1 * W1)
  const sumCnt = new Int32Array(W1 * W1)
  for (let y = 0; y < size; y++) {
    let rl = 0, rc = 0
    for (let x = 0; x < size; x++) {
      const idx = y * size + x
      if (mask[idx]) { rl += lum[idx]; rc++ }
      const p = (y + 1) * W1 + (x + 1)
      sumLum[p] = sumLum[p - W1] + rl
      sumCnt[p] = sumCnt[p - W1] + rc
    }
  }

  const raw = new Uint8Array(N)
  const R = 8
  const globalCut = Math.min(p78 - 54, 138)
  for (let y = 0; y < size; y++) {
    const y0 = Math.max(0, y - R), y1 = Math.min(size, y + R + 1)
    for (let x = 0; x < size; x++) {
      const idx = y * size + x
      if (!mask[idx]) continue
      if (border[idx]) { raw[idx] = 1; continue }
      const x0 = Math.max(0, x - R), x1 = Math.min(size, x + R + 1)
      const cnt = sumCnt[y1 * W1 + x1] - sumCnt[y0 * W1 + x1] - sumCnt[y1 * W1 + x0] + sumCnt[y0 * W1 + x0]
      const lSum = sumLum[y1 * W1 + x1] - sumLum[y0 * W1 + x1] - sumLum[y1 * W1 + x0] + sumLum[y0 * W1 + x0]
      const localMean = cnt > 0 ? lSum / cnt : p78
      if (lum[idx] < globalCut || (localMean - lum[idx] > 26 && lum[idx] < p78 - 18)) {
        raw[idx] = 1
      }
    }
  }

  // 3. 轻度 3×3 去噪与针孔修补，让版画阴影边缘干净利落
  const clean = new Uint8Array(N)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const idx = y * size + x
    if (!mask[idx]) continue
    if (border[idx]) { clean[idx] = 1; continue }
    let nHit = 0
    for (let dy = -1; dy <= 1; dy++) {
      const ny = y + dy
      if (ny < 0 || ny >= size) continue
      for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx
        if (nx >= 0 && nx < size && raw[ny * size + nx]) nHit++
      }
    }
    clean[idx] = raw[idx] ? (nHit >= 3 ? 1 : 0) : (nHit >= 7 ? 1 : 0)
  }

  // 若自动版画提取后内部几乎没有五官/纹理特征（如太阳等仅带边缘渐变的实心图标），
  // 退回剪影，避免把实心图标掏空成极细空心圈导致三面交集严重咬缺。
  if (style === 'auto') {
    let interiorMask = 0, interiorClean = 0
    for (let i = 0; i < N; i++) {
      if (mask[i] && !border[i]) {
        interiorMask++
        if (clean[i]) interiorClean++
      }
    }
    if (interiorMask > 0 && interiorClean / interiorMask < 0.045) {
      return Array.from({ length: size }, (_, y) => mask.slice(y * size, (y + 1) * size))
    }
  }

  return Array.from({ length: size }, (_, y) => clean.slice(y * size, (y + 1) * size))
}

// 浏览器端将任意单个字符或 Emoji 栅格化为 120×120 二值字形/剪影矩阵。
export function rasterTextGlyph(ch, { style = 'auto' } = {}) {
  const emoji = isPictographic(ch)
  const scratch = document.createElement('canvas')
  const raw = 256
  scratch.width = scratch.height = raw
  const ctx = scratch.getContext('2d', { willReadFrequently: true })
  ctx.fillStyle = '#000'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = emoji
    ? '184px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif'
    : '900 184px "Songti SC", "STSong", "Noto Serif CJK SC", "Source Han Serif SC", SimSun, Georgia, serif'
  ctx.fillText(ch, raw / 2, raw / 2 + (emoji ? 8 : 4))

  const img = ctx.getImageData(0, 0, raw, raw).data
  let minX = raw, minY = raw, maxX = -1, maxY = -1
  let colorful = false
  const alphaGate = emoji ? 48 : 80
  for (let y = 0; y < raw; y++) {
    for (let x = 0; x < raw; x++) {
      const o = (y * raw + x) * 4
      if (img[o + 3] > alphaGate) {
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
        if (!colorful && (Math.abs(img[o] - img[o + 1]) > 18 || Math.abs(img[o + 1] - img[o + 2]) > 18)) {
          colorful = true
        }
      }
    }
  }
  if (maxX < minX || maxY < minY) return null

  const cw = maxX - minX + 1, chH = maxY - minY + 1
  const pad = 7, target = size - pad * 2
  let nw, nh
  if (emoji || colorful) {
    // 图案/Emoji 严格保持原始纵横比，避免人脸或图形变形
    const scale = target / Math.max(cw, chH)
    nw = Math.max(18, Math.round(cw * scale))
    nh = Math.max(18, Math.round(chH * scale))
  } else if (cw > chH * 1.65) {
    nw = target
    nh = Math.max(18, Math.round(target * chH / cw))
  } else if (chH > cw * 1.65) {
    nh = target
    nw = Math.max(22, Math.round(target * cw / chH))
  } else {
    nw = target
    nh = target
  }

  const out = document.createElement('canvas')
  out.width = out.height = size
  const octx = out.getContext('2d', { willReadFrequently: true })
  octx.imageSmoothingEnabled = true
  octx.drawImage(
    scratch,
    minX, minY, cw, chH,
    Math.round((size - nw) / 2), Math.round((size - nh) / 2), nw, nh
  )
  const data = octx.getImageData(0, 0, size, size).data
  if (emoji || colorful) {
    return imageRgbaToGrid(data, nw, nh, style)
  }
  const grid = Array.from({ length: size }, (_, y) => {
    const row = new Uint8Array(size)
    for (let x = 0; x < size; x++) {
      if (data[(y * size + x) * 4 + 3] >= 90) row[x] = 1
    }
    return row
  })
  return grid.some(row => row.includes(1)) ? grid : null
}

const DUAL_MATS = [rotY(0), rotY(90)]
const TRI_ORTHO_MATS = [rotY(0), rotY(90), mul3(rotX(90), rotY(90))]

const SPECS = [
  {
    id: 'shanshui',
    title: '山水',
    craft: '青灰叠石',
    mode: 'dual',
    connected: true,
    maxDegrees: 90,
    labels: ['山', '水'],
    mats: DUAL_MATS,
    glyphKeys: ['山', '水'],
    buildOpts: { seed: 852, minW: 5, spanW: 14, minH: 4, spanH: 18, axisPref: 'xz', ribMode: 2 },
    theme: GLAZE_PRESETS[0]
  },
  {
    id: 'fengyue',
    title: '风月',
    craft: '苍苔竖简',
    mode: 'dual',
    connected: true,
    maxDegrees: 90,
    labels: ['风', '月'],
    mats: DUAL_MATS,
    glyphKeys: ['风', '月'],
    buildOpts: { seed: 1423, minW: 3, spanW: 6, minH: 10, spanH: 22, axisPref: 'y', ribMode: 1 },
    theme: GLAZE_PRESETS[1]
  },
  {
    id: 'linyu',
    title: '林雨',
    craft: '雾岚云层',
    mode: 'dual',
    connected: true,
    maxDegrees: 90,
    labels: ['林', '雨'],
    mats: DUAL_MATS,
    glyphKeys: ['林', '雨'],
    buildOpts: { seed: 2917, minW: 7, spanW: 13, minH: 3, spanH: 6, axisPref: 'xz', ribMode: 1 },
    theme: GLAZE_PRESETS[2]
  },
  {
    id: 'chunqiu',
    title: '春秋',
    craft: '素陶裁玉',
    mode: 'dual',
    connected: true,
    maxDegrees: 90,
    labels: ['春', '秋'],
    mats: DUAL_MATS,
    glyphKeys: ['春', '秋'],
    buildOpts: { seed: 3671, minW: 5, spanW: 10, minH: 5, spanH: 12, axisPref: 'xz', ribMode: 1 },
    theme: GLAZE_PRESETS[3]
  },
  {
    id: 'riyueming',
    title: '日月明',
    craft: '月白三面',
    mode: 'tri',
    connected: true,
    maxDegrees: 180,
    labels: ['日', '月', '明'],
    mats: TRI_ORTHO_MATS,
    glyphKeys: ['日_tri', '月_tri', '明_tri'],
    buildOpts: { seed: 4201, connected: true },
    theme: GLAZE_PRESETS[4]
  }
]

const cache = new Map()
function materialize(spec) {
  let built = cache.get(spec.id)
  if (!built) {
    const silhouettes = spec.glyphKeys.map(k => raster(GLYPHS[k]))
    const blocks = spec.mode === 'tri'
      ? buildTri(silhouettes, spec.buildOpts)
      : (spec.connected ? buildDualConnected(silhouettes, spec.buildOpts) : buildDual(silhouettes, spec.buildOpts))
    built = {
      ...spec,
      rigid: true,
      stops: makeStops(spec.labels, spec.mats),
      silhouettes,
      blocks
    }
    cache.set(spec.id, built)
  }
  return built
}

export const works = SPECS.map(spec => ({
  ...spec,
  rigid: true,
  stops: makeStops(spec.labels, spec.mats),
  get silhouettes() { return materialize(spec).silhouettes },
  get blocks() { return materialize(spec).blocks }
}))

export function getWork(id) {
  const spec = SPECS.find(w => w.id === id) || SPECS[0]
  return materialize(spec)
}

// 兼容默认导出（山水）
const defaultWork = getWork('shanshui')
export const silhouettes = defaultWork.silhouettes
export const blocks = defaultWork.blocks

// 沿作品巡游轨（0 .. maxDegrees）做分段球面线性插值（SLERP），返回对应单位四元数。
export function tourQuat(work, degrees) {
  const clamped = Math.max(0, Math.min(work.maxDegrees, degrees))
  const segCount = work.stops.length - 1
  if (segCount <= 0) return work.stops[0].q
  const segIdx = Math.min(segCount - 1, Math.floor(clamped / 90))
  const t = Math.max(0, Math.min(1, (clamped - segIdx * 90) / 90))
  return slerpQuat(work.stops[segIdx].q, work.stops[segIdx + 1].q, t)
}

// 保留双面水平旋转一维阴影公式以兼容测试与调用。
export function projectShadow({ x, z, w, d }, angle) {
  const c = Math.cos(angle), s = Math.sin(angle)
  const center = (x + (w - size) / 2) * c + (z + (d - size) / 2) * s
  const extent = (Math.abs(c) * w + Math.abs(s) * d) / 2
  return { left: center - extent, right: center + extent }
}

// 兼容正交阶段矩形投影接口
export function projectShadowRect({ x, y, z, w, h, d }, degrees, mode = 'tri') {
  if (mode !== 'tri' || degrees <= 90) {
    const { left, right } = projectShadow({ x, z, w, d }, degrees * Math.PI / 180)
    const top = y - size / 2
    return { left, right, top, bottom: top + h }
  }
  const p = (degrees - 90) * Math.PI / 180
  const cp = Math.cos(p), sp = Math.sin(p)
  const cx = x + (w - size) / 2
  const cy = y + (h - size) / 2
  const cz = z + (d - size) / 2
  const vCenter = sp * cx + cp * cy
  const vExtent = (Math.abs(sp) * w + Math.abs(cp) * h) / 2
  return {
    left: cz - d / 2,
    right: cz + d / 2,
    top: vCenter - vExtent,
    bottom: vCenter + vExtent
  }
}

// 任意 SO(3) 3×3 旋转矩阵 M 下，轴对齐长方体的精确平行光凸包投影（六顶点中心对称带形多边形 Zonogon）。
// 写入调用方复用的 12 元素 Float64Array（6 个 (u, v) 顶点），零 GC 分配。
export function projectBoxZonogon(b, M, out = new Float64Array(12)) {
  const cx = b.x + (b.w - size) * 0.5
  const cy = b.y + (b.h - size) * 0.5
  const cz = b.z + (b.d - size) * 0.5
  const u0 = M[0] * cx + M[1] * cy + M[2] * cz
  const v0 = M[3] * cx + M[4] * cy + M[5] * cz

  let e0x = M[0] * b.w * 0.5, e0y = M[3] * b.w * 0.5
  let e1x = M[1] * b.h * 0.5, e1y = M[4] * b.h * 0.5
  let e2x = M[2] * b.d * 0.5, e2y = M[5] * b.d * 0.5

  if (e0y < 0 || (e0y === 0 && e0x < 0)) { e0x = -e0x; e0y = -e0y }
  if (e1y < 0 || (e1y === 0 && e1x < 0)) { e1x = -e1x; e1y = -e1y }
  if (e2y < 0 || (e2y === 0 && e2x < 0)) { e2x = -e2x; e2y = -e2y }

  let a0 = (e0x === 0 && e0y === 0) ? -1 : Math.atan2(e0y, e0x)
  let a1 = (e1x === 0 && e1y === 0) ? -1 : Math.atan2(e1y, e1x)
  let a2 = (e2x === 0 && e2y === 0) ? -1 : Math.atan2(e2y, e2x)

  if (a0 > a1) { [a0, a1] = [a1, a0]; [e0x, e1x] = [e1x, e0x]; [e0y, e1y] = [e1y, e0y] }
  if (a1 > a2) { [a1, a2] = [a2, a1]; [e1x, e2x] = [e2x, e1x]; [e1y, e2y] = [e2y, e1y] }
  if (a0 > a1) { [a0, a1] = [a1, a0]; [e0x, e1x] = [e1x, e0x]; [e0y, e1y] = [e1y, e0y] }

  const x0 = u0 - e0x - e1x - e2x, y0 = v0 - e0y - e1y - e2y
  const x1 = x0 + 2 * e0x, y1 = y0 + 2 * e0y
  const x2 = x1 + 2 * e1x, y2 = y1 + 2 * e1y
  const x3 = x2 + 2 * e2x, y3 = y2 + 2 * e2y
  const x4 = x3 - 2 * e0x, y4 = y3 - 2 * e0y
  const x5 = x4 - 2 * e1x, y5 = y4 - 2 * e1y

  out[0] = x0; out[1] = y0
  out[2] = x1; out[3] = y1
  out[4] = x2; out[5] = y2
  out[6] = x3; out[7] = y3
  out[8] = x4; out[9] = y4
  out[10] = x5; out[11] = y5
  return out
}
