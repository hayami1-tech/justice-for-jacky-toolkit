# Contributing / 贡献指南

感谢参与维护本工具包！网站本身保持零外部运行时依赖，可直接部署到 GitHub Pages 或双击 `index.html` 本地打开。

## 更新活动 / 城市数据

1. 编辑 [`data.json`](data.json)：
   - 请补全 `zh`、`en`、`ko` 三语字段。
   - **隐私规则**：页面可见文字不写个人姓名或账号；原帖链接统一标为 `Threads 原帖` / `X 原帖`。
   - 新城市需提供唯一 `id`、有效 `region`（`na` / `eu` / `uk` / `jp`）、有效 `kind`（`upcoming` / `unconfirmed` / `tbd` / `held` / `prep` / `talk`）、经纬度 `lat` / `lng` 及 `events` 列表。
2. 重新生成 `data.js`（用于兼容直接双击打开 `index.html`）：
   ```sh
   node build/make_data_js.cjs
   ```
3. 运行校验脚本（检查 JSON 格式、`data.js` 同步、三语完整性、本地文件与 JS 语法）：
   ```sh
   node scripts/validate_data.mjs
   ```
4. 本地预览页面：
   - 直接在浏览器打开 `index.html`，或运行 `python3 -m http.server 8000` 后访问 `http://localhost:8000`。

## 提交 PR

- 提交前请确保 `node scripts/validate_data.mjs` 校验通过（GitHub Actions 也会在 PR 上自动运行此检查）。
- 若只更新活动数据，请同时提交 `data.json` 与重新生成的 `data.js`。
