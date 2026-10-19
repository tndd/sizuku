# 非公開リポジトリとの同期

以下の最初の節は初期アダプターの契約です。認証付きHTTP APIとブラウザー同期の現行仕様・設定方法は末尾の2026-10-20節を参照してください。未設定の配信環境では引き続き503を返します。

## Current guarantees

- Server-owned configuration fixes the GitHub origin, owner, private data repository, branch, and authorized owner subject. The app and data repository must differ, case-insensitively. Configuration is copied/frozen. Redirects are refused. No client-supplied PAT, repository, path, or owner header is trusted.
- Default session verification always rejects, without contacting GitHub. A real provider must cryptographically verify the session before returning its subject. The owner subject must match exactly. Private repository metadata is checked for each operation.
- Archive validation permits at most 16 MiB and rejects duplicate record UUIDs. Device identifiers and Git blob hashes are bounded. Chunks are at most 512 KiB of bytes, including UTF-8 boundary-safe reconstruction; base64 JSON requests remain below 800 KiB. API response bodies are capped at 1 MiB. A manifest has at most 32 chunks and a checked total size.
- Immutable SHA-256-addressed chunks and manifests are uploaded sequentially and read back. Git blob SHA-1 and byte lengths are also checked. Only then is the per-device head written using the prior head blob SHA as compare-and-swap (CAS).
- Head generations increase monotonically, preventing stale ABA overwrites when contents return to a previously saved snapshot. An identical current snapshot is idempotent. A stale head with different contents returns `conflict`; it is never silently overwritten.
- A lost response or HTTP 5xx causes one reconciliation read, not another PUT. Exact bytes mean success; otherwise `result_unknown`. Access denial stops immediately. The future coordinator must retain result-unknown operations and reconcile them before resubmission.
- Different devices have separate heads. `listDevices` is limited to 64 devices; `readDevice` verifies every part before returning an archive. Archive merging remains the caller's responsibility and conflicts must remain explicit. There is no claim of CRDT or automatic conflict resolution.
- There is no garbage collection, deletion, or overwrite of immutable snapshot data. Orphans from incomplete uploads may remain safely unreferenced. A private repository provides access control, not end-to-end encryption.

## 初期版で残されていた接続要件（現行の実装状況は末尾参照）

1. Implement an approved verified owner session provider, authorization and CSRF/origin protection, plus request rate limits. Never substitute client-provided identity headers.
2. Implement bounded, resumable client-to-server upload and server-to-client download routes. The adapter chunks GitHub transfers, but that alone does not make a whole 16 MiB browser request fit Vercel limits. No current route accepts such a request.
3. Configure the separately approved private data repository and server-only credentials securely. No credentials belong in browser bundles or `NEXT_PUBLIC_*` variables.
4. Test real owner authentication, reconnect/reconciliation, concurrent devices, backup restore and production-sized transfer in the intended deployment. Obtain required authorization for actual private health-data transmission.

## Verification

`node --experimental-strip-types --test tests/sync-server.test.mjs`: 13 synthetic tests cover fail-closed authentication, separate/private repository checks, byte-size limits, Unicode chunk reconstruction, CAS, ABA, corrupt chunks, unknown results, no retry on denial, and duplicate UUID rejection. No logs contain archive contents or credentials.

Reference: https://docs.github.com/en/rest/repos/contents (read 2026-10-18).

## 2026-10-20: 認証付きHTTP APIとブラウザー同期

`.env.example` のサーバー用変数がすべて設定された環境だけで有効になります。未設定時は引き続き503を返します。データ保存先は非公開の `tndd/sizuku-data`、ソースは `tndd/sizuku` に分離します。

- ランダム生成した256ビットの所有者接続キーで `POST /api/sync/session` にログインします。サーバーにはSHA-256ハッシュだけを設定し、人間が決めたパスワードは使いません。`iron-session` で暗号化・認証した30日間のHttpOnly・SameSite=Strict Cookieを使用し、HTTPSではSecureを付けます。毎回、所有者と現在の接続キーハッシュを照合します。ハッシュかセッション秘密鍵の変更で既存セッションを無効化できます。ログアウトはこのブラウザーのCookieを消します。盗まれたCookieの全体失効には鍵の変更が必要です。
- ログイン・ログアウトを含むすべての変更操作で、設定済みの正確なOriginとHostを検証します。クロスサイトや別サブドメインの要求は拒否します。要求本文はストリームで上限を検査します。エラーには上流の本文・認証情報・記録を含めません。件数を制限したインスタンス単位のレート制限を設けますが、サーバーレス全体で共有するレート制限ではありません。
- アップロードは512 KiBずつ、base64を含めて800 KiB未満のHTTP要求に分割します。チャンクは不変で同じ内容の再送が可能です。確定操作はステージ済みの全内容を検証してから端末ごとのCAS headを公開します。取得時はマニフェストと各チャンクを個別に取得し、ハッシュとアーカイブ形式を確認します。
- すべての端末スナップショットを取得・検証・統合してから、IndexedDBの1回の永続トランザクションで反映します。同じUUIDの異なる記録や互換性のないタグ定義は上書きせず停止します。同期済みタグの名前変更などで競合した場合の手動解決UIは未提供です。
- 確定操作の前に、保留中のマニフェストと期待するheadを端末へ永続保存します。応答喪失後も再読み込みをまたいで保持し、次の同期で保存先を照合します。一致する内容を検証するか、同じ確定操作を再開します。予期しないheadは競合として停止します。送信途中のチャンクは同じ内容で安全に再送できます。
- 対応ブラウザーでは `navigator.locks` で複数タブを直列化します。未対応でもCASにより黙った上書きを防ぎます。記録は先に端末へ保存し、ログイン後の記録・タグ・追加読み込みの変更を少し待って送信します。同期中も記録を続けられ、追加分は次に送信します。手動同期・画面復帰・ネットワーク再接続で他端末の変更を取り込みます。デモ表示の架空データは送信しません。リアルタイム購読ではありません。
- 状態APIは設定・認証の状態と保存先だけを返します。同期が実際に成功するまでは接続成功を表示しません。GitHubの非公開リポジトリによるアクセス制御であり、エンドツーエンド暗号化は提供しません。

### ローカル接続

`npm run dev:sync` は `http://127.0.0.1:3020` だけで待ち受けます。`~/.config/sizuku/github-token` に値があれば使用し、なければ既存のローカルGitHub CLI認証をこのプロセスだけで利用します。後者をVercelへコピーしません。所有者接続キーと独立したローカル用セッション秘密鍵を `~/.config/sizuku/` に0600で生成します。設定画面で `owner-key.txt` を入力してログインし、「今すぐ同期」を選びます。本番ビルドをローカルで確認する場合は `node scripts/local-sync.mjs --production` を実行します。

### 本番接続

GitHubで **tndd/sizuku-dataだけ** にContents読み書きを許可したfine-grained PATを発行します。既存sizukuプロジェクトの **Production Secret** に `SIZUKU_GITHUB_TOKEN` として登録します。Origin、リポジトリ・ブランチ、接続キーハッシュ、独立したセッション秘密鍵も設定します。Previewには本番データの認証情報を渡しません。環境変数を変更した後は再配信します。

生成した接続キーは所有者のパスワードマネージャーかローカルの0600ファイルで保管し、PR・ブラウザー配信コード・URLには含めません。GitHubトークンが失効しても端末内の記録は残ります。

参照: [iron-session](https://github.com/vvo/iron-session)、[GitHubの権限限定トークン](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens)、[GitHub Contents API](https://docs.github.com/en/rest/repos/contents)。
