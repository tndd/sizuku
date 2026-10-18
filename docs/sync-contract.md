# Private repository sync adapter (not enabled)

The `/api/sync` route remains HTTP 503. No live GitHub data upload or credential configuration has been performed. `lib/sync-server.ts` is server-side infrastructure tested using synthetic in-memory GitHub responses only.

## Current guarantees

- Server-owned configuration fixes the GitHub origin, owner, private data repository, branch, and authorized owner subject. The app and data repository must differ, case-insensitively. Configuration is copied/frozen. Redirects are refused. No client-supplied PAT, repository, path, or owner header is trusted.
- Default session verification always rejects, without contacting GitHub. A real provider must cryptographically verify the session before returning its subject. The owner subject must match exactly. Private repository metadata is checked for each operation.
- Archive validation permits at most 16 MiB and rejects duplicate record UUIDs. Device identifiers and Git blob hashes are bounded. Chunks are at most 512 KiB of bytes, including UTF-8 boundary-safe reconstruction; base64 JSON requests remain below 800 KiB. API response bodies are capped at 1 MiB. A manifest has at most 32 chunks and a checked total size.
- Immutable SHA-256-addressed chunks and manifests are uploaded sequentially and read back. Git blob SHA-1 and byte lengths are also checked. Only then is the per-device head written using the prior head blob SHA as compare-and-swap (CAS).
- Head generations increase monotonically, preventing stale ABA overwrites when contents return to a previously saved snapshot. An identical current snapshot is idempotent. A stale head with different contents returns `conflict`; it is never silently overwritten.
- A lost response or HTTP 5xx causes one reconciliation read, not another PUT. Exact bytes mean success; otherwise `result_unknown`. Access denial stops immediately. The future coordinator must retain result-unknown operations and reconcile them before resubmission.
- Different devices have separate heads. `listDevices` is limited to 64 devices; `readDevice` verifies every part before returning an archive. Archive merging remains the caller's responsibility and conflicts must remain explicit. There is no claim of CRDT or automatic conflict resolution.
- There is no garbage collection, deletion, or overwrite of immutable snapshot data. Orphans from incomplete uploads may remain safely unreferenced. A private repository provides access control, not end-to-end encryption.

## Required before enabling sync

1. Implement an approved verified owner session provider, authorization and CSRF/origin protection, plus request rate limits. Never substitute client-provided identity headers.
2. Implement bounded, resumable client-to-server upload and server-to-client download routes. The adapter chunks GitHub transfers, but that alone does not make a whole 16 MiB browser request fit Vercel limits. No current route accepts such a request.
3. Configure the separately approved private data repository and server-only credentials securely. No credentials belong in browser bundles or `NEXT_PUBLIC_*` variables.
4. Test real owner authentication, reconnect/reconciliation, concurrent devices, backup restore and production-sized transfer in the intended deployment. Obtain required authorization for actual private health-data transmission.

## Verification

`node --experimental-strip-types --test tests/sync-server.test.mjs`: 13 synthetic tests cover fail-closed authentication, separate/private repository checks, byte-size limits, Unicode chunk reconstruction, CAS, ABA, corrupt chunks, unknown results, no retry on denial, and duplicate UUID rejection. No logs contain archive contents or credentials.

Reference: https://docs.github.com/en/rest/repos/contents (read 2026-10-18).
