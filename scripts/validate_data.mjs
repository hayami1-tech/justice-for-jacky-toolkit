#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const { generateDataJs } = require("../build/make_data_js.cjs");

const errors = [];
const warnings = [];

function fail(msg) {
  errors.push(msg);
}

function warn(msg) {
  warnings.push(msg);
}

function readText(relPath) {
  return fs.readFileSync(path.join(rootDir, relPath), "utf8");
}

function fileExists(relPath) {
  return fs.existsSync(path.join(rootDir, relPath));
}

// 1. Validate data.json syntax and data.js sync
let data;
let rawJson;
try {
  rawJson = readText("data.json");
  data = JSON.parse(rawJson);
} catch (err) {
  fail(`Failed to parse data.json: ${err.message}`);
}

if (data) {
  const expectedJs = generateDataJs(rawJson);
  if (!fileExists("data.js")) {
    fail("data.js is missing. Run: node build/make_data_js.cjs");
  } else {
    const actualJs = readText("data.js");
    if (actualJs !== expectedJs) {
      fail("data.js is out of sync with data.json. Run: node build/make_data_js.cjs");
    }
    const ctx = { window: {} };
    try {
      vm.runInNewContext(actualJs, ctx);
      if (!ctx.window.SITE_DATA || typeof ctx.window.SITE_DATA !== "object") {
        fail("data.js did not set window.SITE_DATA");
      }
    } catch (err) {
      fail(`data.js failed to evaluate: ${err.message}`);
    }
  }

  // 2. Top-level keys
  const requiredKeys = [
    "siteTitle",
    "siteTitleShort",
    "titleLines",
    "ui",
    "poster",
    "posterAlt",
    "notice",
    "legend",
    "kindLabels",
    "regionLabels",
    "filterOptions",
    "centers",
    "cities",
    "sections",
    "footer",
  ];
  for (const key of requiredKeys) {
    if (!(key in data)) fail(`Missing top-level key in data.json: ${key}`);
  }

  // 3. Check trilingual objects
  function checkTranslations(node, nodePath) {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      node.forEach((item, idx) => checkTranslations(item, `${nodePath}[${idx}]`));
      return;
    }
    const keys = Object.keys(node);
    if (keys.some((k) => k === "zh" || k === "en" || k === "ko")) {
      for (const lang of ["zh", "en", "ko"]) {
        if (typeof node[lang] !== "string" || node[lang].trim() === "") {
          fail(`Missing or empty "${lang}" translation at ${nodePath}`);
        }
      }
      return;
    }
    for (const k of keys) {
      checkTranslations(node[k], `${nodePath}.${k}`);
    }
  }
  checkTranslations(data, "data");

  // 4. Validate cities
  const seenIds = new Set();
  const validRegions = new Set(Object.keys(data.regionLabels || {}));
  const validKinds = new Set(Object.keys(data.kindLabels || {}));

  for (const [idx, city] of (data.cities || []).entries()) {
    const label = `cities[${idx}] (${city?.id || "unknown"})`;
    if (!city.id || typeof city.id !== "string") {
      fail(`${label}: missing string id`);
    } else if (seenIds.has(city.id)) {
      fail(`${label}: duplicate city id "${city.id}"`);
    } else {
      seenIds.add(city.id);
    }

    if (!validRegions.has(city.region)) {
      fail(`${label}: unknown region "${city.region}"`);
    }
    if (!validKinds.has(city.kind)) {
      fail(`${label}: unknown kind "${city.kind}"`);
    }
    if (typeof city.lat !== "number" || city.lat < -90 || city.lat > 90) {
      fail(`${label}: invalid latitude "${city.lat}"`);
    }
    if (typeof city.lng !== "number" || city.lng < -180 || city.lng > 180) {
      fail(`${label}: invalid longitude "${city.lng}"`);
    }
    if (!Array.isArray(city.events) || city.events.length === 0) {
      fail(`${label}: events must be a non-empty array`);
    } else {
      city.events.forEach((ev, eIdx) => {
        if (ev.kind && !validKinds.has(ev.kind)) {
          fail(`${label}.events[${eIdx}]: unknown kind "${ev.kind}"`);
        }
      });
    }
  }

  // 5. Validate assets and links
  if (data.poster && !fileExists(data.poster)) {
    fail(`Poster file missing: ${data.poster}`);
  }
  const flyersSec = (data.sections || []).find((s) => s.type === "flyers");
  if (flyersSec && Array.isArray(flyersSec.flyers)) {
    for (const f of flyersSec.flyers) {
      if (!f.pdf || !fileExists(f.pdf)) fail(`Missing flyer PDF: ${f.pdf}`);
      if (!f.png || !fileExists(f.png)) fail(`Missing flyer PNG: ${f.png}`);
    }
  }

  function checkLinks(node, nodePath) {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      node.forEach((item, idx) => checkLinks(item, `${nodePath}[${idx}]`));
      return;
    }
    if ("href" in node && node.href != null && node.href !== "") {
      const href = String(node.href);
      if (/^https?:\/\//i.test(href)) {
        // valid external URL
      } else if (!href.includes(":") && !href.startsWith("//")) {
        if (!fileExists(href)) fail(`Local link target missing at ${nodePath}: ${href}`);
      } else {
        fail(`Disallowed URL scheme at ${nodePath}: ${href}`);
      }
    }
    for (const k of Object.keys(node)) {
      checkLinks(node[k], `${nodePath}.${k}`);
    }
  }
  checkLinks(data, "data");

  if (data.donations && data.donations.url && !/^https?:\/\//i.test(data.donations.url)) {
    fail(`Invalid donations.url: ${data.donations.url}`);
  }
}

// 6. JS syntax checks
for (const jsFile of ["app.js", "globe.js", "globe-geo.js", "data.js", "build/make_data_js.cjs"]) {
  if (!fileExists(jsFile)) {
    warn(`Optional/expected JS file not found: ${jsFile}`);
    continue;
  }
  try {
    execFileSync(process.execPath, ["--check", path.join(rootDir, jsFile)], { stdio: "pipe" });
  } catch (err) {
    fail(`Syntax check failed for ${jsFile}: ${err.stderr?.toString() || err.message}`);
  }
}

if (warnings.length > 0) {
  console.warn("Warnings:");
  for (const w of warnings) console.warn(`  - ${w}`);
}

if (errors.length > 0) {
  console.error(`Validation failed with ${errors.length} error(s):`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}

console.log(
  `Validation passed (${data.cities.length} cities, ${data.sections.length} sections, data.js in sync).`,
);
