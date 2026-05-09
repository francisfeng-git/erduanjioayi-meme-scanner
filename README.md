# 二段交易 Meme Scanner

Multi-chain meme coin intelligent scanner — 7-dimension scoring, real-time trigger alerts, accumulation detection, and dual-source search (GMGN + XXYY fallback).

## Features

- **4-chain support**: SOL / ETH / BSC / BASE
- **7-dimension scoring** (100 points total):
  - Safety (20) — renounced, frozen, LP burn, rug ratio
  - Health (20) — bundler rate, top10 concentration, vol/mcap ratio
  - Smart Money (15) — SM count, KOL count, bluechip%, net buy
  - New Wallets (10) — 7d holder growth, fresh wallet rate
  - Accumulation (15) — buy-only wallets, OTC transfers, diamond hands
  - Community (10) — social links, twitter CTO, dexscreener
  - KOL Heat (10) — KOL trade count, buy ratio, simultaneous buys
- **Real-time trigger alerts**: 5m volume surge, net buy >$5K/1h, holder spike, smart money buys
- **Twitter takeover detection**: CTO flags, rename tracking
- **Accumulation analysis**: buy-only pattern, OTC transfers, whale density, volatility
- **ATH tracking**: historical high market cap + drawdown percentage
- **Dual-source search**: GMGN (primary) with XXYY fallback on rate limit
- **Snapshot history**: cross-scan comparison stored locally

## Prerequisites

- Node.js >= 18
- [GMGN CLI](https://github.com/GMGNAI/gmgn-skills) installed and configured
- (Optional) XXYY API key for fallback search

### Install GMGN CLI

```bash
npm install -g gmgn-cli
gmgn-cli config set --api-key YOUR_GMGN_API_KEY
```

## Installation

```bash
git clone https://github.com/francisfeng/erduanjioayi-meme-scanner.git
cd erduanjioayi-meme-scanner
npm install
npm run build
```

## Usage

### Scan Mode (default)

Scan trending tokens across chains, filter by criteria, deep analyze top candidates:

```bash
# Scan all 4 chains (default)
npm run scan

# Scan specific chain
node dist/index.js --chain sol

# Scan multiple chains
node dist/index.js --chains sol,eth,bsc,base

# Custom filters
node dist/index.js --chains sol,eth \
  --mcap-min 500000 \
  --mcap-max 100000000 \
  --holders-min 1000 \
  --age-min-days 30 \
  --top-n 10

# Filter by narrative keyword
node dist/index.js --chain sol --narrative ai
```

### Search Mode

Search for specific tokens by name/symbol/address:

```bash
# Auto mode: GMGN first, XXYY fallback on rate limit
node dist/index.js --search pepe --chains sol,eth,bsc,base

# Force GMGN only
node dist/index.js --search pepe --source gmgn

# Force XXYY only (sol/bsc, auto-fallback GMGN for eth/base)
node dist/index.js --search pepe --source xxyy

# Search on specific chain
node dist/index.js --search penguin --chain sol
```

## CLI Options

| Option | Description | Default |
|--------|-------------|---------|
| `--search <keyword>` | Search mode: find tokens by keyword | — |
| `--source <auto\|gmgn\|xxyy>` | Search data source | `auto` |
| `--chain <chain>` | Single chain: sol, eth, bsc, base | — |
| `--chains <list>` | Comma-separated chains | `sol,eth,bsc,base` |
| `--narrative <keyword>` | Filter by narrative keyword | — |
| `--mcap-min <usd>` | Minimum market cap | `500000` |
| `--mcap-max <usd>` | Maximum market cap | `100000000` |
| `--holders-min <n>` | Minimum holder count | `1000` |
| `--age-min-days <n>` | Minimum token age in days | `30` |
| `--top-n <n>` | Top N results to deep scan | `10` |

## Output Example

```
══════════════════════════════════════════════════════════
🔍 Meme Coin Scan Report
⏰ 2026/05/09 18:01 SGT | Chains: SOL/ETH/BSC/BASE
══════════════════════════════════════════════════════════

🟡 #1 [SOL] $PENGUIN — Nietzschean Penguin       Score: 53/100
   Contract: 8Jx8AAHj...pump | Age: 112d
   MCap: $3.98M | ATH: $173.49M | Drawdown: 97.7% | Holders: 39,485

   🔒 Safety: 16/20  📊 Health: 10/20  🧠 SM: 10/15
   🆕 New: 3/10  🏦 Accum: 0/15  🐦 Community: 9/10  📣 KOL: 0/10

   💹 Vol/MCap: 12.4% 🟠 | 24h Vol: $493.8K
   📡 SM: 252 | KOL: 71
   🏦 Accumulation: ➡️ No signal
   ⚠️ Risks: bundler=15.8% | Twitter renamed 1x
```

## Data Sources

| Source | Chains | Search Type | Token Stage |
|--------|--------|-------------|-------------|
| GMGN | sol/eth/bsc/base | Trending keyword filter | Listed, with volume |
| XXYY feed | sol/bsc | Keyword search | New (pump.fun etc.) |
| XXYY trending | sol/bsc | Keyword filter | 24h hot |

## Configuration

### Environment Variables

```bash
# GMGN CLI path (optional, auto-detected)
export GMGN_CLI_PATH=~/.npm-global/bin/gmgn-cli

# XXYY API key (optional, for fallback search)
export XXYY_API_KEY=xxyy_ak_your_key_here
```

### Scan History

Snapshots are stored in `~/.config/gmgn/scan-history/{chain}/{address}.json` for cross-scan comparison (holder growth, score trends, trigger detection).

## Architecture

```
src/
├── index.ts       # CLI entry point (scan/search modes)
├── scanner.ts     # Main scan orchestration
├── search.ts      # Dual-source search (GMGN + XXYY)
├── gmgn.ts        # GMGN CLI wrapper
├── scoring.ts     # 7-dimension scoring engine
├── triggers.ts    # Real-time trigger detection
├── report.ts      # Chinese-language report formatter
├── history.ts     # Snapshot persistence
└── types.ts       # Type definitions
```

## License

MIT
