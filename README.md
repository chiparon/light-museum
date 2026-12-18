# 光影博物馆 · 山水与鲲鹏

用 Three.js 在同一个三维展馆里体验两种逆向成像方法。山水展厅通过旋转刚体雕塑切换投影，鲲鹏展厅通过水波演化在不同时刻形成焦散图案。

## 本地运行

安装 Node.js 22 后，在仓库根目录执行

    npm ci
    npm run dev

打开终端显示的本地地址。用顶部导航切换展厅，按 M 自由漫游，WASD 移动，E 打开展台，Esc 退出。

## 构建与测试

    npm run build
    npm run preview
    node --test tests/navigation.mjs

浏览器交互测试需要 Python、Playwright 和 Chromium。先完成构建，再运行以下命令。测试截图写入 evidence/controls。

    python -m pip install playwright
    python -m playwright install chromium
    python tests/interaction.py

[答辩讲稿](答辩PPT/答辩讲稿.md) · [答辩幻灯片](答辩PPT/光影博物馆-答辩PPT.pptx)
