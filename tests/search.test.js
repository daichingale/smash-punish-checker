const test = require("node:test");
const assert = require("node:assert");
const N = require("../src/names.js");
const data = require("../data/data.json");

const sample = [
  { id: "fs", name: "横スマッシュ" },
  { id: "us", name: "上スマッシュ" },
  { id: "ds", name: "下スマッシュ" },
  { id: "ft", name: "横強" },
  { id: "nair", name: "空N" },
  { id: "fair", name: "空前" },
  { id: "ko", name: "NB（K.O. ｱｯﾊﾟｰｶｯﾄ）" },
  { id: "ore", name: "NB（採掘, グレード１）" },
  { id: "mel", name: "NB（メラゾーマ）" },
  { id: "jab", name: "弱1" },
];

function ids(query, moves, labelOf) {
  return N.filterMovesByName(moves || sample, query, labelOf).map((m) => m.id);
}

test("空欄と空白だけは全表示で、元の配列は変えない", () => {
  assert.deepEqual(ids(""), sample.map((m) => m.id));
  assert.deepEqual(ids("   "), sample.map((m) => m.id));
  assert.deepEqual(ids("\u3000"), sample.map((m) => m.id));
  assert.deepEqual(ids(null), sample.map((m) => m.id));
  assert.deepEqual(N.filterMovesByName(null, "スマ"), []);
  assert.equal(sample.length, 10);
  assert.equal(sample[0].name, "横スマッシュ");
});

test("ひらがなとカタカナ、全角と半角を同一視して横スマに絞る", () => {
  for (const q of ["よこすま", "ヨコスマ", "ﾖｺｽﾏ", "よこ　すま", "よこ すま", "ヨコスマッシュ", "横スマ"]) {
    assert.deepEqual(ids(q), ["fs"], q);
  }
  assert.deepEqual(ids("うえすま"), ["us"]);
  assert.deepEqual(ids("ウエスマ"), ["us"]);
  assert.deepEqual(ids("したすま"), ["ds"]);
  assert.deepEqual(ids("スマ"), ["fs", "us", "ds"]);
  assert.deepEqual(ids("よこきょう"), ["ft"]);
  assert.ok(!ids("よこすま").includes("us"));
  assert.ok(!ids("ヨコスマ").includes("ft"));
});

test("大文字小文字と全角英数、半角カナの技名も同じ文字として含む", () => {
  assert.deepEqual(ids("空n"), ["nair"]);
  assert.deepEqual(ids("空Ｎ"), ["nair"]);
  assert.deepEqual(ids("くうぜん"), ["fair"]);
  assert.deepEqual(ids("nb"), ["ko", "ore", "mel"]);
  assert.deepEqual(ids("ＮＢ"), ["ko", "ore", "mel"]);
  assert.deepEqual(ids("アッパー"), ["ko"]);
  assert.deepEqual(ids("ｱｯﾊﾟｰ"), ["ko"]);
  assert.deepEqual(ids("1").sort(), ["jab", "ore"]);
  assert.deepEqual(ids("１").sort(), ["jab", "ore"]);
  assert.deepEqual(ids("グレード"), ["ore"]);
  assert.deepEqual(ids("メラゾーマ"), ["mel"]);
  assert.deepEqual(ids("じゃく"), ["jab"]);
  assert.deepEqual(ids("ないよ"), []);
});

test("表示用のラベルで絞り、技名に無い文字は拾わない", () => {
  const moves = [{ id: "a", name: "シート名", label: "横スマッシュ" }];
  assert.deepEqual(ids("よこすま", moves, (m) => m.label), ["a"]);
  assert.deepEqual(ids("よこすま", moves), []);
  assert.deepEqual(ids("シート", moves), ["a"]);
});

test("勇者は「スマ」「よこすま」で横スマ系だけ、空欄は全技", () => {
  const hero = data.chars.find((c) => c.name === "勇者");
  const moves = hero.moves.filter((m) => m.category !== "grab");
  const names = (q) => N.filterMovesByName(moves, q).map((m) => m.name);
  assert.equal(names("").length, moves.length);
  assert.deepEqual(names("よこすま"), ["横スマッシュ"]);
  assert.deepEqual(names("ヨコスマ"), ["横スマッシュ"]);
  assert.deepEqual(names("ﾖｺｽﾏ"), ["横スマッシュ"]);
  const sma = names("スマ");
  assert.deepEqual(sma.filter((n) => n.includes("スマッシュ")).sort(), ["上スマッシュ", "下スマッシュ", "横スマッシュ"]);
  assert.ok(sma.every((n) => n.includes("スマ")));
  assert.equal(names("該当しない技名").length, 0);
});

test("カズヤの技名は、入っている文字だけで絞れ、読みを推測して足さない", () => {
  const kaz = data.chars.find((c) => c.name === "カズヤ");
  const moves = kaz.moves.filter((m) => m.category !== "grab");
  const names = (q) => N.filterMovesByName(moves, q).map((m) => m.name);
  assert.ok(names("風神").length >= 2);
  assert.ok(names("風神").every((n) => n.includes("風神")));
  assert.equal(names("しょうりゅうけん").length, 0);
  assert.ok(names("雷神拳").some((n) => n.includes("雷神拳")));
  assert.equal(names("").length, moves.length);
});
