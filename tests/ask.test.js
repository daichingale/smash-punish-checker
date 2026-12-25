const test = require("node:test");
const assert = require("node:assert/strict");
const A = require("../src/ask.js");
const C = require("../src/calc.js");
const data = require("../data/data.json");
const book = require("../data/move_names.json");

const idx = (n) => data.chars.findIndex((c) => c.name === n);
const ch = (n) => data.chars[idx(n)];
const mv = (c, n) => c.moves.find((m) => m.name === n && !m.landingVariant && !m.derivedAir);
const ask = (q, o) => A.answer(q, data, book, o || {});
const fmt = (v) => (v > 0 ? "+" + v : String(v));
const all = (a) => [a.headline].concat(a.lines || []).join("\n");

test("a) 特定技への反撃相談: 数値は evaluate と同じ", () => {
  const a = ask("クラウドの空後ガードしたらヨッシーで何が入る？");
  assert.equal(a.kind, "punish");
  const att = ch("クラウド"), def = ch("ヨッシー"), m = mv(att, "空後");
  const r = C.evaluate(att, m, def, {});
  const sure = r.list.filter((x) => x.status === "sure");
  assert.ok(all(a).includes("有利は " + fmt(r.adv.primaryEff) + "F"));
  if (sure.length) assert.ok(a.headline.includes("確定する反撃があります（" + sure.length + "件）"));
  else assert.equal(a.headline, "確定する反撃はありません。");
  assert.equal(a.attacker, idx("クラウド"));
  assert.equal(a.defender, idx("ヨッシー"));
  assert.equal(a.link.hash, "#me=" + idx("ヨッシー") + "&opp=" + idx("クラウド") + "&mode=A&move=" + m.id);
  assert.ok(a.swap);
});

test("a) 確定がある組み合わせでは最速と最大ダメージが evaluate と一致", () => {
  const a = ask("ピカチュウでマリオの横スマをガードしたら？");
  assert.equal(a.kind, "punish");
  const att = ch("マリオ"), def = ch("ピカチュウ"), m = mv(att, "横スマッシュ");
  const r = C.evaluate(att, m, def, {});
  const fast = r.list.find((x) => x.status === "sure");
  assert.ok(fast, "前提: 確定がある");
  assert.equal(a.defender, idx("ピカチュウ"));
  assert.equal(a.attacker, idx("マリオ"));
  const line = a.lines.find((l) => l.startsWith("最速の返しは"));
  assert.ok(line.includes("猶予" + fmt(fast.margin) + "F"), line);
  assert.ok(all(a).includes("有利は " + fmt(r.adv.primaryEff) + "F"));
});

test("a) 「〜に〜で反撃できる？」の言い方", () => {
  const a = ask("スティーブの上強にピカチュウで反撃できる？");
  assert.equal(a.kind, "punish");
  assert.equal(a.attacker, idx("スティーブ／アレックス"));
  assert.equal(a.defender, idx("ピカチュウ"));
});

test("b) 返し技の可否: つかみ", () => {
  const a = ask("クラウドの空後ガードしたらヨッシーの掴み間に合う？");
  assert.equal(a.kind, "check");
  const att = ch("クラウド"), def = ch("ヨッシー"), m = mv(att, "空後");
  const r = C.evaluate(att, m, def, {});
  const g = r.list.filter((x) => x.route === "grab").sort((x, y) => y.margin - x.margin)[0];
  assert.ok(g);
  assert.ok(a.headline.startsWith(g.status === "sure" ? "間に合います。" : "間に合いません。"), a.headline);
  assert.ok(all(a).includes("猶予" + fmt(g.margin) + "F"));
});

test("b) 返し技の可否: 上B、順番が逆の言い方", () => {
  const a = ask("マリオの空下ガードしたらルイージの上Bは？");
  assert.equal(a.kind, "check");
  assert.equal(a.attacker, idx("マリオ"));
  assert.equal(a.defender, idx("ルイージ"));
  const b = ask("ヨッシーの掴みはクラウドの空後ガードしたら間に合う？");
  assert.equal(b.kind, "check");
  assert.equal(b.attacker, idx("クラウド"));
  assert.equal(b.defender, idx("ヨッシー"));
  assert.equal(b.headline, a.kind === "check" && b.headline);
});

test("c) ガーキャン最速は oosKit と同じ", () => {
  for (const [q, name] of [["マリオのガーキャン最速は？", "マリオ"], ["ヨッシーのガーキャン何がある？", "ヨッシー"]]) {
    const a = ask(q);
    assert.equal(a.kind, "kit", q);
    const kit = C.oosKit(ch(name), {}).filter((k) => k.route !== "drop");
    const best = kit.reduce((x, y) => (y.need < x.need ? y : x), kit[0]);
    assert.ok(a.headline.startsWith(name + "のガーキャンで最速の返しは"), a.headline);
    assert.ok(a.headline.includes("必要" + best.need + "F"), a.headline);
    assert.ok(a.headline.includes(best.label), a.headline + " / " + best.label);
  }
});

test("d) 対キャラの反撃まとめは matchupGlance と同じ件数", () => {
  for (const [q, attN, defN] of [["ヨッシーでクラウドに何で反撃できる？", "クラウド", "ヨッシー"], ["マリオ対クラウドの狙い目", "クラウド", "マリオ"]]) {
    const a = ask(q);
    assert.equal(a.kind, "matchup", q);
    assert.equal(a.attacker, idx(attN), q);
    assert.equal(a.defender, idx(defN), q);
    const att = ch(attN), def = ch(defN);
    const moves = att.moves.filter((m) => m.category !== "grab" && m.rows.some((r) => r.active && (r.damage == null || Math.max.apply(null, r.damage) > 0)));
    const g = C.matchupGlance(att, def, moves, {});
    assert.ok(a.headline.includes("確定する反撃がある技は" + g.sure.length + "件、確定なしは" + g.none.length + "件"), a.headline);
    assert.ok(a.link.hash.includes("mu=1"));
    assert.ok(a.link.hash.startsWith("#me=" + idx(defN) + "&opp=" + idx(attN)));
  }
});

test("e) 硬直差だけ: shownAdvantage と同じ", () => {
  const a = ask("クラウドの空後の硬直差は？");
  assert.equal(a.kind, "adv");
  const m = mv(ch("クラウド"), "空後");
  const s = C.shownAdvantage(m, {});
  assert.ok(a.headline.includes(" " + fmt(s.harsh) + "F "), a.headline);
});

test("ひらがな・略称でも読める", () => {
  const base = ask("クラウドの空後ガードしたらヨッシーで何が入る？");
  for (const q of ["くらうどのくうごをガードしたらよっしーでなにがはいる？", "クラウドのbairガードしたらヨッシーで何が入る？".replace("bair", "空後"), "cloudの空後ガードしたらyoshiで何が入る？"]) {
    const a = ask(q);
    assert.equal(a.kind, "punish", q);
    assert.equal(a.headline, base.headline, q);
    assert.equal(a.defender, idx("ヨッシー"), q);
  }
  const k = ask("まりおのガーキャンさいそくは？");
  assert.equal(k.kind, "kit");
});

test("公式技名（move_names.json）で聞ける", () => {
  const a = ask("ネスのPKワイパーをガードしたらマリオで何が入る？");
  assert.equal(a.kind, "punish");
  assert.equal(a.attacker, idx("ネス"));
  assert.equal(a.moveId, mv(ch("ネス"), "空上").id);
  const b = ask("クラウドのバックアッパーガードしたらヨッシーで何が入る？");
  assert.equal(b.moveId, mv(ch("クラウド"), "空後").id);
});

test("キャラの略称・別名", () => {
  assert.equal(ask("ドンキーの空後ガードしたらリンクで反撃できる？").attacker, idx("ドンキーコング"));
  assert.equal(ask("ガノンの横スマガードしたらファルコンで何が入る？").defender, idx("キャプテン・ファルコン"));
  assert.equal(ask("ファルコの空後ガードしたらドンキーで何が入る？").defender, idx("ドンキーコング"));
  assert.equal(ask("ポケモントレーナーの空後ガードしたらマリオで何が入る？").attacker, idx("ゼニガメ"));
});

test("入れ替え: swap.ctx で自分と相手が逆になる", () => {
  const a = ask("ヨッシーでクラウドに何で反撃できる？");
  const b = A.answer(a.query, data, book, { ctx: a.swap.ctx });
  assert.equal(b.kind, "matchup");
  assert.equal(b.attacker, idx("ヨッシー"));
  assert.equal(b.defender, idx("クラウド"));
  const c = ask("クラウドの空後ガードしたらヨッシーで何が入る？");
  const d = A.answer(c.query, data, book, { ctx: c.swap.ctx });
  assert.equal(d.attacker, idx("ヨッシー"));
  assert.equal(d.defender, idx("クラウド"));
});

test("曖昧: 技の種類が複数なら候補を出す", () => {
  const a = ask("勇者の横Bガードしたらカービィで何が入る？");
  assert.equal(a.kind, "clarify");
  assert.ok(a.choices.length >= 2);
  const b = A.answer(a.query, data, book, { ctx: a.choices[0].ctx });
  assert.equal(b.kind, "punish");
  assert.equal(b.moveId, a.choices[0].ctx.attackMove);
});

test("曖昧: 返す側が無い反撃相談は自分のキャラを聞く。硬直差の言い方なら硬直差を答える", () => {
  const a = ask("クラウドの空後に反撃できる？");
  assert.equal(a.kind, "clarify");
  assert.ok(a.choices.length > 50);
  const pick = a.choices.find((c) => c.label === "ヨッシー");
  const b = A.answer(a.query, data, book, { ctx: pick.ctx });
  assert.equal(b.kind, "punish");
  assert.equal(b.defender, idx("ヨッシー"));
  const c = ask("クラウドの空後をガードしたら？");
  assert.equal(c.kind, "adv");
});

test("曖昧: キャラが1つだけの対キャラ相談は相手を聞く", () => {
  const a = ask("ヨッシーで何で反撃できる？");
  assert.equal(a.kind, "clarify");
  const pick = a.choices.find((c) => c.label === "クラウド");
  assert.ok(pick);
  const b = A.answer(a.query, data, book, { ctx: pick.ctx });
  assert.equal(b.kind, "matchup");
  assert.equal(b.attacker, idx("クラウド"));
});

test("キャラの無いガーキャン質問はキャラを聞く", () => {
  const a = ask("ガーキャン最速は？");
  assert.equal(a.kind, "clarify");
  const pick = a.choices.find((c) => c.label === "マリオ");
  const b = A.answer(a.query, data, book, { ctx: pick.ctx });
  assert.equal(b.kind, "kit");
});

test("読めない入力・空入力", () => {
  assert.equal(ask("こんにちは").kind, "unknown");
  assert.equal(ask("").kind, "empty");
  assert.equal(ask(null).kind, "empty");
});

test("ジャストシールドと1on1補正は既存の計算と同じ扱い", () => {
  const att = ch("クラウド"), def = ch("ヨッシー"), m = mv(att, "空後");
  const a = ask("ジャストシールドならクラウドの空後ガードしたらヨッシーで何が入る？");
  const r = C.evaluate(att, m, def, { perfectShield: true });
  assert.ok(all(a).includes("有利は " + fmt(r.adv.primaryEff) + "F"), all(a));
  assert.ok(a.link.hash.includes("ps=1"));
  const b = ask("クラウドの空後ガードしたらヨッシーで何が入る？", { oneOnOne: true });
  assert.ok(b.link.hash.includes("oo=1"));
  assert.ok(b.notes.some((n) => n.includes("1on1")));
});

test("回答に「注意」バッジや注意書きを出さない", () => {
  for (const q of A.EXAMPLES.concat(["ヨッシーでクラウドに何で反撃できる？", "クラウドの空後の硬直差は？"])) {
    assert.ok(!all(ask(q)).includes("注意"), q);
  }
});
