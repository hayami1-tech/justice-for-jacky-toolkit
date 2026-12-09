# 全球游行声援信息实时工具包 · Global Solidarity March Real-time Toolkit · 전 세계 연대 행진 정보 실시간 툴킷

静态网站（可直接放到 GitHub Pages）。地图数据和投影库随站点提供，不需要构建工具或 Cursor 运行环境。

## 文件
- `index.html` — 页面结构，CSS 已内联在 `<style>` 里
- `data.json` — **所有内容数据**（城市、活动、来源链接、各板块文字、最后更新时间）。以后更新只改这个文件
- `data.js` — 由 `data.json` 自动生成的副本（页面通过 `<script src="data.js">` 读取，这样直接双击打开 index.html 也能显示，不受浏览器对本地 fetch 的限制）
- `globe-geo.js` — 地球的陆地、国界与海岸线数据，来自 [Natural Earth 1:50m](https://www.naturalearthdata.com/downloads/50m-cultural-vectors/)（[World Atlas 2.0.2](https://github.com/topojson/world-atlas)）
- `globe.js` — 地球绘制与拖动 / 缩放 / 飞行
- `vendor/` — 地图投影库及许可证
- `app.js` — 把 data.js 渲染成页面
- `poster_v2.png` — 海报，用作页头和分享图（og:image）
- `build/` — 生成用的中间文件和测试截图，发布时可以不上传

## 更新内容
1. 编辑 `data.json`
2. 运行 `node build/make_data_js.cjs` 重新生成 `data.js`

隐私规则：页面可见文字不写个人姓名或账号；原帖链接统一标为 “Threads 原帖” / “X 原帖”。
