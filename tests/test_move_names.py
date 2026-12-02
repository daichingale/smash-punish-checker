import pathlib, sys, unittest
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / "scripts"))
import build_move_names as B


class MoveNameParse(unittest.TestCase):
    def test_bands_and_refs(self):
        w = B.strip_comments('== 弱攻撃 ==\n{{ワザ名帯|キャラ=ヨッシー(SP)|ワザ名="けり" → "けりけり"}}\n'
                             '<!-- {{ワザ名帯|キャラ=ヨッシー(SP)|ワザ名="ないしょ"}} -->\n'
                             '== つかみ攻撃 ==\n{{ワザ名帯|キャラ=ネス(SP)|ワザ名="つかみPKショック"<ref>便宜上独自の名称を記載。</ref>}}\n')
        s = B.sections(w)
        self.assertEqual(B.bands(s["弱攻撃"]), [("ヨッシー", '"けり" → "けりけり"')])
        self.assertEqual(B.band_ok(B.bands(s["弱攻撃"])[0][1]), "けり → けりけり")
        self.assertIsNone(B.band_ok(B.bands(s["つかみ攻撃"])[0][1]))
        self.assertIsNone(B.band_ok('"（未公表）"'))
        self.assertIsNone(B.band_ok('""'))

    def test_jab_map(self):
        self.assertEqual(B.jab_map(["弱1", "弱2"], "けり → けりけり"), {"弱1": "けり", "弱2": "けりけり"})
        self.assertEqual(B.jab_map(["弱1", "弱2", "百裂"], "ジャブ → ストレート → ラピッドキック → ラピッドフィニッシュ"),
                         {"弱1": "ジャブ", "弱2": "ストレート", "百裂": "ラピッドキック → ラピッドフィニッシュ"})
        self.assertEqual(B.jab_map(["弱1", "弱2", "弱3", "百裂"], "チョップ → コンボキック → サイドキック or バーストショット → スプラフィニッシュ"),
                         {"弱1": "チョップ", "弱2": "コンボキック", "弱3": "サイドキック", "百裂": "バーストショット → スプラフィニッシュ"})
        # 段数が足りない・百裂の段が合わないときは何も入れない
        self.assertEqual(B.jab_map(["弱1", "弱2", "弱3", "百裂"], "ツメツメパンチ → キツツキアタック"), {})
        self.assertEqual(B.jab_map(["弱1", "弱2", "弱3"], "ジャブ → ストレート"), {})
        self.assertEqual(B.jab_map(["弱1", "弱2", "百裂"], "ジャブ → ストレート → ラピッド"), {})

    def test_numbered_map(self):
        self.assertEqual(B.numbered_map(["横強1", "横強2"], "横強", "A → B"), {"横強1": "A", "横強2": "B"})
        self.assertEqual(B.numbered_map(["横強1", "横強2"], "横強", "A"), {})

    def test_name_table(self):
        w = ('== 使用ワザの名称一覧 ==\n{| class="wikitable"\n|-\n!  !! スマブラ64 !! スマブラDX !! スマブラSP\n|-\n'
             '| 弱攻撃 \n|colspan="3"| けり → けりけり \n|-\n| 上強攻撃 || はなつきあげ \n|colspan="2"| しっぽつきあげ\n|-\n'
             '| 上空中攻撃\n|colspan="2"| A\n|| B<ref>注</ref>\n|-\n| つかみ攻撃\n|style="background-color:#bababa;" |\n|! colspan="2"| つかみかみかみ\n|}\n')
        t = B.name_table(w)
        self.assertEqual(t["弱攻撃"], ("けり → けりけり", False))
        self.assertEqual(t["上強攻撃"], ("しっぽつきあげ", False))
        self.assertEqual(t["上空中攻撃"], ("B", True))
        self.assertEqual(t["つかみ攻撃"], ("つかみかみかみ", False))
        one = '== 使用ワザの名称一覧 ==\n{| class="wikitable"\n|-\n| 弱攻撃 || （未公表）\n|-\n| 下空中攻撃 || ハリケーンピリオド\n|}\n'
        self.assertEqual(B.name_table(one)["下空中攻撃"], ("ハリケーンピリオド", False))

    def test_norm(self):
        self.assertEqual(B.norm("スピニングソード / ライジングスラスト"), B.norm("ライジングスラスト／スピニングソード"))
        self.assertNotEqual(B.norm("エアヘッドバッド"), B.norm("エアヘッドバット"))


if __name__ == "__main__":
    unittest.main()
