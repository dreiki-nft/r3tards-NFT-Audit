#!/usr/bin/env node
/**
 * r3tards NFT audit: a new dated snapshot next to the canonical one (which stays untouched).
 *
 *   ETHERSCAN_API_KEY=... RPC_URL=https://... node snapshots/take-snapshot.mjs
 *
 * Read-only. No wallet, no signatures, no dependencies. Never prints or saves the API key or the RPC URL.
 * Writes snapshots/<date>/: royalties/, stake_events.csv, stake.json, supply.json, summary.json
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'config.json'), 'utf8'))
const KEY = process.env.ETHERSCAN_API_KEY || ''
const RPC = process.env.RPC_URL || 'https://rpc.monad.xyz'
const STAKING = '0x0000000000000000000000000000000000001000'
const SHMON = '0x1b68626dca36c7fe922fd2d55e4f631d962de19c'
const PAUSE = Number(process.env.API_DELAY_MS || 350) // between explorer calls
const LAG = 300 // blocks behind the tip, so the explorer has indexed everything up to the snapshot
const TOPIC = {
  delegate: '0xe4d4df1e1827dd28252fd5c3cd7ebccd3da6e0aa31f74c828f3c8542af49d840',
  undelegate: '0x3e53c8b91747e1b72a44894db10f2a45fa632b161fdcdd3a17bd6be5482bac62',
  withdraw: '0x63030e4238e1146c63f38f4ac81b2b23c8be28882e68b03f0887e50d0e9bb18f',
  claim: '0xcb607e6b63c89c95f6ae24ece9fe0e38a7971aa5ed956254f1df47490921727b',
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const pad = (x) => BigInt(x).toString(16).padStart(64, '0')
const words = (hex) => (String(hex || '').replace(/^0x/, '').match(/.{64}/g) || []).map((w) => BigInt('0x' + w))
const mon = (wei) => {
  const s = (wei < 0n ? -wei : wei).toString().padStart(19, '0')
  const frac = s.slice(-18).replace(/0+$/, '')
  return (wei < 0n ? '-' : '') + s.slice(0, -18) + (frac ? '.' + frac : '')
}
const nice = (wei) => Number(mon(wei)).toLocaleString('en-US', { maximumFractionDigits: 2 })
/** Error text without the RPC URL or the API key. */
const clean = (e) => {
  let s = String(e?.message || e)
  for (const secret of [RPC, KEY]) if (secret) s = s.split(secret).join('[hidden]')
  return s.replace(/apikey=[^&\s]+/gi, 'apikey=[hidden]').replace(/https?:\/\/\S+/g, '[url]').slice(0, 300)
}

async function retry(run, tries = 6) {
  for (let i = 1; ; i += 1) {
    try {
      return await run()
    } catch (e) {
      if (i >= tries || e.final) throw e
      await sleep(600 * i)
    }
  }
}

const rpc = (method, params) =>
  retry(async () => {
    const res = await fetch(RPC, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    })
    const text = await res.text()
    let json
    try {
      json = JSON.parse(text)
    } catch {
      throw new Error(`${method}: HTTP ${res.status}, not JSON`)
    }
    if (json.error) throw new Error(`${method}: ${JSON.stringify(json.error)}`)
    if (json.result === undefined || json.result === null) throw new Error(`${method}: empty answer`)
    return json.result
  })

const call = async (to, data, tag) => {
  const w = words(await rpc('eth_call', [{ to, data }, tag]))
  if (!w.length) throw new Error(`eth_call to ${to}: no answer`)
  return w
}

/** One explorer API answer: rows, or [] when there are none. */
const explorer = (params) =>
  retry(async () => {
    const q = new URLSearchParams({ chainid: String(config.chainId), ...params, apikey: KEY })
    const res = await fetch('https://api.etherscan.io/v2/api?' + q)
    const d = await res.json().catch(() => ({}))
    if (Array.isArray(d.result)) return d.result
    if (/^No .*found/i.test(d.message || '')) return []
    throw new Error(`explorer ${params.action}: ${d.message || res.status} ${typeof d.result === 'string' ? d.result : ''}`)
  })

/** Every row between two blocks. The explorer stops at 10,000 rows, so past that it starts again from the last block. */
async function allRows(params, keyOf, from, to) {
  const size = 1000
  const seen = new Map()
  for (let start = from; ; ) {
    let last = start
    let full = true
    for (let page = 1; page <= 10 && full; page += 1) {
      const range = params.module === 'logs' ? { fromBlock: start, toBlock: to } : { startblock: start, endblock: to, sort: 'asc' }
      const rows = await explorer({ ...params, ...range, page, offset: size })
      for (const r of rows) {
        seen.set(keyOf(r), r)
        last = Math.max(last, Number(BigInt(r.blockNumber)))
      }
      full = rows.length === size
      process.stdout.write('.')
      await sleep(PAUSE)
    }
    if (!full) return [...seen.values()]
    if (last === start) throw new Error('more than 10,000 rows in one block')
    start = last
  }
}

const logs = (topic0, wallet, from, to) =>
  allRows(
    { module: 'logs', action: 'getLogs', address: STAKING, topic0, topic0_2_opr: 'and', topic2: '0x' + pad(wallet) },
    (r) => r.transactionHash + r.logIndex, from, to,
  )

/**
 * The same rule as the May audit: a payment to the royalty wallet counts when an r3tard changed hands (not a mint)
 * in the same transaction. May read each payment's receipt from the RPC. Many RPCs drop old receipts, so this takes
 * the collection's transfers from the explorer instead and compares transaction hashes.
 */
async function royalties(dir, to) {
  fs.mkdirSync(dir, { recursive: true })
  const low = (x) => String(x || '').toLowerCase()
  const wallet = low(config.royaltyWallet)
  const from = config.startBlock
  const nfts = await allRows(
    { module: 'account', action: 'tokennfttx', contractaddress: config.nftContract },
    (r) => [r.hash, r.tokenID, r.from, r.to].join(), from, to,
  )
  const sales = new Map()
  for (const r of nfts)
    if (BigInt(r.from) !== 0n && BigInt(r.to) !== 0n) sales.set(low(r.hash), [...(sales.get(low(r.hash)) || []), r.tokenID])
  const key = (r) => [r.hash, r.traceId, r.from, r.to, r.value].join()
  const wmon = await allRows(
    { module: 'account', action: 'tokentx', address: wallet, contractaddress: config.wmonAddress }, key, from, to,
  )
  const internal = await allRows({ module: 'account', action: 'txlistinternal', address: wallet }, key, from, to)
  const direct = await allRows({ module: 'account', action: 'txlist', address: wallet }, key, from, to)
  const paid = [...wmon.map((r) => ['WMON', r]), ...internal.map((r) => ['MON_INTERNAL', r]), ...direct.map((r) => ['MON_DIRECT', r])]
    .filter(([, r]) => low(r.to) === wallet && String(r.isError || '0') !== '1' && BigInt(r.value || '0') > 0n)
    .map(([source, r]) => ({
      source, block: Number(r.blockNumber), time: new Date(Number(r.timeStamp) * 1000).toISOString(), hash: low(r.hash),
      wei: BigInt(r.value), tokens: sales.get(low(r.hash)) || [],
    }))
    .sort((x, y) => x.block - y.block)
  const csv = (name, rows) =>
    fs.writeFileSync(
      path.join(dir, name),
      'source,blockNumber,time,txHash,amountMON,tokenIds\n' +
        rows.map((r) => [r.source, r.block, r.time, r.hash, mon(r.wei), r.tokens.join(';')].join(',') + '\n').join(''),
    )
  const yes = paid.filter((r) => r.tokens.length)
  csv('royalties.csv', yes)
  csv('other_payments.csv', paid.filter((r) => !r.tokens.length))
  const total = (rows) => rows.reduce((x, r) => x + r.wei, 0n)
  const may = yes.filter((r) => r.block <= config.snapshotBlock)
  const months = {}
  for (const r of yes) months[r.time.slice(0, 7)] = (months[r.time.slice(0, 7)] || 0n) + r.wei
  return {
    transfersRead: nfts.length, payments: paid.length, txs: new Set(yes.map((r) => r.hash)).size, totalMON: total(yes),
    upToMaySnapshot: { txs: new Set(may.map((r) => r.hash)).size, totalMON: total(may) }, byMonth: months,
  }
}

async function delegations(wallet, tag) {
  const ids = []
  let start = 0n
  for (let page = 0; page < 20; page += 1) {
    const w = await call(STAKING, '0x4fd66050' + pad(wallet) + pad(start), tag)
    const at = Number(w[2] / 32n)
    ids.push(...w.slice(at + 1, at + 1 + Number(w[at])).map(Number))
    if (w[0] === 1n) break
    start = w[1]
  }
  const rows = []
  for (const id of [...new Set(ids)]) {
    const d = await call(STAKING, '0x573c1ce0' + pad(id) + pad(wallet), tag)
    rows.push({ validatorId: id, stake: d[0], unclaimed: d[2], pending: d[3] + d[4] })
  }
  return rows
}

async function main() {
  if (!KEY) throw new Error('ETHERSCAN_API_KEY is not set')
  const block = Number(BigInt(await rpc('eth_blockNumber', []))) - LAG
  const tag = '0x' + block.toString(16)
  const { timestamp } = await rpc('eth_getBlockByNumber', [tag, false])
  const time = new Date(Number(BigInt(timestamp)) * 1000).toISOString()
  const day = time.slice(0, 10)
  const out = path.join(ROOT, 'snapshots', day)
  fs.rmSync(out, { recursive: true, force: true })
  fs.mkdirSync(out, { recursive: true })
  const save = (name, d) =>
    fs.writeFileSync(path.join(out, name), JSON.stringify(d, (_k, v) => (typeof v === 'bigint' ? mon(v) : v), 2) + '\n')

  // State first, while the RPC still has this block.
  process.stdout.write('Reading supply and stake')
  const nft = config.nftContract
  const one = async (to, data) => (await call(to, data, tag))[0]
  const supply = {
    totalSupplyRead: Number(await one(nft, '0x18160ddd')),
    burned: Number(await one(nft, '0x70a08231' + pad(config.wallets.burnAddress))),
    locked: Number(await one(nft, '0x70a08231' + pad(config.wallets.lockedTeamSupplyContract))),
  }
  save('supply.json', { snapshotBlock: block, time, ...supply })
  const wallets = {}
  for (const name of ['teamDeployerRoyalty', 'activations', 'futureCollabsPartners', 'communityTreasury']) {
    const address = config.wallets[name]
    const shares = await one(SHMON, '0x70a08231' + pad(address))
    wallets[name] = {
      address,
      validators: await delegations(address, tag),
      shMON: shares,
      shMONinMON: shares ? await one(SHMON, '0x07a2d13a' + pad(shares)) : 0n,
    }
    process.stdout.write('.')
  }

  // shMON committed to FastLane sits in the shMON contract itself, so the wallet's balance doesn't show it.
  // What went in minus what came back, from the token's own transfers.
  process.stdout.write('\nReading shMON')
  const me = config.deployerWallet.toLowerCase()
  const moves = await allRows(
    { module: 'account', action: 'tokentx', address: me, contractaddress: SHMON },
    (r) => [r.hash, r.from, r.to, r.value].join(), config.startBlock, block,
  )
  const moved = (from, to) =>
    moves.filter((r) => r.from.toLowerCase() === from && r.to.toLowerCase() === to).reduce((a, r) => a + BigInt(r.value), 0n)
  const committed = moved(me, SHMON) - moved(SHMON, me)
  const fastlane = {
    note: 'shMON committed to FastLane by the deployer wallet: sent into the shMON contract minus sent back. It secures a private RPC. It is staked MON, not revenue.',
    committedShMON: committed,
    worthMON: committed > 0n ? await one(SHMON, '0x07a2d13a' + pad(committed)) : 0n,
    transfers: moves.map((r) => ({
      block: Number(r.blockNumber), time: new Date(Number(r.timeStamp) * 1000).toISOString(), tx: r.hash,
      from: r.from, to: r.to, shMON: BigInt(r.value),
    })),
  }

  process.stdout.write('\nReading stake history')
  const wallet = config.deployerWallet
  const events = []
  for (const [kind, topic0] of Object.entries(TOPIC)) {
    for (const l of await logs(topic0, wallet, config.startBlock, block)) {
      const d = words(l.data)
      const amount = kind === 'delegate' || kind === 'claim' ? d[0] : d[1]
      events.push({
        kind, block: Number(BigInt(l.blockNumber)), time: new Date(Number(BigInt(l.timeStamp)) * 1000).toISOString(),
        validatorId: Number(BigInt(l.topics[1])), amount, tx: l.transactionHash,
      })
    }
  }
  events.sort((a, b) => a.block - b.block)
  fs.writeFileSync(
    path.join(out, 'stake_events.csv'),
    'event,blockNumber,time,validatorId,amountMON,txHash\n' +
      events.map((e) => [e.kind, e.block, e.time, e.validatorId, mon(e.amount), e.tx].join(',') + '\n').join(''),
  )
  const sum = (kind, after = 0) =>
    events.filter((e) => e.kind === kind && e.block > after).reduce((a, e) => a + e.amount, 0n)
  const byEvents = sum('delegate') - sum('undelegate')
  const mine = wallets.teamDeployerRoyalty.validators
  const now = mine.reduce((a, v) => a + v.stake + v.pending, 0n)
  const since = config.snapshotBlock
  const stake = {
    snapshotBlock: block, time, wallets, fastlane,
    deployer: {
      stakedNow: now, stakedByEvents: byEvents, addsUp: now === byEvents,
      sinceMaySnapshot: {
        delegatedIncludingCompounded: sum('delegate', since), undelegated: sum('undelegate', since),
        withdrawn: sum('withdraw', since), rewardsClaimed: sum('claim', since),
      },
      rewardsClaimedEver: sum('claim'),
    },
  }
  save('stake.json', stake)

  process.stdout.write('\nReading royalties')
  const roy = await royalties(path.join(out, 'royalties'), block)
  save('summary.json', {
    snapshotBlock: block, time, canonicalSnapshotBlock: since,
    royalties: roy,
    stake: stake.deployer, fastlane: { committedShMON: fastlane.committedShMON, worthMON: fastlane.worthMON }, supply,
  })

  const s = stake.deployer.sinceMaySnapshot
  console.log(`

=== SNAPSHOT DONE ===
block ${block} (${time})
royalties: ${nice(roy.totalMON)} MON in ${roy.txs} sales
  by month: ${Object.entries(roy.byMonth).map(([m, w]) => `${m} ${nice(w)}`).join(', ')}
  up to the May snapshot: ${nice(roy.upToMaySnapshot.totalMON)} MON in ${roy.upToMaySnapshot.txs} sales (May audit: 78,483.61 in 241)
deployer stake: ${nice(now)} MON, matches its history: ${stake.deployer.addsUp ? 'yes' : `NO (history says ${nice(byEvents)})`}
${mine.map((v) => `  validator ${v.validatorId}: ${nice(v.stake)} MON`).join('\n') || '  none'}
fastlane: ${nice(fastlane.committedShMON)} shMON committed, worth ${nice(fastlane.worthMON)} MON
since May: +${nice(s.delegatedIncludingCompounded)} staked, -${nice(s.undelegated)} unstaked, ${nice(s.withdrawn)} withdrawn, ${nice(s.rewardsClaimed)} rewards claimed
${Object.entries(wallets).filter(([n, w]) => n !== 'teamDeployerRoyalty' && w.validators.length).map(([n, w]) => `${n}: ${w.validators.map((v) => `validator ${v.validatorId} ${nice(v.stake)} MON`).join(', ')}`).concat(Object.entries(wallets).filter(([, w]) => w.shMON).map(([n, w]) => `${n}: ${nice(w.shMON)} shMON, worth ${nice(w.shMONinMON)} MON`)).join('\n') || 'other project wallets: no stake'}
nfts: supply ${supply.totalSupplyRead}, burned ${supply.burned}, locked ${supply.locked}
saved in snapshots/${day}`)
}

main().catch((e) => {
  console.error('\nSTOPPED: ' + clean(e))
  process.exit(1)
})
