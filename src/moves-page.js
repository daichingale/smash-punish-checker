/* 技とダメージの画面。行の中身は MoveList、数値は PunishCalc */
(function () {
  "use strict";
  const L = window.MoveList;
  const C = window.PunishCalc;
  const N = window.Names;
  const Mii = window.MiiSlots;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const BLANK = "—";
  const OO_KEY = "punish.oo";
  const RECENT_KEY = "punish.recent";
  const parsed = L.parseQuery(location.hash);
  const state = parsed;
  state.oo = parsed.oo == null ? storedOo() : parsed.oo;
  let chars = [], pushNext = false;

  function storedOo() {
    try { return localStorage.getItem(OO_KEY) === "1"; } catch (e) { return false; }
  }
  function rememberOo(on) {
    try { localStorage.setItem(OO_KEY, on ? "1" : "0"); } catch (e) {}
  }
  function recent() {
    try { return JSON.parse(localStorage.getItem(RECENT_KEY) || "[]").filter((i) => chars[i]); }
    catch (e) { return []; }
  }
  function rememberChar(i) {
    try { localStorage.setItem(RECENT_KEY, JSON.stringify([i].concat(recent().filter((x) => x !== i)).slice(0, 8))); }
    catch (e) {}
  }
  function faceSrc(i) { return "fighters/" + i + "/1.webp"; }
  function blank(text) {
    return text ? esc(text) : `<span class="blank">${BLANK}</span>`;
  }
  function current() {
    if (!chars.length) return null;
    if (state.c < 0 || state.c >= chars.length) state.c = 0;
    return chars[state.c];
  }
  function rowsOf(ch) {
    const form = {
      oneOnOne: state.oo,
      arsene: state.arsene && ch.name === "ジョーカー",
      crit: state.crit && ch.name === "勇者",
      ink: state.ink && ch.name === "インクリング",
    };
    let moves = ch.moves || [];
    if (state.slot && Mii.isMiiName(ch.name)) moves = Mii.filterBySlot(moves, state.slot);
    const book = window.__MOVE_NAMES__ && window.__MOVE_NAMES__.chars ? window.__MOVE_NAMES__.chars[ch.name] : null;
    form.officialNames = book && book.names ? book.names : null;
    return L.buildRows({ moves: moves }, C, form);
  }
  function writeHash() {
    const next = L.serialize(state);
    const cur = L.serialize(L.parseQuery(location.hash));
    if (cur === next) { pushNext = false; return; }
    const url = next ? "#" + next : location.pathname + location.search;
    if (pushNext) history.pushState(null, "", url);
    else history.replaceState(null, "", url);
    pushNext = false;
  }
  function renderSlots(ch) {
    const el = $("slots");
    const on = Mii.isMiiName(ch.name);
    el.hidden = !on;
    if (!on) { el.innerHTML = ""; return; }
    el.innerHTML = `<span class="oolab">必殺番号</span>` + Mii.SLOTS.map((s) => `<button type="button" data-slot="${s.id}" aria-pressed="${state.slot === s.id}" aria-label="${esc(s.label)}">${esc(s.label)}</button>`).join("");
  }
  function render() {
    const ch = current();
    if (!ch) return;
    if (ch.name !== "ジョーカー") state.arsene = false;
    if (ch.name !== "勇者") state.crit = false;
    if (ch.name !== "インクリング") state.ink = false;
    if (!Mii.isMiiName(ch.name)) state.slot = "";
    rememberOo(state.oo);
    const rows = rowsOf(ch);
    const named = rows.filter((r) => r.name).length;
    const wikiNamed = rows.filter((r) => r.nameSrc === "wiki").length;
    const bits = [ch.name, rows.length + "技", "技名あり " + named + (wikiNamed ? "（うちWiki " + wikiNamed + "）" : "")];
    bits.push(state.oo ? "1on1補正あり（ダメージ×1.2）" : "1on1補正なし（基礎ダメージ）");
    if (ch.name === "ジョーカー") bits.push(state.arsene ? "アルセーヌ" : "アルセーヌなし");
    if (ch.name === "勇者") bits.push(state.crit ? "会心の一撃" : "会心なし");
    if (ch.name === "インクリング") bits.push(state.ink ? "インク切れ" : "インクあり");
    if (state.slot) bits.push("必殺 " + Mii.slotLabel(state.slot));
    const stale = ch.stale ? `<div class="banner">⚠ ${esc(ch.name)}: ${esc(ch.stale)}。数値はシート掲載時点のものです。</div>` : "";
    $("meta").innerHTML = stale + esc(bits.join(" · "));
    $("charBtn").innerHTML = `<img class="face" src="${faceSrc(state.c)}" alt="" width="40" height="40"><span class="nm">${esc(ch.name)}</span>${ch.stale ? `<span class="st" title="データが古い可能性">⚠</span>` : ""}<span class="dd">▾</span>`;
    $("charBtn").setAttribute("aria-label", "キャラ " + ch.name);
    $("ooOff").setAttribute("aria-pressed", state.oo ? "false" : "true");
    $("ooOn").setAttribute("aria-pressed", state.oo ? "true" : "false");
    $("ars").hidden = ch.name !== "ジョーカー";
    $("crit").hidden = ch.name !== "勇者";
    $("ink").hidden = ch.name !== "インクリング";
    $("arsOff").setAttribute("aria-pressed", state.arsene ? "false" : "true");
    $("arsOn").setAttribute("aria-pressed", state.arsene ? "true" : "false");
    $("critOff").setAttribute("aria-pressed", state.crit ? "false" : "true");
    $("critOn").setAttribute("aria-pressed", state.crit ? "true" : "false");
    $("inkOff").setAttribute("aria-pressed", state.ink ? "false" : "true");
    $("inkOn").setAttribute("aria-pressed", state.ink ? "true" : "false");
    renderSlots(ch);
    document.title = ch.name + "の技とダメージ — スマブラSP 確定反撃チェッカー";
    if (!rows.length) {
      $("body").innerHTML = `<tr><td class="empty" colspan="6">該当する技がありません。</td></tr>`;
    } else {
      $("body").innerHTML = rows.map((r) => {
        const advCls = r.adv === "" ? "" : r.adv.startsWith("+") ? "pos" : r.adv.startsWith("-") ? "neg" : "zero";
        const note = r.note ? `<span class="note">${esc(r.note)}</span>` : "";
        return `<tr><th class="col-kind" scope="row"><span class="kind">${esc(r.kind)}</span>${note}</th>` +
          `<td class="col-name${r.nameSrc === "wiki" ? " wk" : ""}">${blank(r.name)}</td>` +
          `<td class="col-dmg">${blank(r.damage)}</td>` +
          `<td class="col-num">${blank(r.startup)}</td>` +
          `<td class="col-num">${blank(r.total)}</td>` +
          `<td class="col-num ${advCls}">${blank(r.adv)}</td></tr>`;
      }).join("");
    }
    const srcEl = $("nameSrc");
    if (srcEl) {
      const s = N.officialSource(window.__MOVE_NAMES__, ch.name);
      srcEl.innerHTML = s
        ? `このキャラの通常ワザ名の出典: <a href="${esc(s.url)}" target="_blank" rel="noopener">大乱闘スマッシュブラザーズWiki「${esc(s.page)}」</a>`
        : "このキャラは、出典を確かめられた通常ワザ名がまだありません。";
    }
    writeHash();
  }
  function tile(i) {
    const c = chars[i];
    const on = i === state.c ? " on" : "";
    return `<button type="button" class="ch${on}" data-i="${i}" aria-label="${esc(c.name)}"><img src="${faceSrc(i)}" alt="" width="64" height="64" loading="lazy"><span class="nm">${esc(c.name)}</span><span class="no">${esc(N.charNo(c))}${c.stale ? `<span class="st" title="データが古い可能性">⚠</span>` : ""}</span></button>`;
  }
  function renderPicker() {
    const raw = $("pkQ").value.trim();
    const qv = N.norm(raw);
    const all = chars.map((c, i) => i);
    const hit = qv ? all.filter((i) => N.haystack(chars[i]).includes(qv) || N.charNo(chars[i]).replace("'", "") === qv) : all;
    let h = "";
    if (!qv) {
      const r = recent();
      if (r.length) h += `<h3>最近使ったキャラ</h3><div class="recents">${r.map((i) => tile(i)).join("")}</div>`;
      h += `<h3>全キャラ（${chars.length}）</h3>`;
    }
    h += hit.length ? `<div class="grid">${hit.map((i) => tile(i)).join("")}</div>` : `<p class="empty">「${esc(raw)}」に一致するキャラはいません。読み・英語名・ファイター番号でも探せます。</p>`;
    h += `<p class="pkNote">⚠ はシートの最終更新が最後の調整より前です。</p>`;
    $("pkBody").innerHTML = h;
  }
  function openPicker() {
    $("pkQ").value = "";
    $("picker").hidden = false;
    document.body.classList.add("noscroll");
    renderPicker();
    setTimeout(() => $("pkQ").focus(), 30);
  }
  function closePicker() {
    $("picker").hidden = true;
    document.body.classList.remove("noscroll");
  }
  function bind() {
    $("charBtn").onclick = openPicker;
    $("pkClose").onclick = closePicker;
    $("pkQ").oninput = renderPicker;
    $("pkQ").onkeydown = (e) => {
      if (e.key === "Enter") { const b = $("pkBody").querySelector(".ch"); if (b) b.click(); }
    };
    $("pkBody").onclick = (e) => {
      const b = e.target.closest(".ch");
      if (!b) return;
      const i = +b.dataset.i;
      state.c = i;
      rememberChar(i);
      pushNext = true;
      closePicker();
      $("scroll").scrollTop = 0;
      render();
    };
    $("oo").onclick = (e) => {
      const b = e.target.closest("[data-oo]");
      if (!b) return;
      const on = b.dataset.oo === "1";
      if (state.oo === on) return;
      state.oo = on;
      rememberOo(on);
      pushNext = true;
      render();
    };
    $("ars").onclick = (e) => {
      const b = e.target.closest("[data-ars]");
      if (!b) return;
      state.arsene = b.dataset.ars === "1";
      pushNext = true;
      render();
    };
    $("crit").onclick = (e) => {
      const b = e.target.closest("[data-crit]");
      if (!b) return;
      state.crit = b.dataset.crit === "1";
      pushNext = true;
      render();
    };
    $("ink").onclick = (e) => {
      const b = e.target.closest("[data-ink]");
      if (!b) return;
      state.ink = b.dataset.ink === "1";
      pushNext = true;
      render();
    };
    $("slots").onclick = (e) => {
      const b = e.target.closest("[data-slot]");
      if (!b) return;
      state.slot = Mii.toggleSlot(state.slot, b.dataset.slot);
      pushNext = true;
      render();
    };
    window.addEventListener("hashchange", () => {
      const n = L.parseQuery(location.hash);
      const prevOo = state.oo;
      Object.assign(state, n);
      if (n.oo == null) state.oo = prevOo;
      else rememberOo(state.oo);
      render();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !$("picker").hidden) closePicker();
    });
  }
  function boot(data) {
    chars = data.chars || [];
    bind();
    render();
  }
  function load() {
    const tries = ["data.json", "../data/data.json"];
    (async () => {
      if (window.__DATA__) return window.__DATA__;
      for (const url of tries) {
        try { const r = await fetch(url); if (r.ok) return await r.json(); } catch (e) {}
      }
      throw new Error("no data");
    })().then(boot).catch(() => { $("meta").textContent = "フレームデータを読み込めませんでした。"; });
  }
  load();
})();
