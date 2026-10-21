# 2026-10-21 仕様更新：投稿時の体調は常に1〜5

- 体調操作なしの投稿（本文・タグ・評価のみを含む）は評価3「ふつう」とする。保存済みの旧 `ratingExplicit=false` 記録も、表示・日別評価・分布・タグ関連分析では評価3として扱う。
- 記録のない日は引き続き記録なし。旧フラグはJSONおよび同期の互換性維持のために残すだけで、評価の欠損状態を意味しない。既存の生データを一括書換えしない。
- `recorded-day-matched-v2-default-neutral` はこの入力契約による再集計版。以下の2026-10-18記述のうち「未確認評価を除外」「初期3を観測としない」は廃止し、因果推定・服薬評価の保留条件は維持する。

---

# 2026-10-18 implementation update

The implementation now provides recorded-day descriptive associations in `lib/statistics/association.ts`. See `statistics-validation.md` for tested scenarios and limitations. This supersedes the historical “not implemented” UI state below. It does not implement causal effects, confirmed non-exposure, within-day intervention timing, next-day effects, or an Elo-style ranking. Those remain deliberately unavailable.

Production uses only the real archive, with its existing Tokyo date semantics. Explicit demo/Preview uses 730 rolling device-local days and never persists into the real archive. この段落の「未確認評価を除外する」という旧仕様は2026-10-21に廃止。投稿時の既定値3は常に集計対象。何も投稿されていない日を3へ補完しない。 A previous-day ordinal/weekday/calendar-quarter matched recorded-day comparison and 14-day block bootstrap provide exploratory estimates with sample/overlap diagnostics. Medication and medication-unit tags are withheld. No exact cross-tag ranking is displayed.

---

# しずく統計・初版実装契約

2026-10-18。仕様と受入ケース。アプリ実装・モデル検証完了の証明ではない。

## 1. 本番とデモの境界

- 本番は実保存データのみ。未計算値を合成スコアで埋めない。デモは明示選択された別モード・別ストアで、常時「架空データのデモ」。デモデータを本番のサンプル数へ混ぜない。
- null（判定不能）、0（推定差ゼロ）、計算機能未提供を区別する。未実装を「記録が増えれば表示」と説明しない。
- Arena風緑赤横棒は見た目の契約。架空の1000点、単純な同日平均差、平均差×n/(n+10)を調整済みスコアとして表示しない。
- 記述統計の完成と、高度な関連推定の完成は別々に報告する。段階導入を高度分析完成とは呼ばない。

## 2. 初版で確実に計算する記述統計

- 共通のアカウント時刻帯で14暦日を列挙。日時不明の記録を今日へ割り当てない。端末のローカル時刻帯変更で集計日を変えない。
- 14日の各日について有効な整数評価1〜5の件数c1..c5と分母Nを集計。旧形式のフラグfalseは保存時に未選択でも評価3として扱うが、記録自体がない日は補完しない。不正な整数・日時を黙って補完しない。
- N>0: pi=100*ci/N。発散積み上げは中心から上にp3/2,p4,p5、下にp3/2,p2,p1。各側を独立に100%へ再正規化しない。全体の合計は100%。3の分割は描画だけで、件数を二重加算しない。
- N=0: 分母0、割合null、バーなし。「記録なし」。空の日を中立3として扱わない。
- 14日全体の割合も表示するなら、日ごとの割合平均ではなく、14日間の全記録件数で重み付けする。
- 既存日次減衰値は既存関数をそのまま使う。ない場合、新式を勝手に作らない。保存評価分布と日次集計値を混同しない。カレンダーは独立画面を維持。
- タグ件数・数量は既存契約に従う。イベントIDで同期重複を除去。数量は定義済みの同一単位だけ合算し、件数と混同しない。タグなしは非実施・未服薬の確認ではない。

## 3. 分析のために保存する最小メタデータ

- 現行保存形式は `rating`（1〜5）と互換フラグ `ratingExplicit`。新しい投稿は常に `ratingExplicit=true` で、未操作なら `rating=3` とする。
- 旧記録の `ratingExplicit=false` は保存データの互換性のため保持し、集計においては `rating=3` と解釈する。旧フラグだけを理由に記録を除外せず、異なる端末にある過去のデータも一括変換しない。
- イベント発生時刻と記録保存時刻を別扱い。薬と評価が同じ投稿でも、評価が服薬前とは限らない。
- 任意の事前/事後ラベルと対象イベントID。服用/未服用確認は対象タグと対象時間範囲を持つ三値（あり/なし確認済み/不明）。タグ不在から「なし確認済み」を生成しない。

## 4. 分析結果の返却契約

各タグにstatus、reasonCodes[]、estimatePp、intervalPp、rankBand、diagnostics、modelVersion、dataRevision、targetWindow、comparisonPopulationIdを持たせる。

status:
- not_implemented: 実計算エンジン未提供。数値・順位null。
- not_estimable: 条件不足。数値・順位null。
- uncertain: 実モデルは計算済みだが幅が広い/ゼロをまたぐ/不安定。推定値と幅は詳細に出せるが、確定順位・強い緑赤判定はしない。
- exploratory: 適格性・数値検証を通過した探索的な関連。推定幅と順位幅を伴う。

理由例: no_records, baseline_unconfirmed, timing_unknown, exposure_unknown, no_comparable_unexposed, no_overlap, inseparable_cotags, outcome_missing, fit_failed, unstable_over_time, model_validation_pending。

データ変更後はdataRevision不一致の推定値を無効化。古い推定値を最新として残さない。計算失敗時に単純平均差へ黙ってフォールバックしない。

## 5. 高度化の実装順と完了条件

### A: データ基盤・適格性エンジン（最初の実装）
記述統計、由来/時間メタデータ、適格エピソード抽出、理由別の保留表示を実装。高度モデルが未実装ならその状態を正直に表示。この段階だけで「高度ランキング完成」としない。

### B: 検証可能な実モデルを導入
主方式は明示的な事前評価、直前の推移、時刻/曜日、介入前の他タグ履歴を条件とする正則化順序モデル。入力はRAW評価で、未来の記録を含む日次減衰値はbaselineにしない。予測対象時間窓を固定し、最も好都合な窓を自動選別しない。

共通支持領域内の条件でタグあり/なしのモデル予測Pr(評価4〜5)の差を平均しpp表示する。これは調整後の関連であり治療効果ではない。重なりのない条件へ外挿しない。比較集団が違うタグを同一ランキングに混ぜない。

時系列ホールドアウト、時間ブロック再標本化（モデル再学習を含む）、調整条件の感度分析を実装。罰則の強さは学習期間内で選び未来を見ない。係数の縮小は比較対象不存在を補えない。全区間で同時タグなら個別係数をランキングしない。

合成既知モデルで数値再現性、未来データ漏洩なし、交絡のみのデータで誤った確信を出さないこと、null下の誤検出と区間被覆、収束失敗を確認してから本番出力を有効化。具体的許容誤差・検証条件はモデルバージョンごとに事前固定する。単に10日/30日以上を十分性の証明にしない。

### C: 薬など状態に反応する行動
同日悪化から減点しない。服用前の明示評価・時刻、似た事前状態で未服用確認済みの比較エピソードが必要。ない場合は保留し、前後経過の記述に留める。改善だけからも薬の効果を推定しない（平均への回帰）。服用後の変数を単純な交絡調整に入れない。

反復服用と状態の相互作用を因果分析する拡張はg-methods等を別途設計・検証する。通常の回帰で解決済みとはしない。服薬変更/中止の助言を生成しない。

## 6. 受入テスト（全て合成fixture）

1. 空: 14日のN=0、割合null、ランキングnull。架空タグ/バー/3を生成しない。
2. 1日[1,2,3,4,5]: N=5、各20%、上=10+20+20、下=10+20+20。表示総量100%。
3. [3,3,3]: N=3、中央の上50%/下50%。低調/好調の件数は各0。
4. [5]: 上100%/下0%。[1]: 上0%/下100%。中心の配置でクリップしない。
5. 1日目[5]、2日目[1,1,1]: 期間割合は5が25%、1が75%（50/50にしない）。
6. 既定3の投稿が100件: 分布は3が100%。日別集計にも100件を加算する。ただし薬など状態反応性タグの効果は引き続き保留。
7. 服薬とrating=1が同一投稿・前後不明: timing_unknown、赤棒なし。
8. 全服薬前rating=1、タグなし日のrating=4、未服用確認なし: exposure_unknownまたはno_comparable_unexposed、低評価判定なし。
9. 明示服薬ありはbaseline=1のみ、明示未服薬はbaseline=5のみ: no_overlap。件数を100倍にしても判定可能にしない。
10. 薬Aが常に薬Bと同時: inseparable_cotags。A/B個別の緑赤順位を出さない。
11. rating1→服薬→rating3、未服薬比較なし: 自然回復と区別できず保留。緑棒もなし。
12. 将来評価/日次減衰値を書き換えても、過去エピソードのbaseline/特徴量は不変。
13. 同じeventIdを2端末が同期: 件数・数量・分母を二重計上しない。
14. 日付境界: 2026-10-18T15:30:00ZはAsia/Tokyoで10/19。端末UTC設定でもアカウントJSTなら同じ日へ集計。
15. 推定区間がゼロをまたぐ: uncertain。値を0へ改変せず、確定順位や有効/有害ラベルを出さない。
16. モデル例外/未提供: fit_failed/not_implemented。偽スコアや単純平均へのフォールバックなし。
17. デモを閉じると本番の空状態へ戻る。デモ記録が本番DB・集計・エクスポートへ混ざらない。
18. 記録編集/削除後、古いdataRevisionのスコアが最新として表示されない。

## 方法論の参照（以前確認済み）
- https://www.hsph.harvard.edu/miguel-hernan/wp-content/uploads/sites/1268/2024/04/hernanrobins_WhatIf_26apr24.pdf
- https://hsph.harvard.edu/wp-content/uploads/2012/10/hernan_epid00.pdf
- https://www.bmj.com/content/309/6957/780

これらは設計上の注意の根拠。しずくの実装やモデルが検証済みであることを示す資料ではない。
