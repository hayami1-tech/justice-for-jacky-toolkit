#!/usr/bin/env node
"use strict";

const fs = require("node:fs");
const path = require("node:path");

const rootDir = path.resolve(__dirname, "..");
const jsonPath = path.join(rootDir, "data.json");
const jsPath = path.join(rootDir, "data.js");

const HEADER =
  "// 网站内容数据（由 data.json 生成；更新内容时改 data.json 后运行 node build/make_data_js.cjs）\n";

function generateDataJs(jsonText) {
  const parsed = JSON.parse(jsonText);
  return `${HEADER}window.SITE_DATA = ${JSON.stringify(parsed)};\n`;
}

if (require.main === module) {
  const jsonText = fs.readFileSync(jsonPath, "utf8");
  const out = generateDataJs(jsonText);
  fs.writeFileSync(jsPath, out, "utf8");
  console.log(`Generated ${path.relative(rootDir, jsPath)} (${out.length} bytes)`);
}

module.exports = { generateDataJs };
