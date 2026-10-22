# 2026-10-22：体調ポップアップの入力フォーカスと記録余白

- ベース main 6b8a70660a07e73484ee01e799a3cbb071f25682。既存169ファイルのGit blob照合で、意図した変更以外の欠落・差分がないことを確認。
- 体調ボタン、スライダー、閉じるボタンをポインター操作した際、既に入力中ならtextareaのフォーカスを保持。専用ポインター処理は入力中だけに限定し、通常のTab・Home/End・矢印キー操作を維持する。Escapeはまず体調パネルを閉じ、次のEscapeで入力を終了。IME変換中のEscapeは妨げない。ドラッグ終了・取消・パネル終了で捕捉状態を解除する。
- 記録一覧の右余白を最新指定の30pxへ変更。端末のsafe-areaがそれより大きい場合はsafe-areaを優先する。吹き出し左側の予約幅を20px縮め、編集ボタン44pxと間隔4px、時刻との非重複を維持する。棒と入力欄の＋位置は動かさない。
- 型検査、本番ビルド、単体175件が成功。クラウド側の公式Braveをsandbox有効・新規プロファイルで起動し、本番ビルドの関連ブラウザー検査48項目を確認。記録入力6、編集位置4、メーター2、余白5、既存スライダー6、新規フォーカス4、タグサジェスト21。余白は320/390/599/600/1280pxで30px、時刻・編集ボタン・吹き出しの重なりと横はみ出しがない。
- 初回は24成功後、追加のキーボードテストが初期ロード中の無効ボタンへfocusを試みて失敗。テストに有効化待機を追加し、追加4件と未実行タグ21件を再実行して25件成功（1件は再確認）。製品コードの変更やアサーション緩和で通したものではない。合計固有48件成功であり、最初から一括48件成功とは区別する。
- ポップアップ検査は実ブラウザー上のDOMフォーカス・ドラッグ・キー操作と合成visualViewportによる300pxのキーボード余白を確認したもの。Android/iOS実機のソフトキーボード表示・維持を実証したものではない。実機の受入確認は残る。
- 今回は体調ポップアップが対象。＋から開くタグ選択モーダルは既存のblurとinertを維持し、画面移動問題は未解決。モーダル外の入力へフォーカスを残す不正な回避は行わない。次工程はモーダル内の適切なフォーカスと、開く直前のviewport/scroll位置に基づくレイアウト安定化の別検証。
- データ・同期・認証・タグ保存形式・アイコンには変更なし。

# 2026-10-22：faviconとサイドバーロゴの青単色化

- faviconと左上サイドバーロゴのみ、採用グラデーションの中央の青（#84b5fa）へ統一。元の埋込みPNGをSVGのSourceAlphaとして使用し、輪郭・アンチエイリアス・画像枠・サイズ・余白を保持する。画像配信への追加リクエストは発生しない。
- ウェルカム画面のロゴ、PWA通常・maskable・Apple Touchの画像、manifest、ユーザーデータ・同期・認証設定は変更しない。旧public/favicon.icoは従来資産として保持し、現行headの明示faviconは新しいSVG data URLを1件だけ指定する。
- 起動時の四角い背景という報告は未解決。実際の画面内ロゴ（brand-icon-128-v8.png）の四隅と外周20pxはalpha=0で、.dropにも不透明背景はない。AndroidのOS起動画面は画面内ロゴとは別で、manifest背景色#f8faf7とmaskable画像の白地#ffffffには差があるが、これが当該端末の原因だとは未確認。実機未確認のまま「透過を修正済み」とは扱わない。
- 検証ベース：main e15fb4375576584644791cb434eacca1298b46a7（tree c7185ebbd755ef536efb2a724d2841f21b3b62fa）。PR42の6変更ファイルをGit blob hash照合後に取り込み、スライダーBと摂取量タグの修正を維持。
- 検証結果：単体174件、型チェック、本番ビルド成功。ブラウザー回帰はPWA／起動5件とライト／ダークのロゴ2件、計7件成功。初期画面とサイドバーを両テーマで撮影・確認。アプリ初期画面で矩形背景は再現しないが、利用者の端末上の初回画面については未確認。
- 画素診断：元画像と単色版のalphaは全画素完全一致。RGBの不透明画素は指定色から最大1階調の差。独立した単色rect、feFlood、SourceAlphaの32px対照も同じ最大差1を示し、3対照の全RGBA配列は同一セッション内で完全一致。対照のalphaは全画素255。ヒストグラムと配列をテスト証跡に保存。
- 初回のRGB完全一致テスト、および全画素を完全一致とした対照テストは失敗した。先行診断の「対照は完全一致」は先頭1画素のみの観測であり、全画素の証明ではなかった。Brave公式の[canvas乱数化の説明](https://brave.com/privacy-updates/4-fingerprinting-defenses-2.0/)とセッション間の変動から、readbackの差はプライバシー保護によるものと推定する。実測事実は最大差1とalpha一致であり、内部機序や端末表示の完全一致までは証明していない。プライバシー設定を変更せず、alpha完全一致・RGB最大差1・十分な不透明画素数・独立対照の配列一致で校正した。
- ブラウザー外のスクリーンショット読取りでも、サイドバーロゴの内部に指定色#84b5faを確認。SVGソースの単一feFlood色と元PNGのSourceAlphaを併せて検証し、輪郭やPWA画像を書き換えていない。

# 採用透過ロゴへの切り替えと起動時フラッシュの修正（2026-10-21）

- 今回添付された透過PNGを形・配色を変えずに採用。通常PWA 192/512px、Apple Touchは外形の実占有幅を約61%とし、従来の47.5%と75%のほぼ中間に調整。faviconの実占有幅は小型表示に合わせ約78%。
- 同一素材を128px版として初期画面とサイドバーのdata URIに内包。サイドバーは32pxの画像枠で実図柄の高さ約20pxとなり、文字高さに合わせる。ウェルカム側のCSS枠は140pxを維持し、実図柄は約85pxへ縮小する。
- Androidで正常動作しているmaskable設定（purpose、manifest id='/'、start_url='/'、白地での切り抜き方式）は維持。今回の正式採用ロゴをmaskable-512-v7.pngとして安全円に収まる約67%のサイズで更新し、元の配色へ統一。
- 通常PWAのicon-192-v7.pngとicon-512-v7.png、Apple Touchのapple-touch-icon-v7.png、faviconのdata URIとfavicon.ico、透明SVGを更新し、元画像をlogo-master-approved.pngとして保持する。
- 起動時のロゴの一瞬の点滅は、ready=falseの時点で空アーカイブを表示する !visible.length の条件に起因。空状態を ready && !visible.length で描画し、IndexedDB復元前の誤表示を抑止。SSR+hydration時にも読み込み後の記録が一度も空状態を描かないE2Eを追加。
- PWA/WebAPKの自動更新はVercel全体認証によるSSOの制約が残る。認証を外したり記録・同期・タイムラインを変更したりしない。

# 2026-10-21 PWAアイコンの視認性とサイドバーロゴ即時表示

- 前回の図柄幅47.5%では小さく見えるため、採用済みの紫→青→シアンの輪郭・配色をそのまま使用し、通常192/512px・Apple用アイコンを図柄幅75%、favicon32/48pxを約85〜87%に拡大。Android maskableは図柄幅71%で安全円（半径40%）内に収め、四隅は白背景とする。
- PWAアイコンを `icon-192-v6.png` / `icon-512-v6.png` / `maskable-512-v6.png` と物理ファイル名で変更。manifestのURL・id・start_urlは維持し、旧アプリの同一性を保つ。Appleも `apple-touch-icon-v6.png` へ切り替え。
- ブラウザfaviconは小さな32px PNGのdata URIをheadに内包し、巨大なPNG埋め込みSVGをfavicon候補にしない。サイドバー・初期画面のロゴは128px画像のdata URIをReactに同梱し、認証付き画像アクセスを省略。PNGの実体も別途保存。
- 2026-10-21にVercel本番サイト `https://sizuku-six.vercel.app` へ未認証でアクセスすると、`/manifest.webmanifest` と `/icons/icon-192.png?v=5` がともにSSOログインへ HTTP 302でリダイレクトされることを確認。**Vercel Authenticationをアプリ全体で維持する限り、GoogleのWebAPK更新サーバーが匿名取得できず、インストール済みPWAの自動アイコン更新は保証できない。** URLを変えるだけで解決したとみなさない。安全な全面解決には公開専用のマニフェスト／画像配信の設計・検証が必要。認証設定は変更しない。
- 変更対象はロゴ、アイコン、関連E2Eのみ。ユーザーの記録データ、同期、権限、サイドバーの固定設定ボタン構造は変更しない。

# 新しいロゴの拡大と設定ボタン常時表示（2026-10-21）

- 新ロゴ（水滴と波のグラデーションエンブレム）を選び、元画像の紫→青→シアンの配色を維持しながら、外縁の透明画素のノイズを取り除いてサイズ変換する。
- PWA通常アイコンで図柄幅を約39.2%から47.5%（約1.2倍）に変更。favicon 32pxのみ小型表示の視認性を優先して幅68%にする。Android maskableはマスク安全域を確保した白地の不透明版。
- 通常PNG、Apple Touch、favicon、SVGは透明背景のまま。PWA/ブラウザ/画面内のアイコン参照を ?v=5 に更新し旧キャッシュから切り替える。
- 初期画面のロゴ要素を104→125px（約20%）、サイドバーのマークを44→52pxへ拡大。
- 設定ボタンはサイドバー内の記録リストとスクロールを分離し、ナビゲーション内の下端に常時表示。320px幅・390px幅で一覧をスクロールしても設定ボタンが動かないことをE2Eで検証する。
- 記録の本文・保存・同期・タイムライン・権限は変更しない。

# 2026-10-21：体調の既定値を「ふつう3」に統一

- 評価操作なし・本文のみ・タグのみ・評価のみの投稿はすべて評価3として保存。旧 `ratingExplicit=false` は読み替え関数で3として解釈し、互換性のため保存データを一括変更しない。
- タイムラインのドット／線／評価バー、吹き出し、検索、カレンダー、日別分布、タグ関連分析を同一の評価3に統一。
- 回帰テストでは未操作の送信、空投稿による評価3、旧形式のJSON取込み、色・検索・日別範囲、デモの集計、同期の形式維持を確認する。
- CIおよびローカルブラウザの結果はPRの実行結果を正本とする。現時点で検証済みとの表現はしない。

---

# 正式透過ロゴの適用（2026-10-21）

- ユーザーが最終指定した透過PNG（アップロード原画像 1000000576.png、1024×1024、RGBA）を唯一の素材とし、形・色・余白を描き直さず縮小した。
- 原寸の採用素材は public/icons/logo-master-1024.png に保存し、今後の派生サイズでも輪郭と色を固定する。
- 図柄は約401px/1024px（横幅39.2%）。PWA 192/512、favicon 32、Apple Touch 180、SVGは全て透過背景で、キャンバスの四隅は alpha=0。埋め込みSVGにも白背景は加えない。
- Androidの maskable 版のみ、OSによるマスク切り抜きに対応するため白地で不透明化。図柄・余白・サイズは512px通常版と同一。
- アプリ内の初期画面とサイドバー、メタデータ、PWA manifestのアイコンURLを ?v=4 に揃え、前バージョンのブラウザーキャッシュと区別した。
- 画像バイトと縦横、アルファ値、暗背景への合成、輪郭幅をローカル検査。GitHub ActionsでPWAマニフェスト／表示と他の回帰テストを確認する。
- 以下の「3番案」は過去版の検証記録であり、現在の採用ロゴではない。

# アイコン余白の調整（2026-10-21）
 
- 承認された5案のうち「3番」を採用。元画像（1254×1254px）のロゴ形状・水色〜青紫の配色を保ち、外側を白背景（#FFFFFF）に統一した。
- 図柄の横幅は512pxキャンバス比で約41%（約210px）。直前の本番アイコンの約55%（約282px）から縮小し、周囲の白い余白を広げた。
- PWA 192/512px、maskable、Apple Touch、favicon、SVGおよびアプリの画面内ロゴを同一素材に統一した。画像参照URLには `?v=3` を付け、既存PWAのアイコンキャッシュと区別する。
- 画像の静的検査で全PNGサイズ、白色・不透明な四隅、maskableの安全域（最大半径113px、許容値204.8px）を確認。E2Eでは比率・色・参照先を検証する。

# モバイル表示の更新（2026-10-20）

- 直近14日は評価の最小〜最大の範囲。同じ評価だけの日は直径11pxの円。未選択の評価は除外し、評価なしの日は空白／—にする。
- ライトはバー「最も明るい・赤青＋3」、吹き出しはその配色＋白45%。ダークはバー「少し濃い＋1」、吹き出しは基準のブラック配色＋白25%。旧デフォルト・追加の色テーマは選択肢に含めない。
- 明暗の設定は設定画面へ移動し、端末連動も動的に追従する。既存のライト／ダークの保存値を引き継ぐ。
- サイドバーは年ごとに今週（月曜始まり）／今月／過去の月へ整理。今週を今月に重複表示しない。月・年をまたぐ週も日付を失わない。
- ローカル確認: `npm test` 80件、型チェック、本番ビルド成功。Playwright 33件成功（390px／320px）。モバイル表示、設定保存、既存の記録・移植・同期経路を確認。ローカルの標準Chromium取得が不完全だったため、検証時のみChromeチャンネルを使用した。CIは標準Chromiumを使用する。画面データは合成記録のみ。

# 現行状態（2026-10-20）

Vercel Authenticationを全デプロイへ適用し、アプリ独自認証を削除済みです。ProductionにはSIZUKU_GITHUB_TOKENのみを登録しています。非公開tndd/sizuku-data/mainへの本番保存と保存内容のハッシュ照合は成功しました。同期競合の選択UIも実装済みです。

Sites版の本番JSON取込みに対応しました。移植仕様は [sites-migration.md](sites-migration.md) を参照してください。以下は各実装時点の検証メモであり、当時の未実装項目を含みます。

---

# Verification — 2026-10-18 UTC

## Confirmed
- Standard Next.js 16.3.4 production build (webpack) passed.
- TypeScript strict check passed before browser-test addition; final aggregate checks recorded in CI.
- Synthetic IndexedDB tests: transaction durability, concurrent additions, idempotent imports and collision rejection.
- Daily distributions split neutral 3 evenly above/below zero; missing days remain empty.
- Synthetic demo is separate from user records; no real health data included.
- `/api/sync` fails closed with 503. The server adapter has mocked chunk/CAS/integrity tests, but no credentials or external data repository are configured.

## Boundaries
- Browser tests are in e2e and CI. A local devserver HTTP200 was verified. Browser result is reported separately after execution.
- No production deployment, credential setup, owner-auth integration, live GitHub data sync, old Sites data migration or validated statistical model has been completed.
- Local IndexedDB does not mean offline app-shell caching; a service worker is not implemented.
- New source repository is private `tndd/sizuku` ID1424671676. Do not use public `tndd/sizuku-sites`.
- Existing daily scoring logic is reused from the user's shizuku source; calendar display does not become a causal or medical model.

Initial revision a1852e3 passed GitHub Actions run 39153489678 including all four Chromium browser tests. Preview builds initialize synthetic demo display only when VERCEL_ENV=preview; production builds start with an empty local archive. Synthetic records are never written into IndexedDB.

## 2026-10-20: 非公開リポジトリとの接続

- ユニット68件、型チェック、本番ビルドが成功。認証、接続元、鍵ローテーション、分割転送と実データ公開防止を含みます。
- ローカルの本番ビルドから、実際の非公開 `tndd/sizuku-data` の検証専用ブランチ `connection-check-20261020` へ接続しました。所有者ログイン、合成記録の保存、独立したブラウザーからの取得・復元、再読み込み後の保持を確認。実データは使用していません。
- `main` への健康データ送信、本番Vercelの認証・送受信は未検証です。本番用のデータリポジトリ限定トークンの登録後に回収します。Vercelへの本番設定はProductionだけに限定しています。
- 同期中の競合は明示的に停止します。競合解決UIと旧形式からの移行は引き続き未対応です。

既存E2Eと同期の新規検証を合わせて20件がローカルで成功しました。同期の3件は送信確定headが参照する内容まで確認します。ローカルではNode 24と導入済みのChromium headless shellを利用しました。システムChromeでは全アサーション後のブラウザー終了が停止したため、管理済みブラウザーへ切り替えて正常終了を回収しています。CIはリポジトリ指定のPlaywrightブラウザーで検証します。

## 2026-10-20: 認証の一本化と同期の簡略化

- 単体テスト71件、型検査、本番ビルド成功。ブラウザー回帰29項目で、自動起動・再読み込み時の未送信再開・応答喪失・同期中の追記・2端末同時保存・通常のタグ設定変更・実競合の画面解決・Vercel認証切れ（401と認証ページへのリダイレクト）・中立体調の確定、応答喪失後に別端末が設定を元に戻す場合の上書き防止を確認。
- 合成GitHub応答による計測で、変更なしの同期は16回から2回のGitHub呼び出しへ削減。全アーカイブの再取得・再送を省略。
- 同一のローカル本番ビルド検証環境・合成記録10,000件で、カレンダー表示1694ms→28ms、タグ切替1675ms→26ms。ヘッドレスChromiumの2フレーム後までの単発測定であり、全端末での速度保証ではありません。
- VercelはAll Deployments保護へ変更。3つの本番別名URLについて、匿名のルートGET・同期API GET/POSTがすべて401になることを確認。独自認証・固定保存先の6変数を削除し、Production Secretの `SIZUKU_GITHUB_TOKEN` だけを保持。
- Next.js 16.3.8へ更新し、依存関係の監査で既知の脆弱性0件を確認。
- ローカルUI検証はリポジトリのPlaywrightを使用。環境変数削除はVercel接続ツールに削除APIがないため、ログイン済みの組み込みブラウザーで実施。
- 本番の実保存・取得の最終結果はPRの配信後報告に記載します。認証保護の確認と、保護内での保存・取得の確認を分けています。

- 新方式も実際の非公開リポジトリの検証用ブランチ `connection-check-20261020-shared` で、合成記録の保存・独立したブラウザーへの復元・再読み込み後の保持を確認。ページエラー0件。本番mainへ合成記録は書いていません。

## Journal bubble width follow-on (2026-10-22)

Latest requested geometry supersedes PR44's fixed30px outer margin: long bubbles begin10px after the actual timestamp and end at the composer input's right edge. Timestamp width is a max-content grid column. The edit button moves inside the bubble as a44px float, so only its initial lines reserve space. Short notes retain intrinsic width with a bounded minimum of72px+2em, capped at100%; they are not forced full-width. Paragraph margins preserve text inset without reducing float exclusion. In-bubble edit foreground and hover remain legible in dark theme.

Verification: typecheck and175 unit tests passed; production build passed.20 unique actual Brave browser tests passed with sandbox enabled: five geometry widths320/390/599/600/1280;1-character/2-character/emoji/long text at320/390/600/1280;44px hitbox containment and glyph nonoverlap at15px/21px; editor keyboard/persistence/cancel/delete, reveal timeout, selection/swipe, search pills, rating-only edges and timeline overlays. Classic-scrollbar geometry uses clientWidth and direct composer-edge comparison instead of a hardcoded viewport width. Helpers explicitly tap bubble content rather than the relocated edit button. The initial short-bubble74.75px regression was detected and corrected before publishing.

This layout change does not implement the pending tag-modal viewport-stability work and does not establish real Android/iOS keyboard acceptance.
