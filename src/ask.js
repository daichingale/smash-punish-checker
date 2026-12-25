/* 文章で聞く反撃相談。質問文を読み取り、src/calc.js の計算結果だけで答える。
 * ブラウザと Node の両方で動く。数値は calc.js / data.json の結果だけを使い、作らない。
 * 質問文は保存しない（記録しない）。外部への送信もしない。 */
(function (root) {
  "use strict";
  const isNode = typeof module !== "undefined" && module.exports;
  const C = isNode ? require("./calc.js") : root.PunishCalc;
  const N = isNode ? require("./names.js") : root.Names;

  const norm = N.norm;
  // 質問文の正規化。names.js の norm に加えて、句読点と疑問符を落とす
  const qnorm = (s) => norm(String(s == null ? "" : s).replace(/[\u30FC\u2015\u2010-\u2014\uFF70]/g, "")).replace(/[?？!！。、,，｢｣「」『』・:：;；~〜…]/g, "");

  const EXAMPLES = [
    "クラウドの空後ガードしたらヨッシーで何が入る？",
    "マリオのガーキャン最速は？",
    "クラウドの空後ガードしたらヨッシーの掴み間に合う？",
  ];

  /* ---------- キャラ名 ---------- */
  const EXTRA_CHAR = {
    "ゼニガメ": "ポケモントレーナー ぽけもんとれーなー pokemontrainer",
    "フシギソウ": "ふしぎそう",
    "リザードン": "りざーどん",
    "ドンキーコング": "ドンキー どんきー",
    "キャプテン・ファルコン": "ファルコン ふぁるこん",
    "ドクターマリオ": "Dr.マリオ ドクター",
    "ホムラ": "ホムラヒカリ",
    "スティーブ／アレックス": "すてぃーぶ あれっくす スティーブ アレックス",
    "ベレト／ベレス": "べれと べれす ベレト ベレス",
  };
  function charEntries(chars) {
    const out = [];
    chars.forEach((c, idx) => {
      const words = [c.name, c.name.replace(/[／/].*$/, "")];
      String(N.READ[c.name] || "").split(/\s+/).forEach((w) => w && words.push(w));
      Object.keys(N.ALIAS).forEach((k) => { if (c.name.includes(k)) String(N.ALIAS[k]).split(/\s+/).forEach((w) => w && words.push(w)); });
      String(EXTRA_CHAR[c.name] || "").split(/\s+/).forEach((w) => w && words.push(w));
      const seen = {};
      words.forEach((w) => {
        const t = norm(w);
        if (!t || t.length < 2 || seen[t]) return;
        seen[t] = true;
        out.push({ t: t, idx: idx });
      });
    });
    out.sort((a, b) => b.t.length - a.t.length);
    return out;
  }

  /* ---------- 技の呼び方 ---------- */
  // key ごとに、質問文に出る呼び方（正規化前の表記で書く）
  const MOVE_WORDS = {
    jab: ["弱攻撃", "弱1", "弱", "ジャブ"],
    jab2: ["弱2"],
    jab3: ["弱3"],
    da: ["ダッシュ攻撃", "DA"],
    ftilt: ["横強攻撃", "横強", "よこきょう"],
    utilt: ["上強攻撃", "上強", "うえきょう"],
    dtilt: ["下強攻撃", "下強", "したきょう"],
    fsmash: ["横スマッシュ攻撃", "横スマッシュ", "横スマ", "よこすま", "Fスマ"],
    usmash: ["上スマッシュ攻撃", "上スマッシュ", "上スマ", "うえすま"],
    dsmash: ["下スマッシュ攻撃", "下スマッシュ", "下スマ", "したすま"],
    nair: ["ニュートラル空中攻撃", "空中ニュートラル", "空N", "くうえぬ", "NAir"],
    fair: ["前空中攻撃", "空中前", "空前", "くうぜん"],
    bair: ["後空中攻撃", "空中後ろ", "空中後", "空後", "くうご"],
    uair: ["上空中攻撃", "空中上", "空上", "くうじょう"],
    dair: ["下空中攻撃", "空中下", "空下", "くうか"],
    nb: ["通常必殺ワザ", "通常必殺技", "通常必殺", "NB"],
    sideb: ["横必殺ワザ", "横必殺技", "横必殺", "横B"],
    upb: ["上必殺ワザ", "上必殺技", "上必殺", "上B"],
    downb: ["下必殺ワザ", "下必殺技", "下必殺", "下B"],
    grab: ["つかみ攻撃", "つかみ", "掴み", "グラブ", "grab"],
  };
  const starts = (p) => (m) => String(m.name || "").startsWith(p);
  const MOVE_MATCH = {
    jab: (m) => m.category === "ground" && (/^弱1/.test(m.name) || /^弱 \(/.test(m.name) || m.name === "弱"),
    jab2: (m) => m.category === "ground" && /^弱2/.test(m.name),
    jab3: (m) => m.category === "ground" && /^弱3/.test(m.name),
    da: (m) => /^ダッシュ攻撃/.test(m.name),
    ftilt: starts("横強"), utilt: starts("上強"), dtilt: starts("下強"),
    fsmash: starts("横スマッシュ"), usmash: starts("上スマッシュ"), dsmash: starts("下スマッシュ"),
    nair: (m) => m.category === "aerial" && /^空N/.test(m.name),
    fair: (m) => m.category === "aerial" && /^空前/.test(m.name),
    bair: (m) => m.category === "aerial" && /^空後/.test(m.name),
    uair: (m) => m.category === "aerial" && /^空上/.test(m.name),
    dair: (m) => m.category === "aerial" && /^空下/.test(m.name),
    nb: (m) => m.category === "special" && /^NB/.test(m.group || ""),
    sideb: (m) => m.category === "special" && /^横B/.test(m.group || ""),
    upb: (m) => m.category === "special" && /^上B/.test(m.group || ""),
    downb: (m) => m.category === "special" && /^下B/.test(m.group || ""),
    grab: (m) => m.category === "grab",
  };
  const MOVE_LABEL = {
    jab: "弱", jab2: "弱2", jab3: "弱3", da: "ダッシュ攻撃", ftilt: "横強", utilt: "上強", dtilt: "下強",
    fsmash: "横スマッシュ", usmash: "上スマッシュ", dsmash: "下スマッシュ", nair: "空N", fair: "空前", bair: "空後",
    uair: "空上", dair: "空下", nb: "NB", sideb: "横B", upb: "上B", downb: "下B", grab: "つかみ",
  };

  function moveWordEntries() {
    const out = [];
    Object.keys(MOVE_WORDS).forEach((k) => MOVE_WORDS[k].forEach((w) => { const t = norm(w); if (t) out.push({ t: t, key: k }); }));
    out.sort((a, b) => b.t.length - a.t.length);
    return out;
  }
  const MOVE_ENTRIES = moveWordEntries();

  /* ---------- 表示用の技名（app.js の shortName と同じ考え方） ---------- */
  function shortName(m) {
    if (m.category === "special") {
      const v = m.variant || "";
      const base = v && !/^(地上|空中|地上・空中|通常|地上\s*\(空中\))$/.test(v) ? v : (m.title || "");
      const place = /^(地上|空中)$/.test(v) ? v : "";
      const ver = m.landingVariant ? "着地" : (m.versionLabel || "");
      const extra = [place, ver, m.strength].filter(Boolean).filter((x, i, arr) => arr.indexOf(x) === i).join("・");
      return m.group + (base ? " " + base : "") + (extra ? "（" + extra + "）" : "");
    }
    return String(m.name || "").replace(/［(ボタン|コマンド)］$/, "");
  }
  function moveLabel(ch, m, book) {
    const off = N.officialMoveName(book, ch.name, m);
    const s = shortName(m);
    return off && off !== s ? s + "（" + off + "）" : s;
  }

  const hasHit = (m) => m.rows.some((r) => r.active && (r.damage == null || Math.max.apply(null, r.damage) > 0));
  function matOf(ch, chosen) {
    if (!ch.materials || !ch.materials.length) return null;
    if (chosen && ch.materials.includes(chosen)) return chosen;
    return ch.materials[1] || ch.materials[0];
  }
  function attackMoves(ch, mat) {
    return ch.moves.filter((m) => m.category !== "grab" && hasHit(m) && (!mat || !m.material || m.material === mat));
  }
  function ownMoves(ch, mat) {
    return ch.moves.filter((m) => !mat || !m.material || m.material === mat);
  }

  /* ---------- 文字列の中の当たりを、長い順に重ならないように拾う ---------- */
  function findAll(text, entries, taken) {
    const hits = [];
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      let from = 0;
      while (from <= text.length - e.t.length) {
        const at = text.indexOf(e.t, from);
        if (at < 0) break;
        const end = at + e.t.length;
        let clash = false;
        for (let j = at; j < end; j++) if (taken[j]) { clash = true; break; }
        if (!clash) {
          hits.push(Object.assign({ start: at, end: end }, e));
          for (let j = at; j < end; j++) taken[j] = true;
        }
        from = at + 1;
      }
    }
    hits.sort((a, b) => a.start - b.start);
    return hits;
  }

  /* ---------- 読み取り ---------- */
  function parse(text, data, book, ctx) {
    ctx = ctx || {};
    const chars = data.chars;
    const t = qnorm(text);
    const taken = new Array(t.length).fill(false);
    const charHits = findAll(t, charEntries(chars), taken).map((h) => ({ start: h.start, end: h.end, idx: h.idx, text: h.t }));
    // 公式ワザ名は、出てきたキャラのぶんだけ照合する（同じ名前が別キャラにもあるため）
    const officialEntries = [];
    const scope = {};
    charHits.forEach((h) => { scope[h.idx] = true; });
    if (ctx.attacker != null) scope[ctx.attacker] = true;
    if (ctx.defender != null) scope[ctx.defender] = true;
    Object.keys(scope).forEach((k) => {
      const idx = +k;
      const ch = chars[idx];
      const names = book && book.chars && book.chars[ch.name] && book.chars[ch.name].names;
      if (!names) return;
      Object.keys(names).forEach((rowName) => {
        const nm = names[rowName];
        if (typeof nm !== "string" || !nm) return;
        // 「スマッシュ斬り → 二段スマッシュ斬り」のような表記は矢印で分けて、それぞれで当てる
        nm.split(/→|、|\//).forEach((part) => {
          const tt = norm(part);
          if (tt.length < 2) return;
          officialEntries.push({ t: tt, official: nm, rowName: rowName, owner: idx });
        });
      });
    });
    officialEntries.sort((a, b) => b.t.length - a.t.length);
    const generic = findAll(t, MOVE_ENTRIES, taken).map((h) => ({ start: h.start, end: h.end, key: h.key, text: h.t }));
    const official = findAll(t, officialEntries, taken).map((h) => ({ start: h.start, end: h.end, official: h.official, rowName: h.rowName, owner: h.owner, text: h.t }));
    const moveHits = generic.concat(official).sort((a, b) => a.start - b.start);
    return { text: t, chars: charHits, moves: moveHits };
  }

  /* ---------- 役割（攻撃側＝ガードされる技の持ち主、防御側＝返す側） ---------- */
  const DEF_AFTER = /^(デ|ナラ|ガ|モ|ハ|ノヘンジ|ノカエシ|ノハンゲキ|ガヘン|デヘンジ|デハンゲキ|デヘン|デハ|ナラバ)/;
  const DEF_BEFORE = /(ジブンハ|ジブンガ|ジブンノ|ワタシハ|コチラハ)$/;
  const ATT_AFTER = /^(ニタイシテ|ニタイシ|ニハ|ヘノ|ニ|ヘ|ヲアイテニ|ガアイテ|ノワザ|ヲガド|ヲ防|ノコウゲキ|カラ|ニタイ)/;
  const ATT_BEFORE = /(アイテハ|アイテガ|アイテノ)$/;

  const GUARD_AFTER_MOVE = /^(ヲ|ハ|モ)?(ガドシタラ|ガドシテ|ガドシタ|ガドスル|ヲガド|ガド|ヲ防|ニ対シテ|ニタイシテ|ニ反撃|ニハンゲキ|ヘノ反撃|ニハ反撃)/;
  function assignRoles(p, ctx) {
    const t = p.text;
    const cs = p.chars;
    const roles = cs.map(() => null);
    const ownerCharOf = (m) => {
      if (m.owner != null) return cs.findIndex((c) => c.idx === m.owner);
      let prev = -1;
      cs.forEach((c, i) => { if (c.end <= m.start) prev = i; });
      if (prev >= 0 && /^ノ/.test(t.slice(cs[prev].end, m.start)) && m.start - cs[prev].end <= 1) return prev;
      return -1;
    };
    // 「〜ガードしたら」の直前にある技が、ガードされる技（持ち主が攻撃側）
    let guarded = -1;
    p.moves.forEach((m, i) => { if (guarded < 0 && GUARD_AFTER_MOVE.test(t.slice(m.end, m.end + 8))) guarded = i; });
    const guardedOwner = guarded >= 0 ? ownerCharOf(p.moves[guarded]) : -1;
    cs.forEach((c, i) => {
      const after = t.slice(c.end, c.end + 6);
      const before = t.slice(Math.max(0, c.start - 5), c.start);
      const owns = p.moves.filter((m) => ownerCharOf(m) === i);
      if (DEF_BEFORE.test(before)) roles[i] = "def";
      else if (ATT_BEFORE.test(before)) roles[i] = "att";
      else if (guardedOwner >= 0 && owns.length) roles[i] = i === guardedOwner ? "att" : "def";
      else if (/ガドシタ$/.test(before)) roles[i] = "def";
      else if (owns.length) {
        // 「ガードしたら」より後ろで技を持つキャラは返す側（「〜ガードしたらヨッシーの掴み…」）
        const afterGuard = owns.some((m) => /ガドシ(タラ|テ|タトキ|タ場合)/.test(t.slice(0, m.start)));
        roles[i] = afterGuard ? "def" : "att";
      }
      else if (/^ト/.test(after)) roles[i] = null;
      else if (DEF_AFTER.test(after)) roles[i] = "def";
    });
    // 「A対B」「A vs B」は左が自分（防御側）、右が相手（攻撃側）とする
    if (cs.length === 2 && roles[0] == null && roles[1] == null) {
      const mid = t.slice(cs[0].end, cs[1].start);
      if (/^(対|VS|V\.S\.?)$/.test(mid)) { roles[0] = "def"; roles[1] = "att"; }
    }
    let attacker = null, defender = null;
    const attIdx = [], defIdx = [], unkIdx = [];
    cs.forEach((c, i) => { (roles[i] === "att" ? attIdx : roles[i] === "def" ? defIdx : unkIdx).push(c.idx); });
    const uniq = (a) => a.filter((v, i) => a.indexOf(v) === i);
    const A = uniq(attIdx), Df = uniq(defIdx), U = uniq(unkIdx);
    if (A.length === 1) attacker = A[0];
    if (Df.length === 1) defender = Df[0];
    const rest = U.filter((v) => v !== attacker && v !== defender);
    if (attacker == null && defender != null && rest.length === 1) attacker = rest[0];
    else if (defender == null && attacker != null && rest.length === 1) defender = rest[0];
    else if (attacker == null && defender == null && rest.length === 2) {
      // 手がかりが無いときは、先に出たキャラを相手（攻撃側）とする
      attacker = rest[0]; defender = rest[1];
    }
    const mentioned = uniq(cs.map((c) => c.idx));
    return { attacker: attacker, defender: defender, mentioned: mentioned, single: mentioned.length === 1 ? mentioned[0] : null, ambiguousChars: A.length > 1 || Df.length > 1 || mentioned.length > 2 };
  }

  /* ---------- 技の特定 ---------- */
  function isAirVariant(m) { return !!(m.landingVariant || m.derivedAir || m.versionLabel === "空中"); }
  function resolveMove(hit, ch, mat, book, forAttack) {
    let list = forAttack ? attackMoves(ch, mat) : ownMoves(ch, mat);
    let cands;
    if (hit.official) {
      cands = list.filter((m) => m.name === hit.rowName);
    } else {
      const f = MOVE_MATCH[hit.key];
      cands = list.filter(f);
      if (hit.key === "grab" && !forAttack) cands = ch.moves.filter((m) => m.category === "grab");
    }
    // 同じ技の空中版は、地上版があるときは候補から外す
    const ground = cands.filter((m) => !isAirVariant(m));
    if (ground.length) cands = ground;
    // 同じ id の重複を除く
    const seen = {};
    cands = cands.filter((m) => { if (seen[m.id]) return false; seen[m.id] = true; return true; });
    return cands;
  }

  /* ---------- 書式 ---------- */
  const fmtAdv = (v) => (v > 0 ? "+" + v : String(v));
  function fmtSpan(harsh, loose) {
    if (loose == null || loose === harsh) return fmtAdv(harsh);
    return fmtAdv(Math.min(harsh, loose)) + "〜" + fmtAdv(Math.max(harsh, loose));
  }
  const tierWord = (tier) => (tier === "severe" ? "シビア" : tier === "easy" ? "余裕" : "");
  function dmgOf(move, o) {
    const h = C.formatHitboxes(move, !!(o && o.oneOnOne), o || {});
    return h && h.text ? h.text : "";
  }
  function dmgMax(move, o) {
    const h = C.formatHitboxes(move, !!(o && o.oneOnOne), o || {});
    return h && typeof h.max === "number" && !Number.isNaN(h.max) ? h.max : null;
  }
  function punishText(ch, it, o, book) {
    const d = dmgOf(it.move, o);
    const tw = tierWord(it.tier);
    return moveLabel(ch, it.move, book) + "（" + it.routeLabel + (d ? "、ダメージ" + d : "") + "、猶予" + fmtAdv(it.margin) + "F" + (tw ? "・" + tw : "") + "）";
  }
  function fastestSure(list) {
    for (let i = 0; i < list.length; i++) if (list[i].status === "sure") return list[i];
    return null;
  }
  function maxSure(list, o) {
    let chosen = null, cd = null;
    list.forEach((x) => {
      if (x.status !== "sure") return;
      const d = dmgMax(x.move, o);
      if (d == null) return;
      if (chosen == null || d > cd || (d === cd && x.need < chosen.need)) { chosen = x; cd = d; }
    });
    return chosen;
  }

  /* ---------- リンク ---------- */
  function hashFor(chars, me, opp, extra) {
    const p = new URLSearchParams();
    p.set("me", String(me));
    p.set("opp", String(opp));
    p.set("mode", "A");
    if (extra && extra.move) p.set("move", extra.move);
    if (extra && extra.mu) p.set("mu", "1");
    if (extra && extra.ps) p.set("ps", "1");
    if (extra && extra.oo) p.set("oo", "1");
    [["mm", me], ["mo", opp]].forEach(([k, idx]) => {
      const c = chars[idx];
      if (c && c.materials && c.materials.length) p.set(k, matOf(c, extra && extra.mat && extra.mat[idx]));
    });
    return "#" + p.toString();
  }

  /* ---------- 本体 ---------- */
  function answer(text, data, book, options) {
    const o0 = options || {};
    const ctx = o0.ctx || {};
    const chars = data.chars;
    const ps = /ジャスト/.test(String(text)) || !!o0.perfectShield;
    const base = { query: String(text == null ? "" : text), choices: [], lines: [], link: null, swap: null, notes: [] };
    const done = (x) => Object.assign(base, x);
    if (!qnorm(text)) return done({ kind: "empty", headline: "質問を入力してください。", lines: ["例: " + EXAMPLES[0]] });

    const p = parse(text, data, book, ctx);
    const t = p.text;
    const r = assignRoles(p, ctx);
    if (ctx.attacker != null) r.attacker = ctx.attacker;
    if (ctx.defender != null) r.defender = ctx.defender;
    if (ctx.attacker != null && r.defender === ctx.attacker) r.defender = null;
    if (ctx.defender != null && r.attacker === ctx.defender) r.attacker = null;

    const charChoices = (role, prompt) => chars.map((c, i) => ({ label: c.name, ctx: Object.assign({}, ctx, role === "att" ? { attacker: i } : { defender: i }) }))
      .filter((c) => (role === "att" ? c.ctx.attacker !== r.defender : c.ctx.defender !== r.attacker))
      .map((c) => Object.assign(c, { prompt: prompt }));

    const wantsKit = /ガキャン|ガドキャンセル|ガキャン|オオス|OOS/.test(t) && !/ガドシタラ|ヲガド|ガドシタ/.test(t);
    const wantsAdv = /コウチョクサ|ユウリ|フリ|ガドサレ|スキ|ナンフレ|フレム/.test(t) && !/ガキャン/.test(t);
    const wantsCheck = /マニアウ|マニアイ|アイマス|アウ\?*$|ハイリマス|ハイル|カクテイ|トドク|デキル|デキマス/.test(t);
    const wantsMatchup = /ネライメ|ハンゲキデキル|ナンデハンゲキ|ドウハンゲキ|ハンゲキハ|タイサク|マツメ|イチラン|ドレガハンゲキ|ハンゲキ/.test(t) || /タイ|VS/.test(t);

    // 技の当たりを持ち主ごとに分ける
    const ownerOf = (m) => {
      if (m.owner != null) return m.owner;
      // 直前のキャラとの間が「ノ」なら、そのキャラの技
      let prev = null;
      p.chars.forEach((c) => { if (c.end <= m.start) prev = c; });
      if (prev && /^ノ/.test(t.slice(prev.end, m.start)) && m.start - prev.end <= 1) return prev.idx;
      return null;
    };

    /* --- c) ガーキャン最速・返し一覧 --- */
    if (wantsKit && p.moves.filter((m) => m.key !== "grab" || !/ガキャン/.test(t.slice(Math.max(0, m.start - 5), m.start))).length === 0 || (wantsKit && p.moves.length === 0)) {
      let who = r.single;
      if (who == null && r.mentioned.length === 0) who = null;
      if (who == null && r.mentioned.length >= 1) {
        // 「マリオのガーキャン」のように持ち主が書いてあればそれ
        const c = p.chars.find((c) => /^ノ(ガキャン|ガドキャンセル|ガキャン)/.test(t.slice(c.end)));
        who = c ? c.idx : (ctx.defender != null ? ctx.defender : null);
      }
      if (ctx.defender != null && r.mentioned.length === 0) who = ctx.defender;
      if (who == null) {
        return done({ kind: "clarify", headline: "どのキャラのガーキャンですか？", choices: chars.map((c, i) => ({ label: c.name, ctx: { defender: i } })), choicePrompt: "どのキャラ？" });
      }
      return kitAnswer(base, chars, who, ps, o0, book);
    }

    /* --- 技がある質問 --- */
    if (p.moves.length) {
      // 攻撃側の技と、防御側の返し技を分ける
      let attHit = null, defHit = null;
      // 入れ替え・候補ボタンで自分と相手が決まっているときは、文中の持ち主より役割を優先する
      const forced = ctx.attacker != null && ctx.defender != null;
      const owned = p.moves.map((m) => ({ m: m, owner: forced ? null : ownerOf(m) }));
      // 役割が決まっていないキャラしか無い場合に備えて、攻撃側・防御側を推定
      let attacker = r.attacker, defender = r.defender;
      if (attacker == null && defender == null && r.single != null) {
        // 1キャラだけ。技がそのキャラのものなら、そのキャラは攻撃側（硬直差）か、返し側（ガーキャン）
        const c = p.chars[0];
        const ownsAny = owned.some((x) => x.owner === c.idx);
        if (ownsAny && !wantsAdv && p.moves.length >= 1 && /ガキャン|ヘンジ|カエス|ハンゲキ/.test(t) && owned.filter((x) => x.owner === c.idx).length === p.moves.length && p.moves.length === 1 && !/ガド/.test(t)) {
          defender = c.idx;
        } else attacker = c.idx;
      }
      owned.forEach((x) => {
        if (x.owner != null && x.owner === defender && x.owner !== attacker) { if (!defHit) defHit = x.m; else if (!attHit) attHit = x.m; }
        else if (x.owner != null && x.owner === attacker) { if (!attHit) attHit = x.m; else if (!defHit) defHit = x.m; }
      });
      const unowned = owned.filter((x) => x.owner == null).map((x) => x.m);
      unowned.forEach((m) => {
        if (!attHit) attHit = m;
        else if (!defHit) defHit = m;
      });
      // 「ヨッシーの掴み」が先に来て、攻撃側の技が後ろにある場合の入れ替えは owner で済んでいる
      if (defHit && !attHit && attacker != null && defender == null) { /* 返し技だけ */ }

      // 攻撃側が分からない
      if (attacker == null) {
        if (defender != null && defHit && !attHit) {
          // 自分の返し技だけ → ガーキャンの一覧へ
        }
        return done({ kind: "clarify", headline: "相手（ガードする技のキャラ）はどのキャラですか？", choices: charChoices("att", "相手は？"), choicePrompt: "どのキャラ？" });
      }
      const att = chars[attacker];
      const def = defender != null ? chars[defender] : null;
      const attMat = matOf(att, o0.mat && o0.mat[attacker]);
      if (!attHit) {
        return done({ kind: "clarify", headline: att.name + "のどの技ですか？", choices: [], choicePrompt: "どの技？" });
      }
      let attCands = ctx.attackMove ? att.moves.filter((m) => m.id === ctx.attackMove) : resolveMove(attHit, att, attMat, book, true);
      if (!attCands.length) {
        const label = attHit.official || MOVE_LABEL[attHit.key] || "";
        return done({ kind: "clarify", headline: att.name + "に「" + label + "」にあたる技が見つかりませんでした。どの技ですか？", choices: attackMoves(att, attMat).map((m) => ({ label: moveLabel(att, m, book), ctx: Object.assign({}, ctx, { attacker: attacker, attackMove: m.id }) })), choicePrompt: "どの技？" });
      }
      if (attCands.length > 1) {
        const label = attHit.official || MOVE_LABEL[attHit.key] || "";
        return done({ kind: "clarify", headline: att.name + "の「" + label + "」はどれですか？", choices: attCands.map((m) => ({ label: moveLabel(att, m, book) + (m.material ? "【" + m.material + "】" : ""), ctx: Object.assign({}, ctx, { attacker: attacker, attackMove: m.id }) })), choicePrompt: "どの技？" });
      }
      const move = attCands[0];

      // e) 硬直差だけ
      if (!def && (wantsAdv || (!defHit && defender == null)) && !defHit) {
        if (wantsAdv || !/反撃|ハンゲキ|ヘンジ|ナニスル|ナニガ|ナニ/.test(t)) return advAnswer(base, chars, attacker, move, ps, o0, book, defender);
      }
      if (!def) {
        return done({ kind: "clarify", headline: "返す側（自分）はどのキャラですか？", choices: charChoices("def", "自分は？").map((c) => ({ label: c.label, ctx: Object.assign({}, c.ctx, { attacker: attacker, attackMove: move.id }) })), choicePrompt: "どのキャラ？" });
      }
      return punishAnswer(base, chars, attacker, defender, move, defHit, ctx, ps, o0, book, wantsCheck);
    }

    /* --- d) 対キャラの反撃まとめ --- */
    if (r.mentioned.length === 2 || (r.attacker != null && r.defender != null)) {
      if (r.attacker != null && r.defender != null) return matchupAnswer(base, chars, r.attacker, r.defender, ps, o0, book);
    }
    if (r.mentioned.length === 1) {
      const only = r.single;
      if (r.defender === only || (r.attacker == null && r.defender == null)) {
        // 1キャラだけ。相手が分からない
        const askAtt = r.defender === only || /デ|ノ/.test(t);
        if (askAtt && r.attacker == null) {
          return done({ kind: "clarify", headline: chars[only].name + "は、どのキャラの技をガードしますか？", choices: chars.map((c, i) => ({ label: c.name, ctx: { defender: only, attacker: i } })).filter((c) => c.ctx.attacker !== only), choicePrompt: "相手はどのキャラ？" });
        }
      }
      if (r.attacker === only) {
        return done({ kind: "clarify", headline: chars[only].name + "の技を、どのキャラでガードしますか？", choices: chars.map((c, i) => ({ label: c.name, ctx: { attacker: only, defender: i } })).filter((c) => c.ctx.defender !== only), choicePrompt: "自分はどのキャラ？" });
      }
    }
    if (r.mentioned.length > 2) {
      return done({ kind: "unknown", headline: "キャラが3つ以上出てきたので、読み取れませんでした。", lines: ["自分と相手の2キャラで聞いてください。例: " + EXAMPLES[0]] });
    }
    return done({ kind: "unknown", headline: "うまく読み取れませんでした。", lines: ["キャラ名と技名を入れて聞いてください。例: " + EXAMPLES[0], "例: " + EXAMPLES[1]] });
  }

  function formFor(att, o0) {
    return { arsene: !!o0.arsene && att.name === "ジョーカー", crit: !!o0.crit && att.name === "勇者", ink: !!o0.ink && att.name === "インクリング" };
  }
  function commonNotes(ps, o0) {
    const n = ["密着が前提です。リーチと、ガードで押される距離は見ていません。"];
    if (ps) n.unshift("ジャストシールドした場合です。");
    return n;
  }

  function advAnswer(base, chars, attacker, move, ps, o0, book) {
    const att = chars[attacker];
    const a = C.shownAdvantage(move, Object.assign({ perfectShield: ps }, formFor(att, o0)));
    const label = moveLabel(att, move, book);
    const lines = [];
    let headline;
    if (!a.ok) {
      const why = C.shieldAdvantage(move, formFor(att, o0)).reason || "";
      headline = att.name + "の" + label + "は、ガード硬直差を計算できません（計算対象外）。";
      if (why) lines.push("理由: " + why);
    } else {
      headline = att.name + "の" + label + "をガードした側の有利は " + fmtSpan(a.harsh, a.loose) + "F です。";
      lines.push(a.harsh < 0 ? "マイナスなので、ガードした側が不利です。" : "プラスなので、ガードした側が有利です。");
      if (a.loose != null) lines.push("溜め・状況によって幅があります。");
    }
    // 相手が分かっていれば、そのキャラとの結果へ
    return Object.assign(base, { kind: "adv", headline: headline, lines: lines, notes: commonNotes(ps, o0), attacker: attacker, moveId: move.id });
  }

  function punishAnswer(base, chars, attacker, defender, move, defHit, ctx, ps, o0, book, wantsCheck) {
    const att = chars[attacker], def = chars[defender];
    const defMat = matOf(def, o0.mat && o0.mat[defender]);
    const opts = Object.assign({ perfectShield: ps, defenderMaterial: defMat, oneOnOne: !!o0.oneOnOne }, formFor(att, o0));
    const res = C.evaluate(att, move, def, opts);
    const label = moveLabel(att, move, book);
    const link = { hash: hashFor(chars, defender, attacker, { move: move.id, ps: ps, oo: !!o0.oneOnOne, mat: o0.mat }), label: "計算結果を画面で見る" };
    const swap = { label: "自分と相手を入れ替える", ctx: { attacker: defender, defender: attacker } };
    const notes = commonNotes(ps, o0);
    if (o0.oneOnOne) notes.push("ダメージは1on1補正ありです。");
    const out = { attacker: attacker, defender: defender, moveId: move.id, link: link, swap: swap, notes: notes };
    if (!res.adv.ok) {
      return Object.assign(base, out, { kind: "punish", headline: att.name + "の" + label + "は計算対象外です。", lines: [res.adv.reason || ""].filter(Boolean), swap: null });
    }
    const advTxt = fmtSpan(res.adv.primaryEff, res.adv.looseEff);
    const sure = res.list.filter((x) => x.status === "sure");
    const fast = fastestSure(res.list);
    const mx = maxSure(res.list, opts);
    const lines = [];
    lines.push("ガードした" + def.name + "の有利は " + advTxt + "F です。");

    // b) 返し技の指定
    let asked = null;
    if (defHit) {
      let cands;
      if (ctx.returnMove) cands = def.moves.filter((m) => m.id === ctx.returnMove);
      else if (defHit.key === "grab" && !defHit.official) {
        cands = res.list.filter((x) => x.route === "grab").map((x) => x.move);
      } else {
        const want = resolveMove(defHit, def, defMat, book, false);
        cands = want;
      }
      const ids = {};
      cands.forEach((m) => { ids[m.id] = true; });
      const hits = res.list.filter((x) => ids[x.move.id]);
      if (!hits.length) {
        const label2 = defHit.official || MOVE_LABEL[defHit.key] || "";
        const optsList = [];
        const seen = {};
        res.list.forEach((x) => { if (!seen[x.move.id]) { seen[x.move.id] = true; optsList.push({ label: moveLabel(def, x.move, book), ctx: Object.assign({}, ctx, { attacker: attacker, defender: defender, attackMove: move.id, returnMove: x.move.id }) }); } });
        return Object.assign(base, { kind: "clarify", headline: def.name + "の「" + label2 + "」は、ガードからの反撃の候補にありません。どの返しですか？", choices: optsList, choicePrompt: "どの返し？" });
      }
      // 同じ技が複数経路なら、いちばん猶予が大きいもの
      hits.sort((a, b) => b.margin - a.margin);
      asked = hits[0];
      if (hits.length > 1 && !ctx.returnMove && defHit.key !== "grab") {
        // 候補が複数（例: リミットの有無）なら選んでもらう
        const uniqMoves = hits.filter((x, i) => hits.findIndex((y) => y.move.id === x.move.id) === i);
        if (uniqMoves.length > 1) {
          return Object.assign(base, { kind: "clarify", headline: def.name + "の「" + (defHit.official || MOVE_LABEL[defHit.key] || "") + "」はどれですか？", choices: uniqMoves.map((x) => ({ label: moveLabel(def, x.move, book), ctx: Object.assign({}, ctx, { attacker: attacker, defender: defender, attackMove: move.id, returnMove: x.move.id }) })), choicePrompt: "どの返し？" });
        }
      }
    }

    if (asked) {
      const nm = moveLabel(def, asked.move, book);
      const tw = tierWord(asked.tier);
      let headline;
      if (asked.status === "sure") headline = "間に合います。" + def.name + "の" + nm + "（" + asked.routeLabel + "）は確定です" + (tw ? "（" + tw + "）" : "") + "。";
      else headline = "間に合いません。" + def.name + "の" + nm + "（" + asked.routeLabel + "）は確定しません。";
      lines.push(nm + "は必要" + asked.need + "F、猶予" + fmtAdv(asked.margin) + "Fです。");
      if (asked.status !== "sure" && asked.weakNote) lines.push(asked.weakNote + "。");
      if (asked.spanNote) lines.push(asked.spanNote + "で変わります。");
      const others = sure.filter((x) => x !== asked && x.move.id !== asked.move.id);
      if (others.length) {
        lines.push("ほかに間に合う返しは" + sure.length + "件。最速は" + punishText(def, fast, opts, book) + "。");
        if (mx && fast && !(mx.move === fast.move && mx.route === fast.route)) lines.push("ダメージ最大は" + punishText(def, mx, opts, book) + "。");
      } else if (asked.status !== "sure") {
        lines.push("ほかにも確定する返しはありません。");
      }
      return Object.assign(base, out, { kind: "check", headline: headline, lines: lines });
    }

    let headline;
    if (!fast) headline = "確定する反撃はありません。";
    else headline = "確定する反撃があります（" + sure.length + "件）。";
    if (fast) {
      lines.push("最速の返しは" + punishText(def, fast, opts, book) + "。");
      if (mx && !(mx.move === fast.move && mx.route === fast.route)) lines.push("ダメージ最大の返しは" + punishText(def, mx, opts, book) + "。");
      else if (mx) lines.push("最速の返しが、ダメージ最大でもあります。");
      const gc = sure.filter((x) => x.route !== "drop").length;
      lines.push("うちガーキャンは" + gc + "件、シールド解除からは" + (sure.length - gc) + "件です。");
    }
    return Object.assign(base, out, { kind: "punish", headline: headline, lines: lines });
  }

  function kitAnswer(base, chars, who, ps, o0, book) {
    const def = chars[who];
    const mat = matOf(def, o0.mat && o0.mat[who]);
    const kit = C.oosKit(def, { perfectShield: ps, defenderMaterial: mat });
    const gc = kit.filter((k) => k.route !== "drop");
    const lines = [];
    let headline;
    const word = (k) => k.label + "（" + C.ROUTE_LABEL[k.route] + "、必要" + k.need + "F）";
    if (!gc.length) headline = def.name + "のガーキャンの返しは、データから読み取れませんでした。";
    else {
      const best = gc.reduce((a, b) => (b.need < a.need ? b : a), gc[0]);
      const ties = gc.filter((k) => k.need === best.need);
      headline = def.name + "のガーキャンで最速の返しは" + ties.map((k) => k.label).join("・") + "（必要" + best.need + "F）です。";
    }
    if (gc.length) lines.push("ガーキャンの種類ごと: " + gc.map(word).join("、") + "。");
    const drop = kit.filter((k) => k.route === "drop");
    if (drop.length) lines.push("シールド解除からの最速は" + drop.map(word).join("、") + "。");
    lines.push("必要Fは、ガードした側の有利がこの数以上なら密着で間に合う、という数です。");
    const notes = ["発生が読めない技は入れていません。"];
    if (ps) notes.unshift("ジャストシールドした場合です。");
    return Object.assign(base, { kind: "kit", headline: headline, lines: lines, notes: notes, defender: who });
  }

  function matchupAnswer(base, chars, attacker, defender, ps, o0, book) {
    const att = chars[attacker], def = chars[defender];
    const attMat = matOf(att, o0.mat && o0.mat[attacker]);
    const defMat = matOf(def, o0.mat && o0.mat[defender]);
    const opts = Object.assign({ perfectShield: ps, defenderMaterial: defMat, oneOnOne: !!o0.oneOnOne }, formFor(att, o0));
    const g = C.matchupGlance(att, def, attackMoves(att, attMat), opts);
    const lines = [];
    const headline = def.name + "で" + att.name + "の技をガードした場合、確定する反撃がある技は" + g.sure.length + "件、確定なしは" + g.none.length + "件です。";
    g.sure.slice(0, 3).forEach((row, i) => {
      const b = row.best;
      let s = (i + 1) + ". " + att.name + "の" + moveLabel(att, row.move, book) + "（ガードした側の有利" + fmtAdv(row.adv) + "F）→ 最速は" + punishText(def, b, opts, book);
      if (row.max && !row.same) s += "、ダメージ最大は" + punishText(def, row.max, opts, book);
      lines.push(s);
    });
    if (g.sure.length > 3) lines.push("ほかに" + (g.sure.length - 3) + "件あります。一覧は「対キャラ早見」で見られます。");
    if (g.none.length) {
      const safest = g.none[g.none.length - 1];
      lines.push("確定なしのうち、ガードした側がいちばん不利なのは" + att.name + "の" + moveLabel(att, safest.move, book) + "（" + fmtAdv(safest.adv) + "F）です。");
    }
    if (g.skipped.length) lines.push("計算対象外の技が" + g.skipped.length + "件あります。");
    const notes = commonNotes(ps, o0);
    if (o0.oneOnOne) notes.push("ダメージは1on1補正ありです。");
    return Object.assign(base, {
      kind: "matchup", headline: headline, lines: lines, notes: notes, attacker: attacker, defender: defender,
      link: { hash: hashFor(chars, defender, attacker, { mu: true, ps: ps, oo: !!o0.oneOnOne, mat: o0.mat }), label: "対キャラ早見を画面で見る" },
      swap: { label: "自分と相手を入れ替える", ctx: { attacker: defender, defender: attacker } },
    });
  }

  const api = { answer: answer, parse: parse, EXAMPLES: EXAMPLES, shortName: shortName };
  if (isNode) module.exports = api;
  else root.PunishAsk = api;
})(typeof window !== "undefined" ? window : globalThis);
