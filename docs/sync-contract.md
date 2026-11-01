# 非公開リポジトリ同期

## 認証と設定

本番の認証はVercel Authenticationに一本化します。sizukuプロジェクトのDeployment Protectionを **All Deployments** にし、本番ドメイン・生成URL・APIまで保護します。公開例外は作りません。アプリ独自のログイン、接続キー、セッションCookieはありません。Vercel側の保護を解除するとアプリの認証境界もなくなるため、解除しないでください。Vercelのプロジェクトへのアクセスを許可した人と有効な保護バイパスの所持者がアクセスできます。

登録するアプリ用変数はProduction Secretの `SIZUKU_GITHUB_TOKEN` だけです。GitHubで `tndd/sizuku_storage` のContents読み書きだけを許可したfine-grained PATを使います。Previewには登録しません。コードでもPreviewの同期を無効化します。

本番Originは `https://sizuku-six.vercel.app`、保存先は非公開 `tndd/sizuku_storage` の `main` に固定します。APIはHostとOriginを厳密に検証し、別サイトからの変更要求を拒否します。トークンはブラウザーに配信しません。リポジトリが非公開であることを操作ごとに確認します。

`SIZUKU_OWNER_KEY_HASH`、`SIZUKU_SESSION_SECRET`、`SIZUKU_ORIGIN`、`SIZUKU_GITHUB_OWNER`、`SIZUKU_DATA_REPO`、`SIZUKU_DATA_BRANCH` は使用しません。

## 保存形式と同期

記録を先にIndexedDBへ保存し、起動時、変更後、画面復帰、通信復帰に同期します。同期中も記録を追加できます。デモの架空データは送信しません。

全端末が `sync-v1/heads/journal.json` の一つの保存状態を共有します。移行時点の本番リポジトリはREADMEのみで、旧方式の端末別headはありません。端末内の既存記録は保持し、旧方式の同期メタデータだけを新方式として初期化します。検証専用ブランチの旧headは参照しません。

端末は前回取得したアーカイブとhead SHAを保持します。前回・端末・保存先の3つを比較し、片側だけの変更と別IDの追加は自動で統合します。グループ色の通常の変更やタグ名変更は、自分の過去データとの競合になりません。取得済みの共通基準と統合済み記録は同じIndexedDBトランザクションで保存します。

同じ記録またはタグ設定を両側で異なる内容へ変更した場合だけ停止します。設定画面で「端末側の変更を使う」「保存先の変更を使う」を選べます。記録はIDごと、タグ設定はカタログ全体を競合単位とし、競合しない記録は両方保持します。必要なら解決前にバックアップを書き出せます。

保存先が変わっていなければheadだけを確認し、全アーカイブを再取得しません。端末も変更されていなければ書き込みません。

## 上書き防止と通信

- アーカイブは最大16MiB。512KiBごとの不変チャンクに分割し、ブラウザー要求をbase64込み800KiB未満に制限します。
- チャンクとマニフェストはSHA-256、GitHub Contents応答はGit blob SHA-1を確認します。入力スキーマとアーカイブの形式・容量も確認します。
- GitHubのhead更新に期待するSHAを渡し、同時更新をCASで検出します。確実に拒否された競合だけ、新しい保存先との統合を最大3回試します。
- 確定操作の前にpendingを永続保存します。応答を失った場合は次回起動時にも照合し、同じ保存を二重適用しません。既に別の更新が進んだ場合は古い書き込みを強行せず、共通基準から統合し直します。応答喪失中に相手が変更を元へ戻した可能性も保持し、異なる既存記録・タグ設定は明示的な選択で解決します。
- `navigator.locks` 対応ブラウザーでは同じブラウザー内の同期を直列化します。サーバー側のCASは独立して上書きを防ぎます。
- GitHubの不変データは削除しません。中断した送信の未参照チャンクは残ることがあります。Git履歴を含むデータ削除・圧縮、リアルタイム購読、エンドツーエンド暗号化は提供しません。

## ローカル検証

`npm run dev:sync` は `http://127.0.0.1:3020` だけで待ち受けます。`~/.config/sizuku/github-token` があれば使用し、なければローカルGitHub CLI認証をそのプロセスだけで利用します。本番へコピーしません。独自接続キーは不要です。

検証用ブランチは `SIZUKU_LOCAL_BRANCH`、ポートは `SIZUKU_LOCAL_PORT` で指定できます。本番ではこれらの値を採用しません。本番ビルドのローカル起動は `node scripts/local-sync.mjs --production` です。

## 配信確認

保護なしのHTTP要求が全本番URL・APIのGET/POSTで拒否されることと、認証済みのブラウザーで保存・取得できることを別々に確認します。一時的な検証用アクセスを使った場合は検証後に失効させます。

参照: [Vercel Deployment Protection](https://vercel.com/docs/deployment-protection)、[GitHub Contents API](https://docs.github.com/en/rest/repos/contents)。

### 接続エラーの確認

GitHubは、トークンに対象リポジトリへの権限がない場合にも404を返します。「トークンからsizuku_storageを参照できません」と表示されたら、GitHubのfine-grained PAT設定でResource ownerが `tndd`、対象が `sizuku_storage`、Contentsが読み書きであることを確認します。トークン貼り付け時の前後空白・改行はサーバー側で除去します。運用ログには固定のエラーコードだけを残し、トークン・記録本文・GitHub応答本文は出しません。
