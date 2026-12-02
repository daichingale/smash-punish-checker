const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const C = require("../src/calc.js");
const L = require("../src/moves.js");
const N = require("../src/names.js");
const data = require("../data/data.json");
const book = require("../data/move_names.json");

const char = (name) => data.chars.find((c) => c.name === name);
const namesOf = (name) => (book.chars[name] && book.chars[name].names) || {};
const rows = (name, o) => L.buildRows(char(name), C, Object.assign({ officialNames: namesOf(name) }, o || {}));

test("move_names.json は全89キャラ分あり、キーはシートの通常ワザの行名だけ", () => {
  assert.equal(Object.keys(book.chars).length, data.chars.length);
  assert.match(book.meta.sourceUrl, /^https:\/\/smashwiki\.info\//);
  for (const ch of data.chars) {
    const e = book.chars[ch.name];
    assert.ok(e, ch.name);
    const rowNames = new Set(ch.moves.filter((m) => m.category === "ground" || m.category === "aerial").map((m) => m.name));
    for (const [k, v] of Object.entries(e.names)) {
      assert.ok(rowNames.has(k), ch.name + " " + k);
      assert.equal(typeof v, "string");
      assert.ok(v.trim().length > 0, ch.name + " " + k);
      assert.doesNotMatch(v, /未公表|独自|仮称|不明|[?？]|<ref|\{\{|\[\[|"/, ch.name + " " + k + " " + v);
    }
    if (Object.keys(e.names).length) assert.match(e.url, /^https:\/\/smashwiki\.info\/.+%28SP%29\/%E3%83%AF%E3%82%B6$/, ch.name);
  }
});

test("ヨッシーの弱は けり → けりけり、ネスの空上は PKワイパー", () => {
  const y = rows("ヨッシー");
  assert.equal(y.find((r) => r.kind === "弱1").name, "けり");
  assert.equal(y.find((r) => r.kind === "弱2").name, "けりけり");
  assert.equal(y.find((r) => r.kind === "弱1").nameSrc, "wiki");
  const n = rows("ネス");
  assert.equal(n.find((r) => r.kind === "空上").name, "PKワイパー");
  assert.equal(n.find((r) => r.kind === "空前").name, "空中PKハンドスタンプ");
  assert.equal(n.find((r) => r.kind === "弱3").name, "ミドルキック");
  // 必殺はシートのまま
  assert.equal(n.find((r) => r.kind === "NB").name, "PKフラッシュ");
  assert.equal(n.find((r) => r.kind === "NB").nameSrc, "sheet");
  // つかみには名前を足さない
  assert.equal(n.find((r) => r.kind === "つかみ").name, "");
  assert.equal(n.find((r) => r.kind === "つかみ").nameSrc, "");
});

test("百裂は連打と〆をつなげ、分岐（or）は弱3と百裂に分ける", () => {
  assert.equal(namesOf("フォックス")["百裂"], "ラピッドキック → ラピッドフィニッシュ");
  const ink = namesOf("インクリング");
  assert.equal(ink["弱3"], "サイドキック");
  assert.equal(ink["百裂"], "バーストショット → スプラフィニッシュ");
  assert.equal(namesOf("メタナイト")["百裂"], "乱れ斬り → 斬り上げ");
});

test("独自名称・未公表・食い違いは入れない", () => {
  // デイジーの上強は公式攻略本に固有名が無く、Wikiが便宜上つけた名前
  assert.equal(namesOf("デイジー")["上強"], undefined);
  assert.equal(namesOf("デイジー")["空N"], "デイジースピン");
  // こどもリンクの弱は脚注（誤植の注）つき
  assert.equal(namesOf("こどもリンク")["弱1"], undefined);
  // ソラの通常ワザは下空中攻撃だけ公表
  assert.deepEqual(namesOf("ソラ"), { "空下": "ハリケーンピリオド" });
  // ページ内で表記がゆれるもの（エアヘッドバッド/エアヘッドバット）は空のまま
  assert.equal(namesOf("ドンキーコング")["空上"], undefined);
  const skippedWhy = new Set(book.skipped.map((s) => s.why));
  assert.ok(skippedWhy.has("名称一覧と不一致"));
  assert.ok(skippedWhy.has("脚注つき・独自名称・未公表"));
});

test("シートに技名がある行はシートを優先し、数値は変わらない", () => {
  for (const name of ["カズヤ", "ヨッシー", "ネス", "スティーブ／アレックス", "インクリング"]) {
    const plain = L.buildRows(char(name), C, {});
    const withNames = rows(name);
    assert.equal(plain.length, withNames.length);
    for (let i = 0; i < plain.length; i++) {
      const a = plain[i], b = withNames[i];
      for (const k of ["id", "kind", "note", "damage", "startup", "total", "adv"]) assert.equal(a[k], b[k], name + " " + a.kind + " " + k);
      if (a.name) {
        assert.equal(b.name, a.name);
        assert.equal(b.nameSrc, "sheet");
      }
    }
  }
  const kz = rows("カズヤ").find((r) => r.kind === "横スマ");
  assert.equal(kz.name, "魔神閃焦拳");
  // 辞書に入っていても必殺には使わない
  const fake = L.buildRows(char("マリオ"), C, { officialNames: { NB: "ちがう名前", "横スマッシュ": "テスト" } });
  assert.equal(fake.find((r) => r.kind === "NB").name, "ファイアボール");
  assert.equal(fake.find((r) => r.kind === "横スマ").name, "テスト");
});

test("Names.officialMoveName と技名の絞り込み", () => {
  const yoshi = char("ヨッシー");
  const jab2 = yoshi.moves.find((m) => m.name === "弱2");
  const nb = yoshi.moves.find((m) => m.name === "NB");
  assert.equal(N.officialMoveName(book, "ヨッシー", jab2), "けりけり");
  assert.equal(N.officialMoveName(book, "ヨッシー", nb), "");
  assert.equal(N.officialMoveName(null, "ヨッシー", jab2), "");
  assert.equal(N.officialMoveName(book, "いないキャラ", jab2), "");
  const label = (ch) => (m) => [m.name, m.title, N.officialMoveName(book, ch, m)].filter(Boolean).join(" ");
  const ids = (ch, q) => N.filterMovesByName(char(ch).moves, q, label(ch)).map((m) => m.name);
  assert.deepEqual(ids("ヨッシー", "けりけり"), ["弱2"]);
  assert.deepEqual(ids("ヨッシー", "ケリ"), ["弱1", "弱2"]);
  assert.deepEqual(ids("ネス", "わいぱー"), ["空上"]);
  assert.deepEqual(ids("ネス", "pkワイパー"), ["空上"]);
  assert.deepEqual(ids("ネス", "ＰＫワイパー"), ["空上"]);
  assert.ok(ids("ネス", "PK").includes("NB"));
  assert.deepEqual(ids("ヨッシー", "PKワイパー"), []);
  assert.deepEqual(N.officialSource(book, "ソラ").page, "ソラ (SP)/ワザ");
});

test("dist に技名と出典が入り、検証窓のクレジットと非公式の注意は残る", () => {
  const moves = fs.readFileSync(path.join(__dirname, "../dist/moves.html"), "utf8");
  const index = fs.readFileSync(path.join(__dirname, "../dist/index.html"), "utf8");
  for (const html of [moves, index]) {
    assert.match(html, /window\.__MOVE_NAMES__=\{/);
    assert.match(html, /PKワイパー/);
    assert.match(html, /docs\.google\.com\/spreadsheets\/d\/15SClMwvDIqovtO3DJnf1GGIteH35UX3IM7-mnbdG6eE/);
    assert.match(html, /非公式/);
    assert.match(html, /正確さは保証しません/);
    assert.match(html, /smashwiki\.info/);
  }
  assert.match(moves, /大乱闘スマッシュブラザーズWiki/);
  assert.match(moves, /id="nameSrc"/);
  const src = fs.readFileSync(path.join(__dirname, "../src/app.js"), "utf8");
  assert.match(src, /officialMoveName\(window\.__MOVE_NAMES__/);
});
