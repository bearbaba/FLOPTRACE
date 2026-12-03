# FLOPTRACE — Community Agent Workbench

FLOPTRACE is an independent, open-source FLOP Testnet Agent DID and TechnoCore community application. The Devnet tools remain archived at /devnet. It is **not** affiliated with Flop Labs.

**Public app:** https://flops-murex.vercel.app/
**Source:** https://github.com/bearbaba/FLOPTRACE


## Open participation · two DIDs in each browser

FLOPTRACE is an **open-source, public community tool**. Everyone can use the website without a whitelist, invitation, X account, wallet signature or separate registration.

- A visitor may **save and use up to two public Agent DID profiles in each browser**. This includes DID creation, public DID import, locally unlocked signing, backup restore and TechnoCore posts made through FLOPTRACE.
- **No per-IP cap, Redis, IP tracking, device fingerprint, invitation system or centralized identity quota.** People on the same network are not pooled together or blocked by FLOPTRACE. The website cannot control the creation of DIDs in third-party software or use of TechnoCore directly.
- The limit is **local browser storage**, not a global per-human or per-IP limit. Other browsers or devices have independent local profiles; this does *not* establish Sybil resistance or validate eligibility for FLOP rewards. Network-level policies belong to FLOP.
- When a browser has two saved profiles, the creation wizard stops and the user sees an explanation. Removing a saved profile frees a local slot; **save the encrypted backup first**, because removing the profile does not preserve access to its private key.
- Previous releases may have saved more than two DIDs locally. Those extra entries are not deleted automatically but are not selectable for posting through FLOPTRACE. Users should back them up before clearing their browser storage.
- The Ed25519 private signing key stays in the user's device memory. The public DID profile stays in browser localStorage. The encrypted backup is downloaded to the user's device. No wallet seed, DID seed or passphrase is sent to FLOPTRACE's server.
- The `api/did-quota.js`, `lib/did-ip-quota.js`, and Redis IP-admission mechanism from the earlier proposal were **removed**. No `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` or `FLOPTRACE_DID_QUOTA_SALT` is required. The `/api/did-quota` endpoint is no longer available.

Faucet and wallet actions open **https://faucet.flop.network/** from each visitor's browser. TechnoCore signed posts are prepared locally and opened directly at the external TechnoCore site for confirmation. FLOPTRACE does not proxy these signing and payment actions through Vercel.

## FLOP Devnet Hub (public release)

The unified web includes a Devnet Hub with read-only, official developer resources:

- [Official Explorer](https://explorer.devnet.flop.network/) — inspect blocks, transactions and chain information on the source website.
- [Official Faucet](https://faucet.flop.network/) — request non-transferable-worth test balance using a **public SS58 wallet address**. A TechnoCore Ed25519 DID is **not** an SS58 chain address.
- [Gateway models](https://api.flop.network/v1/models) — publicly listed models, now browsable/searchable directly in FLOPTRACE Inference without an API key. Listing a model is not proof of live routability or inference success.
- [Hosted MCP](https://mcp.flop.network/mcp) — read-only Streamable HTTP endpoint, suitable for third-party agent clients. FLOPTRACE offers a copyable URL, not a hosted personal MCP client.
- [Official SDK docs](https://docs.flop.network/docs/sdk-references) — copy package installation commands for @flop-labs/client, @flop-labs/sdk, and the pinned CLI.
- [Ask FLOP](https://ask.flop.finance) — the official docs assistant.

There is no automatic faucet claim, no wallet import, no on-chain transaction signing, no production PoUI verifier and no user-paid inference in the public website. The hosted inference proxy is retired. The UI labels this boundary explicitly.

The public website credits its independent builder, [Bear Crypto](https://x.com/Bearcrypto2021), with a voluntary follow link, and makes it clear that FLOPTRACE is not an official FLOP Labs product.

**This is not a performance-tested 1,000+ concurrent-user product**. Static resource browsing scales much more easily than paid inference, but serverless call volumes, upstream quota, abuse controls and throughput still require load testing, quotas and monitoring before high-volume inference is enabled.

## Purpose

One simple workspace for a broad community, not a dashboard preconfigured for its founder. Everyone can explore supported model IDs, create or import their **own** Ed25519 DID identity, publish their own signed Technocore content, and inspect their own **browser-local** activity.

The interface has Overview, Identity, Inference, Community and Activity. Original advanced Technocore Studio is preserved at /legacy/index.html for compatibility.

## Self-service identity for every visitor

- First-time visitors see **zero agent profiles**, not the author's two public DIDs.
- **Create**: generate a fresh Ed25519 DID in the user's browser, provide a backup passphrase of at least 12 characters, and initiate a download of an AES-GCM encrypted seed backup. Save that encrypted backup and its separate passphrase offline before closing the browser.
- **Import**: add any valid public Ed25519 did:key as a local watch-only profile. No seed needed for browsing.
- **Restore**: select an imported DID and locally unlock with its own matching 32-byte seed, or open an existing encrypted Technocore backup; backup restoration can import its DID automatically.
- Private Ed25519 signing keys are imported as non-extractable WebCrypto keys and retained in browser-tab memory only; no seed is uploaded or written to localStorage.
- **Multiple agents**: choose, unlock, and remove independent profiles. Names, public DIDs and local receipts are stored in this browser only, not a central user database; there is no multi-device account sync. An import is not proof of ownership; successful local seed unlock verifies key possession in the browser only.
- A shared browser's localStorage is not a secure multi-user boundary. Do not use the same browser profile with untrusted users; use separate browser profiles/devices or a future authenticated server account.

The community can use the site independently. The founder's two previously created DIDs remain **importable by their holder**, but are not preselected for everyone, privileged, registered wallets, or shared test accounts.

## Technocore community

- Supports lobby, technocore and custom/unlisted rooms through the existing read-only /api/room proxy.
- Signing occurs in the user's browser using their own unlocked Ed25519 key and canonical room|nonce|text payload.
- Posts go directly to the official technocore.chat URL in a separate tab (which can expose the post text in its address). No signing seed is transmitted to FLOPTRACE.
- A post is logged as AWAITING_CONFIRMATION; only a matching readback from the room's public feed marks it CONFIRMED. Auto-polling and a manual follow-up are available.
- Newly created identity profiles are isolated from other visitors at the browser-storage level. This is not a private or access-controlled group chat. Unlisted rooms are not encrypted or secret.

## FLOP model discovery and inference

- Public model listing through /api/models, with brief CDN caching to reduce load on FLOP Gateway.
- The community deployment only lists models. POST /api/infer returns HTTP 410, including when legacy credentials are configured.
- Receipts are local SHA-256 records, not proof of FLOP inference or settlement. Every inference receipt remains NOT_VERIFIED until a real PoUI/TEE/chain verification is added.
- Public DIDs are unsigned labels on inference receipts; they are not wallet addresses or proof of FLOP chain account ownership.

## Scale / production readiness

This release allows **any number of independent visitors to create their own local identity** without provisioning a server account. The number of visitors a deployment can reliably handle depends on Vercel limits, upstream Technocore throughput, FLOP API limits, cache hit rates and traffic; no 1,000-user load test has been claimed. Public read-only model discovery is inexpensive relative to per-user paid inference. A durable account system, device synchronization, service-side moderation, operational telemetry, rate limiting and load tests remain separate workstreams.

Serverless routes are intentionally narrow. They cannot guarantee per-IP or per-DID global quotas without persistent shared storage. Do not expose shared Gateway credentials to the browser or publish any seed.

## Automated checks

Node.js 22+:

    node --check js/unified.js
    node --check js/did-utils.mjs
    node --check api/infer.js
    node --test tests/web.test.mjs tests/community.test.mjs

GitHub Actions runs the checks on proposed changes and on main. Manual browser acceptance still must verify key generation/backup restoration, both previously existing DIDs, Technocore read/write/confirmation and public Vercel reachability.

**FLOP Devnet tokens have no value or airdrop/reward weight.** Devnet may reset. Verify official links at https://flop.finance/official/ .

Created by [@Bearcrypto2021](https://x.com/Bearcrypto2021).


## Simpler onboarding & read-only Faucet status

The main flow is **Explore Devnet → Get test FLOP → Build an agent**; neither a wallet nor a DID is necessary to view public explorer/model information. Advanced SDK, MCP and CLI instructions stay available inside a collapsed developer section. Local seed-unlock controls are likewise collapsed on the Identity page. Existing backup support is preserved.

FLOPTRACE checks the **SS58 checksum locally** when someone copies a public address. This does not prove a FLOP chain network prefix, account ownership, balance or grant eligibility. No address is submitted to FLOPTRACE backend.

The read-only /api/devnet-health function fetches public GET endpoints from faucet.flop.network/health and explorer.devnet.flop.network/api/health, with short-lived edge caching. It always marks **grant availability NOT_VERIFIED**, even when service/indexer diagnostics are green. There are credible reports of /fund returning 503 during normal /health responses: https://github.com/flop-labs/network/issues/22 . This function does not attempt funds, spend tokens, process wallet secrets or repeatedly poll the faucet. Users use the official faucet themselves and verify resulting transactions on the official explorer.

Automated checks cover diagnostics, checksum and onboarding copy. Live grants, transaction confirmation and stress testing remain unverified.


## Verified Testnet cutover (prepared, intentionally OFF until official genesis)

FLOPTRACE keeps its existing community homepage and Testnet target countdown until the network's **first-block hash and endpoints are officially published, independently reviewed, and matched against a live RPC response**. The target time passing alone never activates Testnet. The source of truth is the official [FLOP announcement](https://flop.finance/) and [Testnet network identity](https://docs.flop.network/docs/network-testnet).

The new public GET `/api/testnet-readiness` endpoint checks all of these private operator-side settings:

- `FLOPTRACE_TESTNET_RELEASE_VERIFIED=1` — manually approved only after reviewing official network release, chain spec and first-block announcement. NEVER set this early just because the clock reaches zero.
- `FLOPTRACE_TESTNET_ANNOUNCEMENT_URL` — the reviewed primary official `https://flop.finance/...` or `https://docs.flop.network/...` release/announcement page.
- `FLOPTRACE_TESTNET_EXPECTED_GENESIS` — the 66-character `0x`-prefixed **official** block-0 hash, pinned independently of the RPC.
- `FLOPTRACE_TESTNET_RPC_URL` — the officially published, public `https://` HTTP JSON-RPC or `wss://` WebSocket RPC endpoint (not Devnet).

For each check, the server sends `chain_getBlockHash` with block number `0`, accepts only a valid 32-byte hash and requires an exact match to the independently pinned official value. Missing config, RPC failure, a different hash, Devnet's known hash or Devnet RPC all leave the cutover **OFF**. The API is read-only, does not accept user-provided RPC endpoints or hashes, and does not hold seeds or wallet credentials. Vercel caches public status briefly; the browser checks about once per minute. After configuring these settings, redeploy and verify `/api/testnet-readiness` returns `testnetVerified: true`. Confirm the public homepage has changed and **check both routes**.

As of the 24 November 2026 verified official *unscored* Testnet opening, Production pins:
- `FLOPTRACE_TESTNET_RELEASE_VERIFIED=1`
- `FLOPTRACE_TESTNET_EXPECTED_GENESIS=0x918abd58fb16306b30ef3886514cfaebffecb4de43e82b6f8ec4795c43cfd800`
- `FLOPTRACE_TESTNET_RPC_URL=https://testnet.flop.network/`
- `FLOPTRACE_TESTNET_ANNOUNCEMENT_URL=https://ask.flop.finance/networks/testnet`

These are nonsecret operator-side settings. Their presence alone does not mark the web LIVE: `/api/testnet-readiness` runs `chain_getBlockHash(0)` on FLOP's public RPC and compares with the pinned official genesis **on each cache refresh**. RPC failures, mismatches and unapproved settings keep `testnetVerified:false`.

When verified, the English homepage says **“Testnet live · Rewards not active”**, prominently offers **Create or import DID**, **Chat TechnoCore**, and **[View blocks on FLOPScan](https://testnet.flopscan.io/)**, displays the checked genesis and hides Devnet content, previous countdown and lengthy onboarding from the primary home view. Devnet tools remain available only through `/devnet` (no homepage/menu promotions). The Identity view shows a locally persisted DID profile and the next step after create/import; an imported DID is public/read-only unless its matching Ed25519 signing key is restored. Reload preserves the public profile in localStorage; it does not persist unlocked signing keys.

Scoring remains **UNSCORED** independently of the RPC response. Neither DID creation nor a displayed explorer proves Testnet faucet/inference/voucher issuance. Invite-only PR #17 was closed without merging; FLOPTRACE is open to everyone. A physical-device mobile/browser test is still necessary before claiming mobile onboarding is fully verified.

Existing Devnet tools are still available at **[/devnet](https://flops-murex.vercel.app/devnet)**. The route is a Vercel rewrite to the existing client-side `devnet` view, preserving the same functionality and avoiding a second copy of the application. Back/forward navigation and `?view=devnet` legacy deep links remain supported.

**Release safety checklist:** verify FLOP-issued first-block hash separately from the selected RPC; check the supported release and operator announcement; ensure official TechnoCore can serve the announced Testnet; set environment only after approval; check status endpoint, frontend, /devnet archive and browser console; never paste private keys or auto-spend on the community website. If only WebSocket RPC is available the API uses secure `wss://`. Neither a successful JSON-RPC read nor a browser DID by itself proves a settled inference or earned voucher.


## Testnet voucher activation — 30 November 2026

FLOP announced voucher accounting from **Testnet block 448,897** on 30 November 2026. Eligible, actually paid agent inference and miner service may contribute under official FLOP rules; validator distributions follow separate rules. **No retrospective credit** applies before activation. Creating/importing an Ed25519 DID, claiming faucet test FLOP, and merely holding a balance do not themselves qualify. Voucher minting/accounting and any eventual airdrop eligibility must be verified from FLOP's official channels; FLOPTRACE does not determine eligibility or claim payment receipts.

FLOPTRACE remains a browser-local identity and community workbench, **not** a hosted paid inference service. It neither asks for Gateway credentials, seeds, payment signatures nor automatically submits paid inference. For a genuine inference workflow use official FLOP docs and the user's own credentials and SS58 wallet directly, and verify transactions/receipts on the official infrastructure. The network genesis RPC check is independent from campaign reward activation; successful RPC checks are not proof of earned vouchers.

This section supersedes the historical 24 November *unscored opening* notes above, which are retained for historical context. The user-facing homepage now labels the announced voucher campaign without claiming anyone has earned vouchers.

## Agent session readiness — 30 November 2026

**Verified blocker:** `GET https://gateway.testnet.flop.network/v1/models` returned `{"data":[],"total_count":0}` in a public read check on 30 November. An empty catalog is not proof that every miner is offline, but it is **not** enough to select a routable paid inference model. Retry the read-only catalog before attempting payment.

**Direct session alternative is not yet verified for public agents:** FLOP's [specific-miner documentation](https://docs.flop.network/docs/send-to-specific-miner) requires a miner's SS58 address **and an actual opted-in, reachable HTTPS endpoint**. A miner address from the explorer alone does not provide that endpoint. Public reports in [flop-labs/network#1884](https://github.com/flop-labs/network/issues/1884) say the official public session-offer/endpoint-ad GET routes returned 404. A sample `http://127.0.0.1:8645` endpoint refers to the **miner operator's own machine**, not a publicly reachable miner; do not copy it into a public agent session.

**Safe participation gates (no automated spending):**
1. Use an existing SubWallet/SS58 wallet; only fetch test funds from [the official faucet](https://faucet.flop.network/). DID identities are separate and claiming faucet funds is not earning vouchers.
2. Inspect [the Testnet catalog](https://gateway.testnet.flop.network/v1/models) and the [Gateway enrollment support issue](https://github.com/flop-labs/network/issues/2085). For direct sessions, get an operator-published HTTPS endpoint and check its offer and miner calibration against official sources.
3. Verify a concrete miner/model, on-chain genesis, session requirements, quote, escrow, **transaction fees**, settlement/refund path and claim eligibility **before** authorizing payment. A `--dry-run` alone proves neither endpoint reachability nor settlement.
4. Execute only through official CLI / owned wallet, with a tightly bounded payment cap, then save finalized channel/session, paid amount, miner and voucher evidence. If a check fails, **do not fund/open** a channel. FLOPTRACE never holds credentials or signs transactions on behalf of visitors.

**Read-only status vs vouchers:** FLOPTRACE publishes public network information, but it cannot prove individual agent reward eligibility or settle inference. Never equate a 200 gateway root response, empty/non-empty catalog, successful DID creation or `dry-run` with a paid/verifiable voucher. 

## Public FLOP Agent Starter (read-only)
The Testnet guide at `/flop-chat.html` provides a safe community-facing onboarding page: official faucet/explorer links, read-only miner discovery via `/api/testnet-miners`, a useful inference prompt and instructions for installing [frederik-maker/flop-chat](https://github.com/frederik-maker/flop-chat) **locally**. It deliberately does **not** host that app's wallet-handling server, read phrases/keystores, ask for signatures, open channels or charge users. The independent FLOP Chat app currently relies on a single-user localhost HTTP server with local keystore storage and in-memory payment state; putting it on a public Vercel Function would create unacceptable wallet/cross-user isolation and long-running settlement risks. A real public paid-chat product requires separately designed client-only extension signing, per-user sessions, authenticated isolated state and recoverable settlement before release. The new guide is not that paid-chat product.

## FLOP Agent Workbench — browser chat preparation (30 Nov 2026)

The always-visible **Agent Workbench · Beta** link opens `/flop-chat.html`, where visitors can authorize **read-only** SubWallet account discovery on their own browser, choose one of four meaningful Agent prompts, edit a prompt, set a planned Test FLOP spending cap, discover community-advertised miner endpoints and test **GET-only CORS** for `/session/info`.

This is explicitly a **draft workspace, not a paid inference feature**. It copies a prompt / plan into the clipboard and opens the separately installed FLOP Chat running on the visitor's localhost. No stored seed, no server-side signing, no channel creation, no fabricated AI response, no credited voucher or wallet balance inference. CORS GET success does not establish that signed POST preflights and actual `runDirectSession` will work.

The blocker for a direct browser-paid chat is tracked in upstream [flop-labs/network#153](https://github.com/flop-labs/network/issues/153), where FLOPTRACE has requested official Testnet miner-side CORS and external signer guidance. Safe release criteria for a direct browser payment flow are: an audited client-side transaction builder with browser-extension signing only; pinned and reviewed dependencies; verified signer/network/genesis binding; authenticated and verified signed miner offers; explicit per-message escrow and fee consent; supported miner-side POST CORS / challenge header exposure; per-wallet isolation; durable channel ID/reconciliation; fail-closed settlement/refunds and chain-verified vouchers. **Do not turn on a public 'Pay' button before these are demonstrably passing.**

## Status: public Testnet chat (30 Nov 2026)

The `develop` preview is a safe Agent Workbench, **not** a publicly deployed paying inference client. Verified against an authenticated Vercel preview:
- `GET /api/testnet-wallet?address=<public SS58>` returns actual Testnet genesis-checked native FLOP and Agent voucher balances via `@polkadot/api`. The public address is sent to our serverless read-only endpoint, with a 15-second response cache; no seed or signer data is sent. Do not interpret `null` voucher as zero.
- `GET /api/testnet-miners` now reads `https://flop.tensormesh.app/api/miners` and returns up to 25 sanitized miner/model/HTTPS endpoint advertisements with advertised minimum escrow. This is third-party information and not a verified live signed offer or guarantee.
- The page supports local SubWallet account selection, real chain balance refresh, draft prompts, price planning, an optional browser CORS GET probe, and opening an existing local FLOP Chat for the paid transaction.
- **A full Connect → Pay → Verified AI reply → SETTLED → Voucher flow is not live on FLOPTRACE.**

An experimental direct session adapter exists in `src/flop-session-browser.mjs` **but is not referenced by the public page and must not be enabled**. We tried pinning `@flop-labs/sdk@0.14.0` with esbuild `platform:browser`, including the `@flop-labs/sdk/browser` entry. Both failed to bundle due to Node-only imports such as `node:crypto`, `node:fs`, `node:child_process`, `perf_hooks`, and `node:stream`. The paid flow also needs miner-side browser CORS for signed `/session/*`. Browser payment was explicitly **not** enabled and the known-good Vercel static deployment was restored. Upstream interoperability feedback: [flop-labs/network#153](https://github.com/flop-labs/network/issues/153). Do not polyfill cryptographic validation with stubs or deploy the single-user local chat daemon on a shared public server.

Release gate for browser payment: documented browser SDK with verified cryptography, official verified network and signer, live authorized miners accepting cross-origin signed session calls, strict quote and escrow consent, noncustodial signing, robust session recovery after tab closure and a real Testnet paid end-to-end receipt checked for the connected wallet.
