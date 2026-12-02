#!/usr/bin/env python3
"""通常ワザのSP公式ワザ名を data/move_names.json に作る。フレーム・ダメージには触らない。

出典: 大乱闘スマッシュブラザーズWiki（https://smashwiki.info/）
  - 「<ファイター> (SP)/ワザ」ページの {{ワザ名帯|キャラ=…|ワザ名=…}}（SPのワザ名）
  - 「<ファイター>」ページの「使用ワザの名称一覧」表のスマブラSP列（公式攻略本・公式紹介動画より引用、と明記）
採る条件（どれか欠けたら「—」のまま）:
  - ワザ名帯に脚注 <ref> が付いていない（「便宜上独自の名称」「誤植」などの注は全部はずす）
  - そのセクションに、そのファイターの名帯が1つだけ
  - 名称一覧の SP 列にも値があるときは、表記が一致する（食い違いは採らない）
  - シートの行とワザが1対1で対応する（弱1/弱2…は名帯の → の段数と行数が合うときだけ）
  - ダッシュファイターは自分の名帯か、自分の名称一覧（脚注なし）にあるものだけ
  - 「未公表」「?」・空文字・コメントアウト中の名帯は使わない
シートに技名がある行（必殺ワザ、カズヤの通常ワザなど）はシートのまま。このファイルは通常ワザだけ。

使い方: python3 scripts/build_move_names.py [--cache DIR] [--offline]
  --cache DIR  取得した wikitext を置く/読む場所（既定 .cache/smashwiki、git に入れない）
  --offline    キャッシュだけで作る
"""
import argparse, datetime, json, pathlib, re, sys, time, unicodedata, urllib.parse, urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
API = "https://smashwiki.info/api.php"
SITE = "https://smashwiki.info/"
UA = "smash-punish-checker move-name builder (+https://github.com/daichingale/smash-punish-checker)"

# data.json のキャラ名 -> (ワザページの持ち主, 名称一覧ページ, ワザ名帯の キャラ= 名)
def wiki_of(name):
    special = {
        "格闘Mii": ("Mii 格闘タイプ", "Mii 格闘タイプ", "Mii 格闘タイプ"),
        "剣術Mii": ("Mii 剣術タイプ", "Mii 剣術タイプ", "Mii 剣術タイプ"),
        "射撃Mii": ("Mii 射撃タイプ", "Mii 射撃タイプ", "Mii 射撃タイプ"),
        "クッパ Jr.": ("クッパJr.", "クッパJr.", "クッパJr."),
        "ベレト／ベレス": ("ベレト", "ベレト", "ベレト"),
        "スティーブ／アレックス": ("スティーブ", "スティーブ", "スティーブ"),
        "ゼニガメ": ("ゼニガメ", "ゼニガメ", "ポケモントレーナー"),
        "フシギソウ": ("フシギソウ", "フシギソウ", "ポケモントレーナー"),
        "リザードン": ("リザードン", "リザードン", "ポケモントレーナー"),
        # ダッシュファイター: 元ファイターのワザページに自分の名帯がある
        "ダークサムス": ("サムス", "ダークサムス", "ダークサムス"),
        "デイジー": ("ピーチ", "デイジー", "デイジー"),
        "ブラックピット": ("ピット", "ブラックピット", "ブラックピット"),
        "リヒター": ("シモン", "リヒター", "リヒター"),
        "ケン": ("リュウ", "ケン", "ケン"),
    }
    return special.get(name, (name, name, name))

ECHO = {"ダークサムス", "デイジー", "ブラックピット", "リヒター", "ケン"}

# シートの行名 -> ワザページの見出し
SECTION = {
    "ダッシュ攻撃": "ダッシュ攻撃", "横強": "横強攻撃", "上強": "上強攻撃", "下強": "下強攻撃",
    "横スマッシュ": "横スマッシュ攻撃", "上スマッシュ": "上スマッシュ攻撃", "下スマッシュ": "下スマッシュ攻撃",
    "空N": "通常空中攻撃", "空前": "前空中攻撃", "空後": "後空中攻撃", "空上": "上空中攻撃", "空下": "下空中攻撃",
    "空中ワイヤー": "空中ワイヤー",
}
NUMBERED = {"横強": "横強攻撃", "空前": "前空中攻撃", "空N": "通常空中攻撃"}
BAD_TEXT = re.compile(r"未公表|不明|仮称|独自|[?？]")


def fetch(title, cache, offline):
    fn = cache / (title.replace("/", "_") + ".json")
    if fn.exists():
        return json.loads(fn.read_text(encoding="utf-8"))
    if offline:
        return None
    q = urllib.parse.urlencode({"action": "parse", "page": title, "prop": "wikitext|revid", "format": "json",
                                "formatversion": "2", "redirects": "1"})
    req = urllib.request.Request(API + "?" + q, headers={"User-Agent": UA})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=90) as r:
                d = json.load(r)
            break
        except Exception as e:  # noqa
            if attempt == 2:
                print("fetch failed:", title, e, file=sys.stderr)
                return None
            time.sleep(3)
    if "parse" not in d:
        return None
    d["fetchedAt"] = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    cache.mkdir(parents=True, exist_ok=True)
    fn.write_text(json.dumps(d, ensure_ascii=False), encoding="utf-8")
    time.sleep(0.5)
    return d


def strip_comments(w):
    return re.sub(r"<!--.*?-->", "", w, flags=re.S)


def clean(s):
    s = re.sub(r"\[\[(?:[^|\]]*\|)?([^\]]*)\]\]", r"\1", s)
    s = re.sub(r"<br\s*/?>", " ", s)
    s = s.replace("'''", "").replace("''", "")
    s = s.replace("\"", "").replace("“", "").replace("”", "")
    s = re.sub(r"\s*→\s*", " → ", s)
    s = re.sub(r"\s*[/／]\s*", " / ", s)
    return re.sub(r"\s+", " ", s).strip()


def norm(s):
    s = re.sub(r"[\s\"“”・]", "", unicodedata.normalize("NFKC", s or ""))
    # A / B と B / A は同じ並び替えとして扱う
    return "/".join(sorted(s.split("/"))) if "/" in s and "→" not in s else s


def sections(w):
    """== 見出し == ごとの本文（=== 小見出し === は含めたまま）"""
    out = {}
    ms = list(re.finditer(r"^==([^=].*?)==\s*$", w, re.M))
    for i, m in enumerate(ms):
        end = ms[i + 1].start() if i + 1 < len(ms) else len(w)
        out.setdefault(m.group(1).strip(), w[m.end():end])
    return out


def bands(text):
    """[(キャラ名, ワザ名生テキスト)]。ワザ名に <ref> を含むものも返す（呼び出し側ではじく）"""
    out = []
    for m in re.finditer(r"\{\{ワザ名帯\|", text):
        i, depth = m.end(), 1
        while i < len(text) and depth:
            if text.startswith("{{", i):
                depth += 1; i += 2
            elif text.startswith("}}", i):
                depth -= 1; i += 2
            else:
                i += 1
        body = text[m.end():i - 2]
        km = re.search(r"キャラ=([^|]*)", body)
        nm = re.search(r"ワザ名=(.*)$", body, re.S)
        if not nm:
            continue
        chara = re.sub(r"\(SP\)$", "", (km.group(1) if km else "").strip()).strip()
        out.append((chara, nm.group(1).strip()))
    return out


def band_ok(raw):
    if "<ref" in raw or "{{" in raw:
        return None
    v = clean(raw)
    if not v or BAD_TEXT.search(v):
        return None
    return v


def name_table(w):
    """名称一覧表の {見出し: (SP列の値, 脚注あり?)}"""
    i = w.find("使用ワザの名称一覧")
    if i < 0:
        return {}
    j = w.find("{|", i)
    k = w.find("|}", j)
    if j < 0 or k < 0:
        return {}
    body = w[j + 2:k]
    rows = re.split(r"^\|-.*$", body, flags=re.M)
    ncols = None
    out = {}
    for r in rows:
        r = r.strip("\n")
        if not r.strip():
            continue
        cells = []
        for line in r.split("\n"):
            line = line.strip()
            if not line or line[0] not in "|!":
                if cells:
                    cells[-1] += " " + line
                continue
            parts = re.split(r"\|\||!!", re.sub(r"^(\|\||!!|\||!)", "", line))
            cells.extend(parts)
        parsed = []
        for c in cells:
            c = c.lstrip("!").strip()
            attrs, content = "", c
            # attr|content（[[..|..]] や {{..|..}} の中の | は除く）
            depth, cut = 0, -1
            for idx, ch in enumerate(c):
                if c.startswith("[[", idx) or c.startswith("{{", idx):
                    depth += 1
                elif c.startswith("]]", idx) or c.startswith("}}", idx):
                    depth -= 1
                elif ch == "|" and depth <= 0 and "=" in c[:idx]:
                    cut = idx; break
            if cut >= 0:
                attrs, content = c[:cut], c[cut + 1:]
            span = re.search(r"colspan\s*=\s*\"?(\d+)", attrs)
            parsed.append((int(span.group(1)) if span else 1, content.strip(), "bababa" in attrs))
        if not parsed:
            continue
        if ncols is None and r.lstrip().startswith("!") and not out:
            ncols = sum(s for s, _, _ in parsed[1:]) if len(parsed) > 1 else 1
            if any("スマブラ" in c for _, c, _ in parsed):
                continue
        label = clean(re.sub(r"<ref.*?(</ref>|/>)", "", parsed[0][1]))
        rest = parsed[1:]
        total = ncols or sum(s for s, _, _ in rest)
        col, val = 0, None
        for span, content, gray in rest:
            if col < total <= col + span:
                val = None if gray else content
            col += span
        if val is None:
            continue
        has_ref = "<ref" in val
        v = clean(re.sub(r"<ref[^>]*/>|<ref.*?</ref>", "", val, flags=re.S))
        if v:
            out[label] = (v, has_ref)
    return out


def jab_map(rows, value):
    """弱1..弱k と 百裂 を、名帯の → 段に対応づける。合わなければ {}"""
    segs = [s.strip() for s in value.split(" → ")]
    k = len([r for r in rows if re.fullmatch(r"弱\d", r)])
    if [r for r in rows if re.fullmatch(r"弱\d", r)] != ["弱%d" % (i + 1) for i in range(k)]:
        return {}
    rapid = "百裂" in rows
    branch = [i for i, s in enumerate(segs) if " or " in s]
    out = {}
    if len(branch) > 1:
        return {}
    if branch:
        p = branch[0]
        if not rapid or p + 1 != k:
            return {}
        left, right = [x.strip() for x in segs[p].split(" or ", 1)]
        for i in range(k - 1):
            out["弱%d" % (i + 1)] = segs[i]
        out["弱%d" % k] = left
        out["百裂"] = " → ".join([right] + segs[p + 1:])
        return out
    if rapid:
        if len(segs) != k + 2:
            return {}
        for i in range(k):
            out["弱%d" % (i + 1)] = segs[i]
        out["百裂"] = " → ".join(segs[k:])
        return out
    if k == 0 or len(segs) < k:
        return {}
    for i in range(k):
        out["弱%d" % (i + 1)] = segs[i]
    return out


def numbered_map(rows, base, value):
    """横強1..n / 空前1..n。段数が行数と同じときだけ"""
    ks = [r for r in rows if re.fullmatch(re.escape(base) + r"\d", r)]
    if not ks:
        return {}
    if ks != [base + str(i + 1) for i in range(len(ks))]:
        return {}
    segs = [s.strip() for s in value.split(" → ")]
    if len(segs) != len(ks):
        return {}
    return {base + str(i + 1): segs[i] for i in range(len(ks))}


def build(cache, offline):
    data = json.loads((ROOT / "data" / "data.json").read_text(encoding="utf-8"))
    out_chars, skipped, conflicts = {}, [], []
    for ch in data["chars"]:
        name = ch["name"]
        page_owner, table_page, band_chara = wiki_of(name)
        wp = fetch(page_owner + " (SP)/ワザ", cache, offline)
        mp = fetch(table_page, cache, offline)
        rows = [m["name"] for m in ch["moves"] if m["category"] in ("ground", "aerial")]
        if not wp:
            out_chars[name] = {"names": {}, "note": "ワザページなし"}
            continue
        w = strip_comments(wp["parse"]["wikitext"])
        secs = sections(w)
        table = name_table(strip_comments(mp["parse"]["wikitext"])) if mp else {}

        def section_value(title):
            text = secs.get(title)
            if text is None:
                return None, "見出しなし"
            bs = bands(text)
            if name in ECHO:
                mine = [raw for c, raw in bs if c == band_chara]
            else:
                mine = [raw for c, raw in bs if c not in ECHO]
            if len(mine) > 1:
                return None, "名帯が複数"
            tv = table.get(title)
            if not mine:
                # ダッシュファイターで共通セクション: 自分の名称一覧（脚注なし）だけ
                if name in ECHO and tv and not tv[1] and not BAD_TEXT.search(tv[0]):
                    return tv[0], None
                return None, "名帯なし"
            v = band_ok(mine[0])
            if v is None:
                return None, "脚注つき・独自名称・未公表"
            if tv and "〃" not in tv[0] and norm(tv[0]) != norm(v):
                conflicts.append({"char": name, "section": title, "band": v, "table": tv[0]})
                return None, "名称一覧と不一致"
            return v, None

        names = {}
        done = set()
        jab_rows = [r for r in rows if re.fullmatch(r"弱\d", r) or r == "百裂"]
        if jab_rows:
            v, why = section_value("弱攻撃")
            mp_ = jab_map(rows, v) if v else {}
            names.update(mp_)
            for r in jab_rows:
                if r not in mp_:
                    skipped.append({"char": name, "row": r, "why": why or "段数が合わない"})
            done.update(jab_rows)
        for base, title in NUMBERED.items():
            nr = [r for r in rows if re.fullmatch(re.escape(base) + r"\d", r)]
            if nr:
                v, why = section_value(title)
                mp_ = numbered_map(rows, base, v) if v else {}
                names.update(mp_)
                for r in nr:
                    if r not in mp_:
                        skipped.append({"char": name, "row": r, "why": why or "段数が合わない"})
                done.update(nr)
        for r in rows:
            if r in done:
                continue
            title = SECTION.get(r)
            if not title:
                continue
            same = [m for m in ch["moves"] if m["name"] == r and m["category"] in ("ground", "aerial")]
            if len(same) > 1 and not all(m.get("material") for m in same):
                skipped.append({"char": name, "row": r, "why": "シートに同名の行が複数"})
                continue
            v, why = section_value(title)
            if v:
                names[r] = v
            else:
                skipped.append({"char": name, "row": r, "why": why})
        out_chars[name] = {
            "page": page_owner + " (SP)/ワザ",
            "url": SITE + urllib.parse.quote((page_owner + " (SP)/ワザ").replace(" ", "_")),
            "revid": wp.get("parse", {}).get("revid"),
            "tablePage": table_page if mp else None,
            "names": names,
        }
    fetched = sorted({json.loads(p.read_text(encoding="utf-8")).get("fetchedAt", "") for p in cache.glob("*.json")} - {""})
    return {
        "meta": {
            "source": "大乱闘スマッシュブラザーズWiki",
            "sourceUrl": SITE,
            "basis": "各ファイターの「(SP)/ワザ」ページのワザ名と「使用ワザの名称一覧」（公式攻略本・公式紹介動画より引用と記載）",
            "rules": "脚注つき（独自名称・誤植の注など）、未公表、名称一覧と食い違うもの、シートの行と1対1にならないものは入れない。シートに技名がある行はシートを優先。",
            "fetchedAt": fetched[-1] if fetched else None,
        },
        "chars": out_chars,
        "skipped": skipped,
        "conflicts": conflicts,
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cache", default=str(ROOT / ".cache" / "smashwiki"))
    ap.add_argument("--offline", action="store_true")
    a = ap.parse_args()
    res = build(pathlib.Path(a.cache), a.offline)
    (ROOT / "data" / "move_names.json").write_text(json.dumps(res, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    n = sum(len(c["names"]) for c in res["chars"].values())
    print("move_names.json:", n, "names /", len(res["skipped"]), "skipped /", len(res["conflicts"]), "conflicts")


if __name__ == "__main__":
    main()
