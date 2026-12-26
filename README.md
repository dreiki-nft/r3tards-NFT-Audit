# r3tards NFT Audit

Public read-only transparency package for the r3tards NFT collection on Monad.

This repository is meant to document what can be verified from committed on-chain/indexed data snapshots and what remains heuristic or unproven. It avoids treating project statements as proof unless there is supporting data in the repo.

## Scope

This package covers:

- mint proceeds and mint classification
- matched likely royalties received by the royalty/deployer wallet
- deployer-specific validator stake with `forthenads`
- official/project wallet attribution and optional wallet-control attestations
- locked/team supply ownership proof
- community burn proofs
- reproducibility, validation, checksums, and safety notes

## Canonical snapshot

| Field | Value |
|---|---:|
| Chain | Monad |
| Chain ID | 143 |
| Collection | r3tards NFT |
| NFT contract | `0x200723A706de0013316E5cd8EBa2b3f53DD90c29` |
| Start block | `67,220,770` |
| Snapshot block | `77,822,541` |
| Deployer / royalty wallet | `0x40Ea55E0b8f02f8eBc9D91e082e202ed988647fA` |
| Validator | `forthenads` / ID `154` |

Canonical config is stored in [`config.json`](./config.json).

## Community report

- [Read the report online on Google Docs](https://docs.google.com/document/d/1YThsq_uFOJSFsfGnHQsTJdJDZ7MaucK_ouZW56igelA/edit?usp=sharing)
- [Download the report as DOCX](./r3tards-transparency.docx)
- [Download the report as PDF](./r3tards-transparency.pdf)

## December 2026 update

A second snapshot, taken at block `134,292,273` (2026-12-26), sits next to the canonical one in [`snapshots/2026-12-26/`](./snapshots/2026-12-26/). The May files, release and signatures below are unchanged.

| Category | May 2026 | December 2026 |
|---|---:|---:|
| Matched likely royalties | 78,483.61 MON in 241 txs | **131,354.17 MON in 354 txs** |
| Deployer stake with `forthenads` | 281,946.17 MON | 200,147.93 MON |
| Deployer shMON committed to FastLane | 0 | 21,122.68 shMON, worth 35,294.42 MON |
| Staking rewards claimed since May | n/a | 15,059.04 MON |
| Burned NFTs | 2 | 2 |
| NFTs in the team lock | 35 | 35 |

**What changed in the stake.** Since May the deployer wallet unstaked 83,111 MON from `forthenads`. On October 4, 2026 it staked 34,444 MON for shMON ([tx](https://monadscan.com/tx/0x2c66c3b5cd339fd755ee4140782fa0e63e739d9efe70974a9a9922d85108e12c)) and committed it to FastLane ([tx](https://monadscan.com/tx/0x77eca429fc3cfd0b074a6f7fded2133093dd29e6616b889b6a2bf2acad022564)) for the private RPC that [r3OS](https://r3os.app) runs on. That MON is still staked. It is not revenue.

**Transfers to the builder.** Since the May snapshot, the builder's personal wallet received 146,254 MON from the deployer wallet and sent back 39,558 MON. The net 106,696 MON covered r3OS running costs (subscriptions the builder first paid himself) and the builder's own pay for working on it full-time. The amounts are native MON transfers read from the explorer on December 26, 2026. What they were for is the project's own statement: receipts are not in this repo.

**How royalties are matched now.** Same rule as in May: a payment to the royalty wallet counts when an r3tard changed hands in the same transaction. May checked each payment's receipt. This snapshot compares transaction hashes with the collection's full transfer list, because many RPCs no longer serve old receipts. Up to the May block both give 78,483.61 MON in 241 transactions. The same limitations apply.

To take a new one: `ETHERSCAN_API_KEY=... RPC_URL=... node snapshots/take-snapshot.mjs`

## Quick summary (May 2026 snapshot)

| Category | Result | Proof status |
|---|---:|---|
| Total minted lifetime | 1,033 NFTs | Verified from ERC-721 mint events |
| Current supply at snapshot | 1,031 NFTs | Reconciled as 1,033 minted minus 2 transfers to dead address |
| Direct paid mints | 705 NFTs / 234,765 MON | Verified from direct tx value to NFT contract |
| Router/forwarder paid mints | 160 NFTs / 53,280 MON | Verified from internal native MON transfers to NFT contract |
| Free mints | 168 NFTs | Verified as minted with no native payment trace in committed evidence |
| Total proven paid mint proceeds | 288,045 MON | 234,765 + 53,280 MON |
| Matched likely royalties | 78,483.61 MON-equivalent | Heuristic match; see royalty limitations |
| Deployer-specific validator stake | 281,946.1742440292 MON | Recalculated from delegate/undelegate events and snapshot-bounded state/read evidence |
| Locked contract current holdings | 35 NFTs | Verified from ERC-721 ownership derivation |
| Lock source/tests/bytecode | 3 years + 1 day duration; owner-gated withdrawals; 31/31 Foundry tests passed; deployed runtime logic matches committed source after Solidity metadata stripping | Verified from committed source, deterministic tests, deployed state read, and bytecode match evidence |

## Reproduce the audit

Install dependencies with lifecycle scripts disabled before rebuilding or validating. This installs `ethers`, which is required for offline signature verification, without running package lifecycle scripts:

```bash
npm install --ignore-scripts
```

Rebuild committed derived outputs from committed snapshots, including the offline validator-summary normalization:

```bash
npm run rebuild
```

Validate consistency and file-hash integrity:

```bash
npm run validate
```

`npm run validate` recomputes SHA256 hashes for every file listed in `data/checksums.json` and also verifies `REPORT_HASHES.txt`. If README, report files, or generated outputs change without regenerated checksums, validation fails.

Regenerate deterministic checksums and report hashes:

```bash
npm run checksums
```

Rebuild outputs use the canonical deterministic `generatedAt` value from `config.json` instead of wall-clock time, so repeated offline rebuilds should not rewrite files.

Subfolder rebuilds:

```bash
cd r3tards-mint-proceeds-audit && npm run rebuild
cd r3tards-royalty-audit && npm run rebuild
cd r3tards-validator-stake-audit && npm run rebuild
cd r3tards-locked-supply-audit && npm run rebuild
```

Optional on-chain lock-state read. This requires installing the lock audit dependency first:

```bash
cd r3tards-locked-supply-audit
npm install --ignore-scripts
RPC_URL="https://rpc.monad.xyz" SNAPSHOT_BLOCK=77822541 npm run fetch:state
```

Network fetches, when needed, require read-only environment variables. See `.env.example` files. The validator `rebuild` script is offline and recomputes `validator-stake-output/summary.json` from committed validator evidence; use `npm run validator:fetch` only when intentionally refreshing read-only network data.

## Required environment variables for network fetches

| Variable | Required for | Notes |
|---|---|---|
| `ETHERSCAN_API_KEY` | indexed explorer/API fetches | Read-only API key. Do not commit it. |
| `RPC_URL` | RPC lookups | Defaults to `https://rpc.monad.xyz` in scripts where supported. |
| `START_BLOCK` | optional override | Canonical default is `67220770`. |
| `SNAPSHOT_BLOCK` / `END_BLOCK` | optional override | Canonical default is `77822541`; overrides produce non-canonical outputs. |

## Output files

### Mint proceeds

| File | Meaning |
|---|---|
| `r3tards-mint-proceeds-audit/mint-proceeds-output/mint_events_from_zero.csv` | ERC-721 mint events from zero address. |
| `r3tards-mint-proceeds-audit/mint-proceeds-output/mint_txs_with_native_value.csv` | Mint transaction values and high-level tx metadata. |
| `r3tards-mint-proceeds-audit/mint-proceeds-output/raw_internal_txs_for_nft_contract.json` | Indexed internal native MON transfers involving the NFT contract. |
| `r3tards-mint-proceeds-audit/mint-proceeds-output/mint_classification.csv` | Token-level mint classification and evidence. |
| `r3tards-mint-proceeds-audit/mint-proceeds-output/mint_classification_summary.json` | Mint classification totals and reconciliation. |
| `r3tards-mint-proceeds-audit/mint-proceeds-output/withdrawals_from_nft_contract.csv` | Native MON withdrawals from the NFT contract. |

### Royalties

| File | Meaning |
|---|---|
| `r3tards-royalty-audit/royalty-audit-v4-output/all_indexed_inbound_payments.csv` | All indexed inbound MON/WMON payments to the royalty wallet used as candidate payments. |
| `r3tards-royalty-audit/royalty-audit-v4-output/checked_payment_txs.jsonl` | Receipt-level checks for candidate payment transactions. |
| `r3tards-royalty-audit/royalty-audit-v4-output/likely_royalties.csv` | Compact matched likely royalty summary by transaction. |
| `r3tards-royalty-audit/royalty-audit-v4-output/likely_royalties_evidence.csv` | Evidence-oriented CSV with tx, asset, amount, token IDs, transfer parties, evidence, and confidence. |
| `r3tards-royalty-audit/royalty-audit-v4-output/summary.json` | Royalty totals and limitations. |

### Validator stake

| File | Meaning |
|---|---|
| `r3tards-validator-stake-audit/validator-stake-output/summary.json` | Offline-rebuilt validator and deployer-specific stake summary from committed validator evidence. |
| `r3tards-validator-stake-audit/validator-stake-output/specific_delegator_delegation_events.csv` | Deployer-specific delegate events. |
| `r3tards-validator-stake-audit/validator-stake-output/specific_delegator_undelegation_events.csv` | Deployer-specific undelegate events. |
| `r3tards-validator-stake-audit/validator-stake-output/specific_delegator_state.json` | Deployer-specific current staking state. |

### Locked supply and burns

| File | Meaning |
|---|---|
| `r3tards-locked-supply-audit/locked-supply-output/locked_tokens.csv` | Token IDs currently owned by the lock contract at snapshot. |
| `r3tards-locked-supply-audit/locked-supply-output/locked_supply_summary.json` | Locked supply proof summary, source/test evidence, and proof boundaries. |
| `r3tards-locked-supply-audit/locked-supply-output/lock_contract_source_analysis.json` | Static analysis of the provided NFTTimeLock source and Foundry test-result summary. |
| `r3tards-locked-supply-audit/locked-supply-output/lock_contract_state_read.json` | Read-only RPC output for deployed unlockTime/getOwners/nftContract at the canonical snapshot block when committed. |
| `r3tards-locked-supply-audit/locked-supply-output/lock_bytecode_verification.json` | Deployed bytecode/source equivalence summary. Current status: `verified_match` with metadata-stripped runtime logic match evidence. |
| `r3tards-locked-supply-audit/contracts/NFTTimeLock.sol` | Provided lock contract source. |
| `r3tards-locked-supply-audit/test/NFTTimeLockTest.t.sol` | Provided deterministic Foundry tests. |
| `r3tards-locked-supply-audit/test-results/foundry-test-output.txt` | Recorded local `forge test -v` output: 31 passed, 0 failed. |
| `r3tards-locked-supply-audit/locked-supply-output/burn_proofs.csv` | Burn/dead-address token transfer proof. |
| `collection-info/official_wallets.csv` | Wallet labels, attribution, evidence source, and confidence. |
| `collection-info/wallet-attestations/*.json` | Per-owner wallet-control attestations. For this release, all four expected owner wallets have signed the canonical message. |
| `collection-info/wallet_attestation_evidence.json` | Offline EIP-191 signature-verification result for wallet-control attestations. |
| `reviews/reviewer_attestation_evidence.json` | Offline EIP-191 signature-verification result for optional independent reviewer attestations. |
| `collection-info/burn_proofs.csv` | Community-facing burn proof file with txs and links. |

## Mint proceeds methodology

The mint proceeds claim is now token-level, not only a formula.

`mint_classification.csv` accounts for all 1,033 minted tokens:

| Classification | Count | Amount | Evidence |
|---|---:|---:|---|
| `direct_paid_mint` | 705 | 234,765 MON | Native `tx.value` sent directly to NFT contract. |
| `router_paid_mint` | 160 | 53,280 MON | Internal native MON transfer into NFT contract in same mint transaction. |
| `free_mint` | 168 | 0 MON | No direct or internal native payment trace found in committed evidence. |
| `unknown_unproven` | 0 | 0 MON | None after current reconciliation. |

Total proven paid mint proceeds:

```text
234,765 MON direct + 53,280 MON router/internal = 288,045 MON
```

The router/forwarder evidence includes transactions that call `0xdb9b1e94b5b69df7e401ddbede43491141047db3` and contain internal native MON transfers into the NFT contract. This repository proves the payment flow from committed internal transfer evidence. It does not require treating the router label itself as proof.

## Royalties methodology

Royalties are reported as **matched likely royalties**.

A payment is counted when:

1. an indexed inbound MON/WMON payment reaches the royalty wallet, and
2. the same transaction contains a secondary ERC-721 transfer for the r3tards NFT contract.

This produces:

| Source | Amount |
|---|---:|
| WMON normalized 1:1 | 22,950.598 MON-equivalent |
| Native MON internal transfers | 55,533.012 MON |
| Native MON direct transfers | 0 MON |
| Total matched likely royalties | 78,483.61 MON-equivalent |
| Matched likely royalty txs | 241 |

Limitations:

- False positives are possible if a non-royalty inbound payment occurs in the same transaction as a secondary transfer.
- False negatives are possible if royalties were paid through an unindexed route, another asset, or a different transaction.
- This does not prove enforcement; it documents matched receipts.

## Validator stake methodology

The deployer-specific validator stake is reported separately from revenue.

Formula from committed event outputs:

```text
317,501.1742440292 MON delegated
- 35,555 MON undelegated
= 281,946.1742440292 MON net delegated
```

Validator stake is not creator revenue. It is MON committed to validator operations. Event-history totals are bounded to the canonical snapshot block; validator/delegator state reads should be described using the `validatorStateBlockTag` recorded in `summary.json`.

## Official wallets and wallet-control attestations

Official/project wallet labels are listed in [`collection-info/official_wallets.csv`](./collection-info/official_wallets.csv). Each row includes:

- address
- attribution
- evidence source
- confidence
- notes

The repo avoids implying personal identity, beneficial ownership, or custody beyond documented attribution. Wallet-control attestations are a separate optional proof layer.

For release `snapshot-77822541-v8`, `config.json` defines this canonical EIP-191 message:

```text
r3tards NFT audit wallet attestation | chainId 143 | NFT 0x200723A706de0013316E5cd8EBa2b3f53DD90c29 | lock 0xec823eaffa4584f482a0d9c3e634840d14066242 | snapshot 77822541 | release snapshot-77822541-v8
```

The current committed attestation files contain EIP-191 signatures from all four expected owner wallets. Each signature is counted as verified only when `collection-info/verify-wallet-attestations.mjs` recovers the listed owner address from the exact canonical message using `ethers.verifyMessage`.

Current wallet-control status: `4/4` owner wallets cryptographically attested by owner signature; `0/4` pending. This proves key control for the canonical release-bound message only; it does not prove personal identity or beneficial ownership.

Run the verifier with:

```bash
npm run attestations:verify
```

## Independent review status

This repository includes an external-reviewer attestation scaffold, but it does not claim independent review unless a real signed reviewer attestation verifies to a non-owner address.

Current independent-review status: no signed external reviewer attestation is committed. This remains a self-contained reproducible transparency/proof package, not a third-party security audit.

Reviewer reproduction instructions live in [`REVIEW.md`](./REVIEW.md). The optional reviewer signature template lives in [`reviews/REVIEWER_ATTESTATION_TEMPLATE.md`](./reviews/REVIEWER_ATTESTATION_TEMPLATE.md).

Run the reviewer-attestation verifier with:

```bash
npm run review:verify
```

## Locked/team supply

The repo now includes four lock-evidence layers and one explicit proof boundary:

1. **On-chain custody proof from ERC-721 transfers:** 35 NFTs are verified as owned by the lock contract at the snapshot block.
2. **Provided source/test proof:** `NFTTimeLock.sol` defines four allowed owner addresses, stores the NFT contract in the constructor, sets `unlockTime = block.timestamp + (3 * 365 days + 1 days)`, and restricts `withdrawNFT` / `withdrawMultipleNFTs` with `onlyOwner` and `onlyAfterUnlock`. The included Foundry output records 31 tests passed and 0 failed.
3. **Deployed-state read:** `lock_contract_state_read.json`, when committed, records read-only RPC results for `unlockTime`, `nftContract`, `getOwners`, and `isOwner` on the deployed Monad contract.
4. **Bytecode/source equivalence proof:** `lock_bytecode_verification.json` records `sourceEquivalenceStatus: verified_match`. The committed `NFTTimeLock.sol` source compiles to runtime bytecode whose metadata-stripped executable logic matches the deployed lock contract bytecode recorded in `lock_bytecode_match_evidence.json`.

Use this wording:

> 35 NFTs are verified as held by the locked team supply contract at snapshot. The committed `NFTTimeLock.sol` source and deterministic Foundry tests show a 3-year-plus-1-day timelock, four owner addresses, and owner-only withdrawals after unlock. The deployed state read documents the configured NFT contract, owner set, and unlock date at the canonical snapshot block. The deployed runtime bytecode has been compared against the committed source and the metadata-stripped executable runtime logic matches.

## Burn proofs

Two tokens are verified as transferred to the dead address by committed ERC-721 transfer events:

| Burn | Token ID | Tx |
|---|---:|---|
| #1 | 257 | `0x6e8d254e9a44a310814c73cae0271237e8f46157df5c05df3264ba4644b18032` |
| #2 | 296 | `0x465c8c18e0089db770bcdfe6e69603ae145eac4b62b82e900bbd6f4b7b35edc7` |

The mechanism documented here is transfer to `0x000000000000000000000000000000000000dEaD`, not a contract-level burn function.

## Verified, inferred, and unresolved claims

### Verified from committed data

- 1,033 ERC-721 mint events.
- 705 direct paid mints / 234,765 MON.
- 160 router/internal paid mints / 53,280 MON.
- 288,045 MON total proven paid mint proceeds.
- 241 matched likely royalty transactions totaling 78,483.61 MON-equivalent.
- 2 dead-address burn transfers.
- 35 NFTs currently held by the lock contract.
- Source-level lock behavior from provided `NFTTimeLock.sol`: 3-year-plus-1-day duration, four owner addresses, and `onlyOwner` + `onlyAfterUnlock` withdrawal guards.
- Deterministic Foundry test run: 31 passed, 0 failed.
- Deployer-specific validator net delegated amount from event math.
- Validator/delegator state reads recorded at canonical snapshot block `77,822,541`.
- Lock deployed bytecode/source equivalence: `verified_match` with metadata-stripped runtime logic match evidence.

### Inferred or heuristic

- Royalty matches are heuristic, based on same-transaction payment + secondary NFT transfer.
- Router/forwarder contract labels are inferred from transaction behavior unless external contract labels/source are added.
- Some wallet attributions are project-documented rather than cryptographically proven ownership claims.

### Not proven by current repo

- Complete marketplace attribution for every royalty payment.
- Total royalties owed but unpaid.
- A per-delegator sum for the full `forthenads` validator.
- Third-party security-audit sign-off; this repository is a self-contained public transparency/proof package.

## Data integrity

Checksums and row counts are in [`data/checksums.json`](./data/checksums.json). The manifest includes README, claim-status/data-dictionary files, raw/derived audit outputs, report files, lock source/tests, and proof artifacts.

`npm run validate` recomputes hashes and fails if any listed file differs from the committed checksum manifest. It also checks for stale release-tag references, stale validator-state wording, and stale lock bytecode proof-boundary wording. `REPORT_HASHES.txt` separately pins the DOCX, PDF, and `data/checksums.json` hashes.

Regenerate with:

```bash
npm run checksums
```

## Safety note

See [`SECURITY.md`](./SECURITY.md). Scripts are read-only and should never require private keys, seed phrases, signatures, token approvals, or a connected wallet.

## Claim Status, Data Dictionary & Report Hashes

Additional reproducibility files:

- [CLAIM_STATUS.md](CLAIM_STATUS.md)
- [DATA_DICTIONARY.md](DATA_DICTIONARY.md)
- [REPORT_HASHES.txt](REPORT_HASHES.txt)
- [RELEASE_INTEGRITY.md](RELEASE_INTEGRITY.md)

## Canonical Release

The canonical public snapshot for this audit is:

- Release: https://github.com/dreiki-nft/r3tards-NFT-Audit/releases/tag/snapshot-77822541-v8
- Snapshot block: 77,822,541
- Release tag: `snapshot-77822541-v8`

This release contains the frozen PDF/DOCX report, checksum files, and reproducibility artifacts for the public r3tards NFT transparency audit.

