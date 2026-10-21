# Workbench復旧試験 2026-10-21

## 結論と境界

ChatGPT内蔵の実行コンテナは `ClientError` のままで、復旧済みではない。一方、独立したVercel Sandboxで、実ソースの一部を復元・コンパイルし、localhostで配信し、実Chromiumから自然な入力・クリック・画素検証まで実行できた。GitHub Actionsはこの復旧試験に使っていない。

対象は `tndd/sizuku@6153ffd068f576ea32396d0bfae8f7ea6f57c5c0` の `components/JournalTimeline.tsx`。Git blob SHA `c44c14e08bd1691904fc0802edf8208da7bd6474` と復元後の `git hash-object` が一致。部分ソースと独立した試験用画面であり、フルアプリのcheckout・lockfile整合依存復元・型検査・build・全E2E・本番動作確認ではない。

## 実行環境

- 外部backend: Vercel Sandbox、Amazon Linux 2023、amd64、2 vCPU / 4GB。
- Node: v24.14.1。Playwright: 1.58.2。Chromium: 145.0.7632.6。
- 補助依存: React / React DOM 19.2.6、esbuild 0.25.12、pngjs 7.0.0。
- ブラウザ検証時の補助lockfile SHA-256: `b723609878946909b3eeaaa42e9406f3a76fcfbe77b962370a614f9d6035c37b`。後続のYAML設定検証に限りyaml 2.8.1を追加したため、これは追加前のfingerprint。
- 起動前に共有ライブラリとfontconfig・フォントを導入。ブラウザ起動だけでなくinputの書込・読戻しを確認。
- 保存時snapshotなし、制限時間付き、終了時に停止する。一時ファイルの持越しを前提にしない。

## 実測結果

| ケース | 元の実装 | 実験用コピー |
| --- | --- | --- |
| 記録を持った状態で初回mount | 線0本（不具合再現） | 線1本 |
| 記録を更新後 | 線1本 | 線1本 |
| 後続記録の間隔を6時間ちょうどに変更 | 線2本 | 線2本 |
| 6時間1秒へ変更 | 線1本 | 線1本 |
| 線幅 | 3.5px | 3.5px |
| gradientUnits | userSpaceOnUse | userSpaceOnUse |
| stop位置 | 0%, 38%, 62%, 100% | 同左 |
| 幅320pxの横はみ出し | なし | なし |
| 文字入力・クリック | 成功 | 成功 |
| pageerror | 0 | 0 |

線上の25%・50%・75%位置をPNGから読み取り、RGBAがそれぞれ `[255,160,170,255]`、`[191,180,215,255]`、`[135,197,255,255]` であることを確認した。これは画素の機械検査であり、画像を人間相当で目視検査したとは扱わない。

実験用コピーは `useLayoutEffect` を `useEffect` に差し替えたもの。元のファイルは変更しておらず、元のblob SHAも検証終了時に一致した。親refの設定前に子のlayout effectが走り、初回だけ接続処理から早期returnするケースを再現した。修正候補として有効だが、実アプリへの適用前には画面遷移・再表示・StrictModeを含む回帰検証が必要。

## 試行の記録

内蔵実行ツールの最小コマンド、別作業ディレクトリ、独立セッション、Pythonは実行結果を得る前にClientError。381MBの取得やOOMが原因だったとの確証はない。

過去の搬送Artifact ID `12323010313` は今回の取得で404となり、run `39547780331` のArtifact一覧は空だった。今回の試験が削除したわけではない。新しい搬送ArtifactやCI実行を復旧試験のために生成していない。

LibraryのDev本文は読めたが、原本のraw取得と内蔵コンテナへの書込・編集が成立しなかったため、改訂文を `workbench-prompt-amendment.md` に保存した。Library原本を書き換えたとは扱わない。内蔵環境の復旧時に元文書へ適用する。

## 次の成立条件

同じ独立Sandboxに対象repoの完全な固定SHAとlockfileを正規経路で復元し、対象の依存バージョンでbuild・全E2E・視覚確認を行う。部分ハーネスの成功でこの条件を省略しない。これは実行backendの確立であり、元の内蔵コンテナの修理ではない。
