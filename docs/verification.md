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
