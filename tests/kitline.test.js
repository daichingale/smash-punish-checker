const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const C = require("../src/calc.js");
const data = require("../data/data.json");

function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

/** app.js の kitRemainHtml と同じ並び。見える名前だけ種類にする */
function lineHtml(who, items) {
  const bits = items.map((it) => `<span class="ki" title="${esc(it.label)}"><span class="kn">${esc(C.kitStayLabel(it.label))}</span><span class="sep">·</span><span class="kf">${it.need}</span></span>`).join("");
  return `<div class="kitline" role="note"><span class="who">${esc(who)}の返し</span><span class="bits">${bits}</span></div>`;
}

test("画面は1行だけ種類表記にし、上の目安のラベルは残す", () => {
  const app = fs.readFileSync(path.join(__dirname, "../src/app.js"), "utf8");
  assert.match(app, /<span class="kn">\$\{esc\(C\.kitStayLabel\(it\.label\)\)\}<\/span><span class="sep">·<\/span><span class="kf">\$\{it\.need\}<\/span>/);
  assert.match(app, /it\.label \+ "はガード有利" \+ it\.need \+ "F以上"/);
  const chip = app.indexOf('class="kitchip"');
  const stay = app.indexOf("C.kitStayLabel");
  assert.ok(chip > 0 && stay > chip);
  assert.match(app.slice(chip, stay), /esc\(it\.label\)/);
});

test("全89キャラの「自分の返し」は390pxで1行に収まる", async () => {
  const { chromium } = require("playwright-core");
  const css = fs.readFileSync(path.join(__dirname, "../src/style.css"), "utf8");
  const probes = [];
  assert.equal(data.chars.length, 89);
  for (const ch of data.chars) {
    const mats = ch.materials.length ? ch.materials : [null];
    for (const mat of mats) {
      const kit = C.oosKit(ch, { defenderMaterial: mat });
      for (const who of ["自分", "相手"]) {
        probes.push({
          name: ch.name + (mat ? "（" + mat + "）" : ""),
          who,
          html: lineHtml(who, kit),
        });
      }
    }
  }
  const body = probes.map((p, i) => `<div class="probe" data-i="${i}">${p.html}</div>`).join("");
  const html = `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head><body class="has-move"><header id="top"><div class="wrap"><div id="kitStay">${body}</div></div></header></body></html>`;
  const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--hide-scrollbars"] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.setContent(html, { waitUntil: "load" });
  const measured = await page.evaluate(() => {
    const bad = [];
    let client = 0;
    let worstSlack = Infinity;
    let worstText = "";
    document.querySelectorAll(".probe").forEach((el) => {
      const line = el.querySelector(".kitline");
      const cs = getComputedStyle(line);
      const pad = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
      const gap = parseFloat(cs.columnGap || cs.gap) || 0;
      client = line.clientWidth;
      const used = el.querySelector(".who").offsetWidth + gap + el.querySelector(".bits").offsetWidth;
      const slack = line.clientWidth - pad - used;
      const text = line.innerText.replace(/\s+/g, " ");
      if (slack < worstSlack) { worstSlack = slack; worstText = text; }
      if (line.scrollWidth > line.clientWidth || slack < 0) {
        bad.push({ i: +el.dataset.i, scroll: line.scrollWidth, client: line.clientWidth, slack, text });
      }
    });
    return { client, worstSlack, worstText, bad, viewport: document.documentElement.clientWidth };
  });
  await browser.close();
  const missed = measured.bad.map((b) => probes[b.i].who + "=" + probes[b.i].name + " " + b.text + " (slack " + b.slack + ")");
  console.log("kitline client=" + measured.client + " worstSlack=" + measured.worstSlack + " " + measured.worstText);
  assert.equal(measured.viewport, 390, "viewport");
  assert.ok(measured.client >= 340 && measured.client <= 370, "kitline width " + measured.client);
  assert.ok(measured.worstSlack >= 8, "slack " + measured.worstSlack + " " + measured.worstText);
  assert.deepEqual(missed, []);
});
