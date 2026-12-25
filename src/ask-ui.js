/* 「文章で聞く反撃相談」の画面。読み取りと回答は src/ask.js。質問文は保存しない。 */
(function () {
  "use strict";
  const A = window.PunishAsk;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  let D = null, last = null;
  const box = $("ask");
  if (!box || !A) return;

  function currentOptions() {
    const o = {};
    const ps = $("ps");
    if (ps && ps.checked) o.perfectShield = true;
    try { o.oneOnOne = new URLSearchParams(location.hash.replace(/^#/, "")).get("oo") === "1" || (!/oo=/.test(location.hash) && localStorage.getItem("punish.oo") === "1"); } catch (e) { o.oneOnOne = false; }
    return o;
  }

  function renderChoices(a) {
    if (!a.choices || !a.choices.length) return "";
    const prompt = a.choicePrompt || "どれですか？";
    return '<p class="askPrompt">' + esc(prompt) + "</p>" +
      '<div class="askChoices" role="group" aria-label="' + esc(prompt) + '">' +
      a.choices.map((c, i) => '<button type="button" class="askChoice" data-choice="' + i + '">' + esc(c.label) + "</button>").join("") +
      "</div>";
  }

  function renderAnswer(a) {
    const out = $("askOut");
    let h = '<div class="askCard" data-kind="' + esc(a.kind) + '">';
    h += '<p class="askHead">' + esc(a.headline) + "</p>";
    if (a.lines && a.lines.length) h += '<ul class="askLines">' + a.lines.filter(Boolean).map((l) => "<li>" + esc(l) + "</li>").join("") + "</ul>";
    h += renderChoices(a);
    const acts = [];
    if (a.link) acts.push('<a class="askGo" href="' + esc(a.link.hash) + '">' + esc(a.link.label) + "</a>");
    if (a.swap) acts.push('<button type="button" class="askSwap" data-swap="1">⇄ ' + esc(a.swap.label) + "</button>");
    if (acts.length) h += '<div class="askActs">' + acts.join("") + "</div>";
    if (a.notes && a.notes.length && a.kind !== "empty" && a.kind !== "unknown") h += '<p class="askNote">' + a.notes.map(esc).join(" ") + "</p>";
    h += "</div>";
    out.innerHTML = h;
  }

  function run(text, ctx) {
    if (!D) return;
    const q = String(text == null ? "" : text).trim();
    last = { text: q, ctx: ctx || {} };
    const a = A.answer(q, D, window.__MOVE_NAMES__ || null, Object.assign(currentOptions(), { ctx: ctx || {} }));
    last.answer = a;
    renderAnswer(a);
  }

  function start(data) {
    D = data;
    const chips = $("askChips");
    chips.innerHTML = A.EXAMPLES.map((q, i) => '<button type="button" class="askChip" data-ex="' + i + '">' + esc(q) + "</button>").join("");
    $("askForm").addEventListener("submit", (e) => {
      e.preventDefault();
      run($("askQ").value, {});
    });
    chips.addEventListener("click", (e) => {
      const b = e.target.closest("[data-ex]");
      if (!b) return;
      const q = A.EXAMPLES[+b.dataset.ex];
      $("askQ").value = q;
      run(q, {});
    });
    $("askOut").addEventListener("click", (e) => {
      const c = e.target.closest("[data-choice]");
      if (c && last && last.answer) {
        const ch = last.answer.choices[+c.dataset.choice];
        if (ch) run(last.text, ch.ctx || {});
        return;
      }
      const s = e.target.closest("[data-swap]");
      if (s && last && last.answer && last.answer.swap) {
        run(last.text, last.answer.swap.ctx || {});
        return;
      }
      const go = e.target.closest("a.askGo");
      if (go) {
        // 同じハッシュなら hashchange が起きないので、結果まで自分で動かす
        const target = go.getAttribute("href");
        if (location.hash === target) {
          e.preventDefault();
          window.dispatchEvent(new HashChangeEvent("hashchange"));
        }
        const behavior = matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
        setTimeout(() => {
          const mv = new URLSearchParams(target.replace(/^#/, "")).get("move");
          const el = mv ? $("result") : $("matchup");
          if (el && !el.hidden) el.scrollIntoView({ behavior: behavior, block: "start" });
        }, 60);
      }
    });
  }

  if (window.__DATA__) start(window.__DATA__);
  else fetch("data.json").then((r) => r.json()).then(start);
})();
