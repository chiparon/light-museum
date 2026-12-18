"""在 light-museum 执行 npm run build 后运行 python tests/interaction.py。需要 Python Playwright 和 Chromium。"""
import math
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright


ROOT = Path(__file__).resolve().parents[1]
EVIDENCE = ROOT / "evidence" / "controls"


def check(page, url):
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
    page.on("requestfailed", lambda req: errors.append(req.url))
    page.goto(url)
    page.wait_for_function("window.__MUSEUM__?.kunpeng.getState().ready")

    def read(expr):
        return page.evaluate("window.__MUSEUM__." + expr)

    def settled():
        page.wait_for_function("!window.__MUSEUM__.navigation.transitioning")

    def goto(view):
        page.click(f'[data-view="{view}"]')
        settled()
        assert not page.locator(".exhibit-drawer:visible, .bottom-bar:visible").count()

    def capture(name):
        page.screenshot(path=EVIDENCE / f"{name}.png", animations="disabled")

    def station_click(drawer):
        point = read("getStationScreenPos()")
        page.mouse.move(**point)
        assert page.locator("#museum-canvas").evaluate("el => el.style.cursor") == "pointer"
        page.mouse.click(**point)
        page.wait_for_selector(drawer)
        settled()

    def at_pose(pose):
        actual = read("navigation.pose")
        for key in ("position", "direction"):
            assert math.dist(pose[key], actual[key]) < 1e-6, (pose, actual)

    def locked():
        page.wait_for_function("document.pointerLockElement?.id === 'museum-canvas'")
        settled()

    def escape():
        page.keyboard.press("Escape")
        page.wait_for_function("!document.pointerLockElement && !window.__MUSEUM__.navigation.editing")
        settled()

    def frames(count=12):
        page.evaluate("""n => new Promise(resolve => {
            function tick() { if (--n <= 0) resolve(); else requestAnimationFrame(tick) }
            requestAnimationFrame(tick)
        })""", count)

    def check_playback(button, gap):
        # 独立用浏览器帧时钟对照仿真读数。即使跳过了目标帧，也不能在目标点改变时基。
        page.click(button)
        samples = page.evaluate("""() => new Promise(resolve => {
            const data = []
            function tick(now) {
                const st = window.__MUSEUM__.kunpeng.getState()
                data.push([now, st.time])
                if (st.playing && now - data[0][0] < 7000) requestAnimationFrame(tick)
                else resolve(data)
            }
            requestAnimationFrame(tick)
        })""")
        assert samples[-1][1] == 3000 and samples[0][1] < 1000, samples
        offsets = [now - t for now, t in samples if 0 < t < 3000]
        assert max(offsets) - min(offsets) < 6, samples
        for anchor in [1000, 1000 + gap]:
            i = next(i for i, (_, t) in enumerate(samples) if t >= anchor)
            assert samples[i - 1][1] < anchor <= samples[i][1] < samples[i + 1][1]
        print(f"OK  1x continuous playback, gap {gap} ms, {len(samples)} frames, "
              f"clock spread {max(offsets) - min(offsets):.1f} ms")

    # 记录实际渲染的逐帧相机位置和方向，覆盖操作接管、导览、环绕和编辑器进出。
    page.evaluate("""() => {
        window.cameraFrames = []
        let mouseDistance = 0, last = null
        document.addEventListener("mousemove", e => {
            if (window.__MUSEUM__.navigation.looking)
                mouseDistance += Math.hypot(e.movementX, e.movementY)
        })
        // 导览拖动使用 PointerEvent 的亚像素坐标，mousemove 会对位移取整。
        document.addEventListener("pointerdown", e => { last = e })
        document.addEventListener("pointermove", e => {
            const nav = window.__MUSEUM__.navigation
            if (last && e.buttons === 1 && !nav.looking && !nav.editing)
                mouseDistance += Math.hypot(e.clientX - last.clientX, e.clientY - last.clientY)
            last = e
        })
        function tick() {
            cameraFrames.push({...window.__MUSEUM__.navigation.pose, mouseDistance})
            mouseDistance = 0
            requestAnimationFrame(tick)
        }
        tick()
    }""")
    capture("00-lobby")
    start = read("navigation.pose")
    page.mouse.move(200, 180)
    page.mouse.down()
    page.mouse.move(1250, 780, steps=14)
    page.mouse.up()
    frames()
    assert read("navigation.pose.position") == start["position"]
    assert math.dist(read("navigation.pose.direction"), start["direction"]) > .2
    goto("overview")
    at_pose(start)

    # 在门洞前更改目的地，再用 M 在运镜途中接管，不应有残余位移。
    page.click('[data-view="shanshui"]')
    page.wait_for_function("window.__MUSEUM__.navigation.pose.position[0] < -2")
    page.click('[data-view="kunpeng"]')
    page.wait_for_function("window.__MUSEUM__.navigation.pose.position[0] > 2")
    page.keyboard.press("m")
    locked()
    taken = read("navigation.pose")
    frames(6)
    at_pose(taken)
    escape()
    at_pose(taken)
    goto("overview")

    # 一次快速斜移与多次慢移应在最后一笔位移到达的首帧落在同一角度，停手无漂移。
    page.mouse.click(720, 450)
    locked()
    for samples in [1, 6, 30]:
        page.mouse.move(960, 570, steps=samples)
        frames(1)
        moved = read("navigation.pose")
        x, y, z = moved["direction"]
        assert abs(math.atan2(x, -z) - 240 * .0026) < 1e-6
        assert abs(math.asin(y) + math.atan2(.3, 9.55) + 120 * .0026) < 1e-6
        frames(6)
        at_pose(moved)
        page.mouse.move(720, 450, steps=samples)
        frames(1)
        at_pose(start)
    print("OK  Constant mouse gain on first frame, 1/6/30 samples, no drift after stop or reversal")

    # 同样的纵向行程应对应相同的俯仰角，包括斜着移动及触顶后立即反向。
    def pitch():
        return math.asin(read("navigation.pose.direction[1]"))

    start_angle = pitch()
    for x, y, delta in [(720, 340, 110), (1000, 230, 220), (1000, 340, 110)]:
        page.mouse.move(x, y)
        frames(1)
        assert abs(pitch() - start_angle - delta * .0026) < 1e-6
    for y in [0, -180]:
        page.mouse.move(1000, y)
    frames(1)
    limit = math.pi / 2 - .05
    assert abs(pitch() - limit) < 1e-6
    page.mouse.move(1000, -320)
    page.mouse.move(1000, -300)
    frames(3)
    assert abs(pitch() - (limit - 20 * .0026)) < 1e-6
    for y in [300, 850]:
        page.mouse.move(1000, y)
    frames(1)
    assert abs(pitch() + limit) < 1e-6
    page.mouse.move(1000, 990)
    page.mouse.move(1000, 970)
    frames(3)
    assert abs(pitch() + (limit - 20 * .0026)) < 1e-6
    for _ in range(2):
        page.mouse.wheel(0, -1600)
        frames(25)
    assert abs(read("navigation.pose.position[1]") - 4.43) < 1e-6
    page.mouse.wheel(0, -120)
    page.mouse.wheel(0, 40)
    frames(4)
    assert abs(read("navigation.pose.position[1]") - 4.35) < 1e-6
    escape()
    goto("overview")
    print("OK  Vertical and diagonal look, immediate reversal at both pitch limits and ceiling")

    # 无按键环顾，行走穿过门洞。E 打开编辑时须释放指针，返回时恢复原位。
    page.mouse.click(720, 450)
    locked()
    page.keyboard.down("w")
    page.wait_for_function("window.__MUSEUM__.navigation.pose.position[2] < 3.15")
    page.keyboard.up("w")
    page.mouse.move(1210, 465)
    page.wait_for_function("window.__MUSEUM__.navigation.pose.direction[0] > .9")
    page.keyboard.down("w")
    page.wait_for_function("window.__MUSEUM__.navigation.room === 'kunpeng'")
    page.keyboard.up("w")
    page.mouse.wheel(0, -120)
    page.wait_for_function("window.__MUSEUM__.navigation.pose.position[1] > 2.589")
    walked = read("navigation.pose")
    page.keyboard.press("e")
    page.wait_for_selector("#kunpengDrawer")
    page.wait_for_function("!document.pointerLockElement")
    settled()
    page.click("#kpCollapseBtn")
    locked()
    at_pose(walked)
    escape()
    print("OK  Mouse look, WASD, height, editor and pointer lock restoration")

    goto("shanshui")
    capture("01-text-station")
    page.mouse.move(160, 320)
    page.mouse.down()
    page.mouse.move(530, 720, steps=15)
    page.mouse.up()
    frames()
    assert math.dist(read("navigation.pose.position"), [-10.55, 2.53, 6.45]) > 0.2
    goto("shanshui")
    page.keyboard.press("Space")
    assert read("shanshui.getState().playing")
    page.keyboard.press("Space")
    assert not read("shanshui.getState().playing")
    page.click("#stationHint")
    settled()
    page.locator("#ssStopPills button").first.click()
    page.wait_for_function("window.__MUSEUM__.shanshui.getState().matchedStopIdx === 0")
    escape()
    station_click("#shanshuiDrawer")
    page.keyboard.type("wasdme")
    assert page.input_value("#ssCustomInput") == "wasdme"
    assert read("navigation.mode") == "guided"
    escape()

    # 自由漫游时对准晶球。按住球只应旋转作品。
    page.mouse.click(720, 450)
    locked()
    page.mouse.move(588, 511)
    frames(6)
    page.wait_for_function("document.getElementById('aimPrompt').textContent.includes('旋转')")
    before = read("navigation.pose")
    page.mouse.down()
    page.mouse.move(640, 483, steps=6)
    page.mouse.up()
    assert read("shanshui.getState().angles.yaw") > 15
    at_pose(before)
    escape()

    # 指针锁定后浏览器将 clientX/Y 停留在原位，只有中心射线能命中触屏。
    goto("console")
    page.mouse.click(720, 450)
    locked()
    page.mouse.move(715, 542)
    frames(6)
    page.wait_for_function("document.getElementById('aimPrompt').textContent.includes('编辑文字')")
    before = read("navigation.pose")
    capture("02-free-look")
    page.mouse.down()
    page.mouse.up()
    page.wait_for_function("!document.pointerLockElement")
    settled()
    page.fill("#ssCustomInput", "☀️🌙⭐")
    page.keyboard.press("Enter")
    page.wait_for_function("window.__MUSEUM__.shanshui.getState().work.title === '☀️🌙⭐'")
    page.wait_for_function("!window.__MUSEUM__.shanshui.getState().formation")
    capture("03-text-editor")
    page.click("#ssCollapseBtn")
    locked()
    at_pose(before)
    escape()
    print("OK  Orb and station picking, keyboard isolation, emoji generation")

    goto("shanshui")
    page.keyboard.press("e")
    settled()
    page.click("#ssOpenPad")
    assert page.locator("#ssFaces button").count() == 3
    page.keyboard.press("Escape")
    page.wait_for_selector("#ssPad", state="hidden")
    assert page.is_visible("#shanshuiDrawer")
    for i in [1, 2, 0]:
        page.locator("#ssWorks button").nth(i).click()
    assert read("shanshui.getState().work.title") == "山水"
    page.click("#ssReplay")
    assert not read("shanshui.getState().formation")
    page.click("#ssOpenPad")
    page.click("#ssBlank")
    page.click("#ssPadApply")
    assert "空白" in page.inner_text("#ssPadNote")
    for button, count in [("ssMore", 3), ("ssMore", 4), ("ssLess", 3), ("ssLess", 2)]:
        page.click("#" + button)
        assert page.locator("#ssFaces button").count() == count
    page.locator("#ssFaces button").first.click()
    pad = page.locator("#ssSketch")
    box = pad.bounding_box()

    def stroke(*points):
        for i, (x, y) in enumerate(points):
            page.mouse.move(box["x"] + x * box["width"], box["y"] + y * box["height"])
            if not i:
                page.mouse.down()
        page.mouse.up()

    def has_dot():
        return pad.evaluate("el=>el.getContext('2d').getImageData(240,240,1,1).data[3] > 0")

    stroke((.5, .5))
    assert has_dot()
    page.click("#ssEraser")
    stroke((.5, .5))
    assert not has_dot()
    page.keyboard.press("Control+z")
    assert has_dot()
    page.click("#ssRedo")
    assert not has_dot()
    page.click("#ssClear")
    # 两个手绘图案纵向占用完全一致，分别应精确对应 x-y 和 z-y 平面。
    stroke((.14, .36), (.14, .84), (.86, .84), (.86, .36))
    stroke((.50, .16), (.50, .84))
    page.locator("#ssFaces button").nth(1).click()
    stroke((.23, .16), (.77, .16), (.77, .84), (.23, .84), (.23, .16))
    stroke((.23, .5), (.77, .5))
    with page.expect_download() as download:
        page.click("#ssExport")
    png = download.value.path().read_bytes()
    assert png.startswith(b"\x89PNG") and png[16:24] == (480).to_bytes(4, "big") * 2
    capture("13-shadow-pad")
    page.click("#ssPadApply")
    page.wait_for_function("window.__MUSEUM__.shanshui.getState().work.id === 'drawing'")
    page.wait_for_function("window.__MUSEUM__.shanshui.getState().front < .67")
    assert read("shanshui.getState().formation") == "dissolve"
    capture("14-dissolve")
    page.wait_for_function("""() => {
        const s = window.__MUSEUM__.shanshui.getState()
        return s.formation === 'assemble' && s.front > .36
    }""")
    capture("15-assemble")
    page.wait_for_function("!window.__MUSEUM__.shanshui.getState().formation")
    capture("16-mountain")
    # 不调用投影程序，从求解结果的每个长方体独立重建两面占用表。
    result = page.evaluate("""() => {
        const {blocks, silhouettes} = window.__MUSEUM__.shanshui.getState().work
        return silhouettes.map((grid, j) => {
            const actual = new Uint8Array(120 * 120)
            for (const b of blocks) for (let y=b.y; y<b.y+b.h; y++) {
                const start = y*120 + (j ? b.z : b.x)
                actual.fill(1, start, start + (j ? b.d : b.w))
            }
            let count = 0, mismatch = 0
            grid.forEach((row,y) => row.forEach((bit,x) => {
                count += bit
                mismatch += Number(bit !== actual[y*120+x])
            }))
            return [count, mismatch]
        })
    }""")
    assert len(result) == 2 and all(n > 2000 and mismatch == 0 for n, mismatch in result), result
    page.locator("#ssStopPills button").nth(1).click()
    page.wait_for_function("window.__MUSEUM__.shanshui.getState().tourDeg === 90")
    capture("17-sun")
    page.click("#ssReplay")
    assert read("shanshui.getState().formation") == "dissolve"
    page.click("#ssReplay")
    assert not read("shanshui.getState().formation")
    page.locator("#ssGlazes button").nth(2).click()
    page.locator("#ssStyles button").nth(1).click()
    assert read("shanshui.getState().work.id") == "drawing"
    assert read("shanshui.getState().tourDeg") == 90
    escape()
    print("OK  Hand drawing, undo/redo, PNG, transition, replay, two views [ink, mismatches]", result)

    goto("kunpeng")
    capture("04-image-station")
    check_playback("#galleryPlay", 1000)
    page.keyboard.press("Space")
    page.wait_for_function("window.__MUSEUM__.kunpeng.getState().time > 300")
    page.keyboard.press("Space")
    paused = read("kunpeng.getState().time")
    assert not read("kunpeng.getState().playing")
    frames(4)
    assert paused == read("kunpeng.getState().time")
    page.keyboard.press("Space")
    assert read("kunpeng.getState().time") >= paused
    page.keyboard.press("Space")
    station_click("#kunpengDrawer")
    assert all(stat["r"] > .92 for stat in read("kunpeng.getState().targetStats"))
    page.click("#kpInitVizBtn")
    assert read("kunpeng.getState().time") == 0 and read("kunpeng.getState().showInitViz")
    capture("09-initial-field")
    page.click('[data-gap="570"]')
    page.wait_for_function("window.__MUSEUM__.kunpeng.getState().ready")
    check_playback("#kpExciteBtn", 570)
    page.click('[data-gap="820"]')
    page.wait_for_function("window.__MUSEUM__.kunpeng.getState().ready")
    page.locator('#kpAnchors [data-at="0"]').click()
    check_playback("#kpPlayBtn", 820)
    page.select_option("#kpRate", "0.5")
    page.click("#kpPlayBtn")
    page.wait_for_function("window.__MUSEUM__.kunpeng.getState().time > 120")
    assert read("kunpeng.getState().playbackRate") == 0.5
    page.click("#kpPlayBtn")
    assert not read("kunpeng.getState().playing")
    page.click("#kpResetBtn")
    page.wait_for_function("window.__MUSEUM__.kunpeng.getState().ready")
    page.click("#kpAnchor1")
    page.click("#kpRaysBtn")
    capture("10-inspect")
    page.click("#kpRaysBtn")
    page.click("#kpEdit0")
    page.keyboard.press("Escape")
    page.wait_for_selector("#kpEditorDialog", state="hidden")
    assert page.is_visible("#kunpengDrawer")
    page.click("#kpEdit1")
    box = page.locator("#kpSketchCanvas").bounding_box()

    def dot(x, y, size):
        page.locator("#kpBrushSize").evaluate("(el, size) => el.value = size", size)
        page.mouse.click(box["x"] + x * box["width"], box["y"] + y * box["height"])

    # 给鹏的左下方添一弯月。对照手绘层、展台缩略图和池底，检查上下方向。
    dot(.18, .78, 28)
    page.click("#kpToolEraser")
    dot(.19, .765, 26)
    page.click("#kpToolUndo")
    dot(.19, .765, 26)
    page.click("#kpToolPen")
    dot(.232, .72, 5)
    dot(.252, .76, 4)
    capture("05-sketch")
    page.click("#kpEditorApply")
    page.wait_for_function("window.__MUSEUM__.kunpeng.getState().ready")
    assert read("kunpeng.getState().custom") and read("kunpeng.getState().time") == 2000
    assert read("kunpeng.masks[1][200 * 512 + 82]") > .9
    assert read("kunpeng.masks[1][195 * 512 + 98]") < .01
    capture("06-image-editor")
    goto("tankTop")
    capture("07-tank-result")
    station_click("#kunpengDrawer")
    page.click("#kpResetBtn")
    page.wait_for_function("window.__MUSEUM__.kunpeng.getState().ready")
    page.click("#kpAnchor1")
    page.click("#kpRaysBtn")
    page.mouse.click(505, 291)  # 1440 × 900 俯视机位预览中的第 28 个水面交点
    probe = read("kunpeng.getState().rayProbe")
    assert not probe["auto"] and probe["id"] == 28, probe
    page.click("#kpRaysBtn")
    escape()
    print("OK  Image editor, undo, mask re-inversion, ray selection")

    # 浏览器禁用 Pointer Lock 时移动鼠标仍应改变朝向，无须按住鼠标。
    page.evaluate("document.querySelector('canvas').requestPointerLock = undefined")
    goto("overview")
    page.mouse.move(720, 450)
    page.keyboard.press("m")
    page.mouse.move(815, 465)
    page.wait_for_function("window.__MUSEUM__.navigation.pose.direction[0] > .24")
    assert abs(read("navigation.pose.direction[0]") - math.sin(95 * .0026) * math.cos(math.atan2(.3, 9.55) + 15 * .0026)) < 1e-6
    assert not page.evaluate("!!document.pointerLockElement")
    page.mouse.move(1438, 465)
    frames(1)
    edge = read("navigation.pose")
    assert abs(math.atan2(edge["direction"][0], -edge["direction"][2]) - 718 * .0026) < 1e-6
    frames(12)
    at_pose(edge)
    escape()
    page.set_viewport_size({"width": 390, "height": 844})
    goto("kunpeng")
    station_click("#kunpengDrawer")
    assert page.locator("#kpEdit1").is_visible()
    capture("08-narrow")
    poses = page.evaluate("cameraFrames")
    steps, turns = [], []
    for frame, prev in zip(poses[1:], poses):
        x, y, z = frame["position"]
        assert -17.31 < x < 17.31 and -6.31 < z < 8.31 and .919 < y < 4.431, frame
        if 4.35 < abs(x) < 4.85:
            assert -2.3 < z < 3.7, frame
        steps.append(math.dist(frame["position"], prev["position"]))
        dot_product = sum(a*b for a, b in zip(frame["direction"], prev["direction"]))
        # 手动大幅转头允许在一帧中走完鼠标指定的角度，仍检查无输入时的突变。
        angle = math.acos(max(-1, min(1, dot_product)))
        if frame["mouseDistance"]:
            assert angle <= frame["mouseDistance"] * .0026 + 1e-5, (angle, frame)
        else:
            turns.append(math.degrees(angle))
    assert max(steps) < 1.1 and max(turns) < 11, (max(steps), max(turns))
    print(f"OK  {len(poses)} camera frames, largest step {max(steps):.3f} m, "
          f"largest turn without mouse input {max(turns):.2f} degrees, no wall / floor / ceiling crossings")
    assert not errors, errors
    print("OK  Pointer Lock fallback, narrow layout, zero page / console / request errors")


if __name__ == "__main__":
    assert (ROOT / "dist" / "index.html").exists(), "Run npm run build first"
    handler = partial(SimpleHTTPRequestHandler, directory=str(ROOT / "dist"))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(args=["--enable-webgl", "--use-gl=angle", "--enable-unsafe-swiftshader"])
        try:
            check(browser.new_page(viewport={"width": 1440, "height": 900}),
                  f"http://127.0.0.1:{server.server_port}/")
        finally:
            browser.close()
            server.shutdown()
