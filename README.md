# 全球游行声援信息实时工具包 · Global Solidarity March Real-time Toolkit · 전 세계 연대 행진 정보 실시간 툴킷

静态网站（可直接放到 GitHub Pages）。没有外部依赖，不需要构建工具或运行时打包环境。

## 文件结构

- `index.html` — 页面结构与内联 CSS
- `data.json` — **所有内容数据**（城市、活动、来源链接、各板块文字、最后更新时间）。以后更新只改这个文件
- `data.js` — 由 `data.json` 自动生成的副本（页面通过 `<script src="data.js">` 读取，这样直接双击打开 `index.html` 也能显示，不受浏览器对本地 `fetch` 的限制）
- `globe-geo.js` — 地球的陆地 / 国界 / 海岸线几何数据（Natural Earth 110m），一般不用改
- `globe.js` — 地球绘制与拖动 / 缩放 / 飞行
- `app.js` — 把 `data.js` 渲染成页面
- `poster_v2.png` — 海报，用作页头和分享图（`og:image`）
- `flyers/` — 各语言可打印传单（PDF 与预览 PNG）
- `build/make_data_js.cjs` — 根据 `data.json` 生成 `data.js`
- `scripts/validate_data.mjs` — 校验 `data.json` 结构、三语字段、`data.js` 同步、资源路径与 JS 语法
- `.github/workflows/ci.yml` — PR / push 自动校验工作流

## 更新内容与本地校验

1. 编辑 `data.json`
2. 运行生成脚本同步 `data.js`：
   ```sh
   node build/make_data_js.cjs
   ```
3. 运行校验脚本确认无误：
   ```sh
   node scripts/validate_data.mjs
   ```
4. 本地预览：直接双击打开 `index.html`，或运行 `python3 -m http.server 8000` 访问 `http://localhost:8000`。

更多贡献规范见 [CONTRIBUTING.md](CONTRIBUTING.md)。

隐私规则：页面可见文字不写个人姓名或账号；原帖链接统一标为 “Threads 原帖” / “X 原帖”。
