import { createCustomWork } from './sculpture.mjs'

// 保留双面行匹配、三面正交优化与 SO(3) 回退的原求解器。
// 画布栅格化在主线程完成，耗时的体素搜索不阻塞相机。
self.onmessage = ({ data: { labels, grids, glazeId } }) => {
  try {
    const work = createCustomWork(labels, grids, { glazeId })
    if (!work.blocks.length) throw new Error('轮廓之间没有共同体积。请画粗一些，或减少投影面。')
    self.postMessage({ work })
  } catch (error) {
    self.postMessage({ message: error.message || '求解失败，请尝试更连贯的轮廓。' })
  }
}
