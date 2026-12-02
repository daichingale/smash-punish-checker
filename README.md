# スマブラSP 確定反撃チェッカー（試作）

相手の技をタップすると、ガードした自分のキャラの反撃候補を「確定 / 不可」と猶予フレームで一覧にする（密着前提）。逆向き（自分の技に対する相手の反撃）も出せる。

## 構成
- `scripts/fetch.py` … 検証窓フレームシート（公開スプレッドシート）から gviz CSV で取得 → `raw/`。`--all` で全ファイタータブ（89: ダッシュファイター・DLC・Mii 含む）。1.5秒間隔、取得済みはキャッシュを使う（`--refresh` で取り直し）
- `scripts/build_data.py` … `raw/` → `data/data.json`。解釈できなかった値は `logs/convert_log.txt`
- 判定は密着前提（リーチ・シールドノックバックは考慮しない）。フレームが間に合えば「確定」。猶予ラベル（シビア/余裕）のしきい値は `src/calc.js` の `THRESHOLDS`。注意バッジは廃止（コマンド入力時間・最速判定前提は「この計算について」に一行で記載）
- 必殺ワザの備考に条件のない着地隙が一つだけある技は「空中（着地）」（着地隙 − ガード硬直、着地直前）。条件名つきの着地隙が複数ある技は、条件ごとの有利を出し、表示と確定はいちばんきびしい着地。名前が読めないもの・括弧が一つだけのものは出さない。地上と空中で全体Fが連続ブロックになっている技はそれぞれの数値。判定欄が空の空中版は、行名が一致するときだけ地上版の判定を使う
- 技を選んでいないとき「対キャラ早見」（URL の `mu=1` で開く）に、相手の全技のうち確定があるものをガード有利が大きい順で並べる。各行は相手の技名・ガード有利・自分の最速確定と、ダメージが最大の確定（技名・ガーキャンかシールド解除か・ダメージ・猶予としきい値ラベル）。最速と最大が同じ技なら「最速=最大」。有利が大きいほど確定できる反撃は増えるだけなので、最大ダメージの順は有利の順と一致する。計算は `evaluate` と既存のダメージ表示と同じ。逆向きは既存の「逆」で切り替わる。確定なしと計算対象外は件数だけで、展開すると見える
- キャラ選択は検索（ひらがな・ローマ字・番号・通称）＋最近使ったキャラ。技は種類のチップで絞り、技ボタンの上の欄でも技名で絞り込める（ひらがな・カタカナ、全角・半角、大文字・小文字は同一視。「よこすま」で横スマッシュ。空欄は全表示。キャラを変えると欄は空。絞り込みだけで計算も記録も増やさない）。結果は有利Fを大きく出す。ガードキャンセルを先に、シールド解除は折りたたみ。技を開いたあとも返しの目安は1行で残す（名前は技の種類だけ。横B（ライデイン）は「横B」。数字は上の目安と同じ）。技を選ぶとヘッダーが1行になり、画面下に「逆 / ジャスト / 内訳」。戻るは URL のハッシュに従う。配色は OS のライト/ダークに合わせる。`dist/` にはオフライン用の service worker も出す。シートが最後の調整より古いキャラは ⚠
- `src/` … `index.html` / `style.css` / `calc.js`（計算ロジック、Node でもブラウザでも動く）/ `names.js`（キャラ検索）/ `app.js`（画面）。全技のランキングは `table.html`（`table.js` / `table-page.js`）。表は `dist/data.json` を読み、反撃チェックの HTML には表の分を足さない
- `scripts/build_dist.py` … 全部を埋め込んだ単体HTML `dist/index.html` と、表用の `dist/table.html`・`dist/data.json` を作る
- `tests/calc.test.js` / `tests/parse.test.js` / `tests/search.test.js` / `tests/table.test.js` … 単体テスト（`npm test`。Node 22 ではディレクトリ指定だと失敗するためファイルを直接指定する）。技名検索は `search.test.js`（かな・全角半角・絞り込み）
- `tests/compare_ufd.py` … Ultimate Frame Data との照合 → `tests/ufd_compare.md`
- `tests/shots.js` … 390px 幅スクリーンショット → `shots/`（playwright-core + /usr/bin/google-chrome）

## 再生成
```
python3 scripts/fetch.py --all && python3 scripts/build_data.py && python3 scripts/build_dist.py
node --test tests/calc.test.js tests/parse.test.js && python3 -m unittest tests/test_parse.py && python3 tests/compare_ufd.py && node tests/shots.js
```

## 公開
https://smash-punish-checker.vercel.app で公開している。`main` への push で Vercel が `dist/` を自動デプロイする（Output Directory = `dist`、ビルドコマンド不要）。`dist/index.html` は単体で動くので、スマホにファイルを渡して開くだけでも使える。
