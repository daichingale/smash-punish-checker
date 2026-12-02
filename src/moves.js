/* キャラごとの技名・ダメージ一覧。ブラウザ / Node 共通。
 * 技名は data.json に入っている文字列だけを使う。シートに無い名前は作らない。
 * ダメージの文は calc.formatHitboxes（既存ページと同じ。多段は各段のまま。合計は足さない）。
 */
(function (root) {
  "use strict";
  const SLOT_RE = /^(NB|横B|上B|下B|前B|後B)\d?/;
  const STRUCT_BIT = /^(弱|中|強|通常|地上|空中|着地|ボタン|コマンド|横強|スマッシュ|ホールド)$/;

  function stripMarkers(s) {
    return String(s || "").replace(/［(?:ボタン|コマンド)］/g, "").trim();
  }
  function parensOf(s) {
    const out = [];
    const re = /[（(]([^（）()]*)[）)]/g;
    let m;
    const text = String(s || "");
    while ((m = re.exec(text))) {
      const p = m[1].replace(/\s+/g, " ").trim();
      if (p) out.push(p);
    }
    return out;
  }
  function bitsOf(s) {
    return String(s || "").split(/[,、]/).map((x) => x.replace(/\s+/g, " ").trim()).filter(Boolean);
  }
  function normPlaceKey(v) {
    return String(v || "").trim().replace(/[（(]/g, "(").replace(/[）)]/g, ")").replace(/\s+/g, "");
  }
  function isPlaceOnly(v) {
    const s = normPlaceKey(v);
    return s === "地上" || s === "空中" || s === "地上・空中" || s === "通常" || s === "地上(空中)";
  }
  function isGroundOnly(v) { return normPlaceKey(v) === "地上"; }
  function isAirOnly(v) { return normPlaceKey(v) === "空中"; }
  function isStructuralBit(b) {
    const t = String(b || "").replace(/\s/g, "");
    if (!t) return true;
    if (STRUCT_BIT.test(t)) return true;
    if (/入力$/.test(t) && t.length <= 8) return true;
    return false;
  }
  function isStructuralText(s) {
    const bits = bitsOf(s);
    return bits.length > 0 && bits.every(isStructuralBit);
  }
  /** 弱・横スマ・NB など、種類の言葉だけでできているラベル。技名ではない */
  function isTypeOnlyLabel(s) {
    let t = stripMarkers(s).replace(/[（(][^（）()]*[）)]/g, "");
    t = t.replace(/\s/g, "");
    if (!t) return false;
    const stripped = t.replace(/弱攻撃|ダッシュ攻撃|横スマッシュ|上スマッシュ|下スマッシュ|立ち途中|強攻撃|しゃがみ|横スマ|上スマ|下スマ|横強|上強|下強|百裂|つかみ|空[前N後上下]\d*|前上|前下|後上|後下|前B|後B|横B|上B|下B|NB|ホールド|ボタン|コマンド|スマッシュ|通常|地上|空中|着地|弱|中|強|前|後|上|下|\d+|[・,、／/]/g, "");
    return stripped.length === 0;
  }
  function displayKind(type) {
    let s = stripMarkers(type).replace(/[（(][^（）()]*[）)]/g, " ");
    s = s.replace(/スマッシュ/g, "スマ");
    s = s.replace(/強攻撃/g, "強");
    s = s.replace(/\s*[,、]\s*/g, "・");
    s = s.replace(/\s+/g, " ").trim();
    s = s.replace(/・+/g, "・").replace(/^・|・$/g, "");
    return s;
  }
  /** 反撃チェックの種類チップと同じ順。つかみはそのうしろ */
  function kindRank(m) {
    if (!m) return 0;
    if (m.category === "grab") return 5;
    const name = m.name || "";
    if (m.category === "ground" && !/スマッシュ/.test(name) && m.input !== "command") return 0;
    if (m.category === "ground" && /スマッシュ/.test(name)) return 1;
    if (m.category === "aerial") return 2;
    if (m.category === "special" && m.input !== "command") return 3;
    if (m.category === "command" || m.input === "command") return 4;
    return 0;
  }

  function addNote(notes, s, name, kind) {
    const t = String(s || "").replace(/\s+/g, " ").trim();
    if (!t || notes.indexOf(t) >= 0) return;
    if (t === name || t === kind) return;
    notes.push(t);
  }
  function addStructuralNotes(notes, text, name, kind) {
    if (!text) return;
    if (isPlaceOnly(text) && !isGroundOnly(text) && !isAirOnly(text)) return;
    const bits = isStructuralText(text) || isGroundOnly(text) || isAirOnly(text) ? bitsOf(text) : [];
    for (let i = 0; i < bits.length; i++) addNote(notes, bits[i], name, kind);
  }

  /** 種類（横スマ、NB）と、シートにある技名。技名が無ければ name は空 */
  function describeMove(m) {
    m = m || {};
    const cat = m.category || "";
    const raw = stripMarkers(m.name);
    const group = String(m.group || "");
    const variant = String(m.variant || "").trim();
    const title = String(m.title || "").trim();
    const rank = kindRank(m);
    const notes = [];
    let kind = "";
    let name = "";

    if (cat === "grab" || raw === "つかみ") {
      kind = "つかみ";
    } else if (cat === "special") {
      const slot = (group.match(SLOT_RE) || raw.match(SLOT_RE) || [""])[0];
      kind = slot || "必殺";
      const fromGroup = parensOf(group).filter((p) => !isStructuralText(p) && !isPlaceOnly(p) && !isTypeOnlyLabel(p));
      const fromName = parensOf(raw).filter((p) => !isStructuralText(p) && !isPlaceOnly(p) && !isTypeOnlyLabel(p));
      if (variant && !isPlaceOnly(variant) && !isStructuralText(variant) && !isTypeOnlyLabel(variant)) name = variant;
      else if (fromGroup.length) name = fromGroup.join(" / ");
      else if (fromName.length) name = fromName.join(" / ");
      else if (title) name = title;
      else {
        const outside = stripMarkers(group || raw).replace(/[（(][^（）()]*[）)]/g, "").trim();
        const rest = slot && outside.indexOf(slot) === 0 ? outside.slice(slot.length).trim() : outside;
        if (rest && !isTypeOnlyLabel(rest) && !isPlaceOnly(rest)) name = rest;
      }
      parensOf(group).concat(parensOf(raw)).forEach((p) => addStructuralNotes(notes, p, name, kind));
      if (isGroundOnly(variant) || isAirOnly(variant)) addNote(notes, isGroundOnly(variant) ? "地上" : "空中", name, kind);
      else if (variant && isStructuralText(variant)) bitsOf(variant).forEach((b) => addNote(notes, b, name, kind));
    } else {
      const outside = raw.replace(/[（(][^（）()]*[）)]/g, " ").replace(/\s+/g, " ").trim();
      const proper = parensOf(raw).filter((p) => !isStructuralText(p) && !isPlaceOnly(p) && !isTypeOnlyLabel(p));
      if (!outside) {
        kind = cat === "aerial" ? "空中" : "地上";
        name = proper.join(" / ");
      } else if (isTypeOnlyLabel(outside)) {
        kind = displayKind(outside);
        name = proper.join(" / ");
      } else {
        kind = cat === "command" || m.input === "command" ? "コマンド" : cat === "aerial" ? "空中" : "地上";
        name = proper.length ? proper.join(" / ") : outside;
      }
      parensOf(raw).forEach((p) => {
        if (proper.indexOf(p) >= 0) return;
        addStructuralNotes(notes, p, name, kind);
      });
    }

    if (m.input === "button") addNote(notes, "ボタン", name, kind);
    else if (m.input === "command") addNote(notes, "コマンド", name, kind);
    if (m.strength) addNote(notes, m.strength, name, kind);
    if (m.material) addNote(notes, m.material, name, kind);
    if (m.landingVariant) addNote(notes, m.landingVariant, name, kind);
    else if (m.versionLabel) addNote(notes, m.versionLabel, name, kind);

    return { kind: kind || "—", name: name.trim(), note: notes.join(" · "), rank: rank };
  }

  function formatSpan(lo, hi) {
    if (lo == null || Number.isNaN(lo)) return "";
    if (hi == null || hi === lo || Number.isNaN(hi)) return String(lo);
    const a = Math.min(lo, hi);
    const b = Math.max(lo, hi);
    return a === b ? String(a) : a + "〜" + b;
  }
  function formatAdv(adv, advMin, advMax) {
    if (adv == null || Number.isNaN(adv)) return "";
    const sign = (n) => (n > 0 ? "+" : "") + n;
    const lo = advMin == null ? adv : advMin;
    const hi = advMax == null ? adv : advMax;
    if (lo === hi) return sign(adv);
    return sign(Math.min(lo, hi)) + "〜" + sign(Math.max(lo, hi));
  }

  /** 1キャラ分。並びは種類順、同じ種類の中はシートの順 */
  function buildRows(char, calc, o) {
    o = o || {};
    const form = { arsene: !!o.arsene, crit: !!o.crit, ink: !!o.ink };
    const list = ((char && char.moves) || []).map((m, i) => ({ m: m, i: i }));
    list.sort((a, b) => kindRank(a.m) - kindRank(b.m) || a.i - b.i);
    return list.map(({ m, i }) => {
      const d = describeMove(m);
      const book = o.officialNames || null;
      const official = !d.name && book && (m.category === "ground" || m.category === "aerial") && typeof book[m.name] === "string" ? book[m.name] : "";
      const frames = calc.listFrames(m, form);
      const hits = calc.formatHitboxes(m, !!o.oneOnOne, form);
      return {
        index: i,
        id: m.id,
        kind: d.kind,
        name: d.name || official,
        nameSrc: d.name ? "sheet" : official ? "wiki" : "",
        note: d.note,
        damage: hits && hits.text ? hits.text : "",
        startup: frames.startup == null || Number.isNaN(frames.startup) ? "" : String(frames.startup),
        total: formatSpan(frames.total, frames.totalMax),
        adv: formatAdv(frames.adv, frames.advMin, frames.advMax),
      };
    });
  }

  /** どの技にもシート上の技名が無いキャラ。表示名の配列 */
  function charactersMissingNames(chars) {
    const out = [];
    const list = chars || [];
    for (let i = 0; i < list.length; i++) {
      const moves = list[i].moves || [];
      if (!moves.length || moves.every((m) => !describeMove(m).name)) out.push(list[i].name);
    }
    return out;
  }

  function parseQuery(hash) {
    const q = new URLSearchParams(String(hash || "").replace(/^#/, ""));
    const cRaw = q.get("c");
    const c = cRaw != null && /^\d+$/.test(cRaw) ? +cRaw : 0;
    const ooRaw = q.get("oo");
    const oo = ooRaw === "1" ? true : ooRaw === "0" ? false : null;
    const slotRaw = q.get("slot") || "";
    const slot = /^[nsud][1-3]$/.test(slotRaw) ? slotRaw : "";
    return {
      c: c,
      oo: oo,
      arsene: q.get("ars") === "1",
      crit: q.get("crit") === "1",
      ink: q.get("ink") === "1",
      slot: slot,
    };
  }
  function serialize(s) {
    s = s || {};
    const p = new URLSearchParams();
    if (s.c) p.set("c", String(s.c));
    if (s.oo === true) p.set("oo", "1");
    else if (s.oo === false) p.set("oo", "0");
    if (s.arsene) p.set("ars", "1");
    if (s.crit) p.set("crit", "1");
    if (s.ink) p.set("ink", "1");
    if (s.slot && /^[nsud][1-3]$/.test(s.slot)) p.set("slot", s.slot);
    return p.toString();
  }

  const api = {
    describeMove, kindRank, buildRows, charactersMissingNames, parseQuery, serialize,
    isTypeOnlyLabel, displayKind,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.MoveList = api;
})(typeof window !== "undefined" ? window : globalThis);
