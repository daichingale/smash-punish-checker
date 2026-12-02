const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const C = require("../src/calc.js");
const L = require("../src/moves.js");
const data = require("../data/data.json");

function squash(s) {
  return String(s || "").replace(/\s/g, "");
}
function char(name) {
  return data.chars.find((c) => c.name === name);
}
function rows(name, o) {
  return L.buildRows(char(name), C, o || {});
}
function row(name, kind, moveName) {
  return rows(name).find((r) => r.kind === kind && (moveName == null || r.name === moveName));
}

test("技名はシートに入っている文字列だけ。無い技は空", () => {
  for (const ch of data.chars) {
    for (const m of ch.moves) {
      const d = L.describeMove(m);
      if (!d.name) continue;
      const hay = squash([m.name, m.title, m.group, m.variant].join("\n"));
      for (const part of d.name.split(" / ")) {
        assert.ok(hay.includes(squash(part)), ch.name + " " + m.name + " => " + part);
      }
    }
  }
  const mario = rows("マリオ");
  assert.equal(mario.find((r) => r.kind === "横スマ").name, "");
  assert.equal(mario.find((r) => r.kind === "上強").name, "");
  assert.equal(mario.find((r) => r.kind === "NB").name, "ファイアボール");
  assert.equal(mario.find((r) => r.kind === "横B").name, "スーパーマント");
  assert.equal(mario.find((r) => r.kind === "つかみ").name, "");
  const kazuya = row("カズヤ", "横スマ");
  assert.equal(kazuya.name, "魔神閃焦拳");
  assert.equal(row("カズヤ", "強・上").name, "ダブルアッパー");
  assert.equal(row("カズヤ", "空N").name, "ジャンプナックル");
  assert.equal(row("カズヤ", "コマンド", "風神拳").name, "風神拳");
  const mii = rows("格闘Mii").find((r) => r.kind === "NB1");
  assert.equal(mii.name, "鉄球投げ");
  const ryu = rows("リュウ").filter((r) => r.kind === "弱1");
  assert.deepEqual(ryu.map((r) => r.name), ["", ""]);
  assert.deepEqual(ryu.map((r) => r.note), ["強", "弱"]);
});

test("技名が一つも無いキャラはいない", () => {
  assert.deepEqual(L.charactersMissingNames(data.chars), []);
  assert.equal(data.chars.length, 89);
  let named = 0;
  let blank = 0;
  for (const ch of data.chars) {
    for (const m of ch.moves) {
      if (L.describeMove(m).name) named++;
      else blank++;
    }
  }
  assert.ok(named > 0);
  assert.ok(blank > 0);
  const sora = rows("ソラ");
  assert.equal(sora.find((r) => r.kind === "横スマ").name, "");
  assert.equal(sora.find((r) => r.kind === "NB" && r.name === "ファイガ").name, "ファイガ");
});

test("並びは弱・強、スマ、空中、必殺、コマンド、つかみ", () => {
  const mario = rows("マリオ");
  const kinds = mario.map((r) => r.kind);
  assert.deepEqual(kinds.slice(0, 7), ["弱1", "弱2", "弱3", "ダッシュ攻撃", "横強", "上強", "下強"]);
  assert.ok(kinds.indexOf("横スマ") < kinds.indexOf("空N"));
  assert.ok(kinds.indexOf("空下") < kinds.indexOf("NB"));
  assert.equal(kinds[kinds.length - 1], "つかみ");
  const kazuya = rows("カズヤ");
  const wind = kazuya.findIndex((r) => r.name === "風神拳");
  const nb = kazuya.findIndex((r) => r.kind === "NB");
  const grab = kazuya.findIndex((r) => r.kind === "つかみ");
  assert.ok(nb < wind);
  assert.ok(wind < grab);
  const src = char("カズヤ").moves;
  let prevRank = -1;
  let prevIndex = -1;
  for (const r of kazuya) {
    const rank = L.kindRank(src[r.index]);
    assert.ok(rank > prevRank || (rank === prevRank && r.index > prevIndex));
    prevRank = rank;
    prevIndex = r.index;
  }
});

test("ダメージは既存の各段表示のまま。合計は作らず、無いときは空", () => {
  const mario = char("マリオ");
  const dtilt = mario.moves.find((m) => m.name === "下強");
  const built = rows("マリオ").find((r) => r.kind === "下強");
  assert.equal(built.damage, C.formatHitboxes(dtilt, false, {}).text);
  assert.equal(built.damage, "hit1 7 / hit2 5");
  assert.equal(built.damage.includes("12"), false);
  const fsmash = rows("マリオ").find((r) => r.kind === "横スマ");
  assert.equal(fsmash.damage, "14.7 / 17.8 (全シフト)");
  assert.equal(rows("マリオ").find((r) => r.kind === "つかみ").damage, "");
  const up = rows("マリオ").find((r) => r.kind === "上強");
  assert.equal(up.damage, "5.5");
  assert.equal(up.startup, "5");
  assert.equal(up.adv, "+18");
});

test("1on1補正は表示ダメージだけ変え、有利は変えない", () => {
  const off = rows("マリオ").find((r) => r.kind === "下強");
  const on = rows("マリオ", { oneOnOne: true }).find((r) => r.kind === "下強");
  assert.equal(off.damage, "hit1 7 / hit2 5");
  assert.equal(on.damage, "hit1 8.4 / hit2 6");
  assert.equal(on.adv, off.adv);
  assert.equal(on.startup, off.startup);
  const upOff = rows("マリオ").find((r) => r.kind === "上強");
  const upOn = rows("マリオ", { oneOnOne: true }).find((r) => r.kind === "上強");
  assert.equal(upOn.damage, "6.6");
  assert.equal(upOn.adv, upOff.adv);
});

test("会心とインクはシートにある行だけを使う", () => {
  const off = rows("勇者").find((r) => r.kind === "横スマ");
  const on = rows("勇者", { crit: true }).find((r) => r.kind === "横スマ");
  assert.match(off.damage, /18/);
  assert.equal(off.damage.includes("36"), false);
  assert.match(on.damage, /36/);
  const inkOff = rows("インクリング").find((r) => r.kind === "横スマ");
  const inkOn = rows("インクリング", { ink: true }).find((r) => r.kind === "横スマ");
  assert.notEqual(inkOff.damage, inkOn.damage);
  assert.equal(inkOn.damage, C.formatHitboxes(char("インクリング").moves.find((m) => m.name === "横スマッシュ"), false, { ink: true }).text);
});

test("キャラ番号と1on1はURLに残る", () => {
  assert.equal(L.parseQuery("").c, 0);
  assert.equal(L.parseQuery("").oo, null);
  assert.equal(L.parseQuery("#c=0").c, 0);
  assert.equal(L.parseQuery("#c=66").c, 66);
  assert.equal(L.parseQuery("#oo=1").oo, true);
  assert.equal(L.parseQuery("#oo=0").oo, false);
  assert.equal(L.parseQuery("#c=abc").c, 0);
  const s = { c: 12, oo: true, arsene: true, crit: false, ink: true, slot: "n1" };
  const back = L.parseQuery("#" + L.serialize(s));
  assert.equal(back.c, 12);
  assert.equal(back.oo, true);
  assert.equal(back.arsene, true);
  assert.equal(back.crit, false);
  assert.equal(back.ink, true);
  assert.equal(back.slot, "n1");
  assert.equal(L.serialize({ c: 0, oo: false }).includes("c="), false);
  assert.equal(L.parseQuery("#slot=nope").slot, "");
});

test("狭い画面では種類と技名を左に固定し、空欄は—", () => {
  const css = fs.readFileSync(path.join(__dirname, "../src/moves.css"), "utf8");
  const page = fs.readFileSync(path.join(__dirname, "../src/moves-page.js"), "utf8");
  const html = fs.readFileSync(path.join(__dirname, "../src/moves.html"), "utf8");
  assert.match(css, /\.col-kind\{left:0;/);
  assert.match(css, /\.col-name\{left:var\(--kind\)/);
  assert.match(css, /position:sticky/);
  assert.match(css, /thead \.col-kind,thead \.col-name\{z-index:4;background:var\(--card\)\}/);
  assert.match(css, /tbody tr:nth-child\(odd\) \.col-kind,tbody tr:nth-child\(odd\) \.col-name\{background:var\(--bg\)\}/);
  assert.match(css, /tbody tr:nth-child\(even\) \.col-kind,tbody tr:nth-child\(even\) \.col-name\{background:var\(--card\)\}/);
  assert.equal(css.includes("transparent"), false);
  assert.match(page, /const BLANK = "—"/);
  assert.match(page, /blank\(r\.name\)/);
  assert.match(page, /blank\(r\.damage\)/);
  assert.match(html, /スマブラSP検証窓/);
  assert.match(html, /15SClMwvDIqovtO3DJnf1GGIteH35UX3IM7-mnbdG6eE/);
  assert.match(html, /非公式/);
  assert.match(html, /正確さは保証しません/);
  assert.equal(/adsbygoogle|googlesyndication|広告/.test(html + page), false);
  assert.equal(/localStorage\.setItem\("punish\.(?!oo|recent)[^"]+"/.test(page), false);
});

test("既存ページのナビと /moves から技とダメージを開ける", () => {
  const root = path.join(__dirname, "..");
  for (const file of ["src/index.html", "src/table.html", "src/tier.html", "src/result.html"]) {
    const html = fs.readFileSync(path.join(root, file), "utf8");
    assert.match(html, /href="moves\.html"/, file);
  }
  const nav = fs.readFileSync(path.join(root, "src/nav.css"), "utf8");
  assert.match(nav, /repeat\(5,minmax\(0,1fr\)\)/);
  const build = fs.readFileSync(path.join(root, "scripts/build_dist.py"), "utf8");
  assert.match(build, /\("moves", "moves\.html", "技ダメージ"/);
  const vercel = fs.readFileSync(path.join(root, "vercel.json"), "utf8");
  assert.match(vercel, /"source": "\/moves"/);
  assert.match(vercel, /"destination": "\/moves\.html"/);
});
