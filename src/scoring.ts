import type {
  TrendingToken,
  TokenInfo,
  Holder,
  KlineCandle,
  KolTrade,
  ScoreBreakdown,
  AccumulationAnalysis,
  NewWalletAnalysis,
  Snapshot,
} from "./types.js";

// ─── Phase 1: Safety Score (20 pts) ────────────────────────────

export function scoreSafety(token: TrendingToken): number {
  let s = 0;
  if (token.renounced_mint === 1) s += 4;
  if (token.renounced_freeze_account === 1) s += 4;

  const burnRatio = token.burn_ratio ?? 0;
  if (burnRatio > 0.9) s += 4;
  else if (burnRatio > 0.5) s += 2;
  else if ((token.lock_percent ?? 0) > 0.8) s += 1;

  const rug = token.rug_ratio ?? 0;
  if (rug === 0) s += 4;
  else if (rug <= 0.1) s += 2;
  else if (rug <= 0.3) s += 1;

  if (token.creator_close) s += 4;
  else if (token.dev_team_hold_rate < 0.02) s += 2;

  return Math.min(s, 20);
}

// ─── Phase 2: Health Score (20 pts) ────────────────────────────

export function scoreHealth(token: TrendingToken): number {
  let s = 0;

  const br = token.bundler_rate ?? 0;
  if (br <= 0.05) s += 5;
  else if (br <= 0.1) s += 3;
  else if (br <= 0.15) s += 1;

  const top10 = token.top_10_holder_rate ?? 0;
  if (top10 <= 0.15) s += 4;
  else if (top10 <= 0.2) s += 3;
  else if (top10 <= 0.25) s += 1;

  const rat = token.rat_trader_amount_rate ?? 0;
  if (rat === 0) s += 3;
  else if (rat <= 0.05) s += 1;

  const volMcap =
    token.market_cap > 0 ? token.volume / token.market_cap : 0;
  if (volMcap >= 1.0) s += 5;
  else if (volMcap >= 0.5) s += 3;
  else if (volMcap >= 0.1) s += 1;

  const ageDays =
    (Date.now() / 1000 - token.creation_timestamp) / 86400;
  if (ageDays >= 90) s += 3;
  else if (ageDays >= 60) s += 2;
  else if (ageDays >= 30) s += 1;

  return Math.min(s, 20);
}

// ─── Phase 3: Smart Money Score (15 pts) ───────────────────────

export function scoreSmartMoney(
  token: TrendingToken,
  smNetBuy: boolean
): number {
  let s = 0;

  const sm = token.smart_degen_count ?? 0;
  if (sm >= 100) s += 5;
  else if (sm >= 50) s += 3;
  else if (sm >= 20) s += 2;

  const kol = token.renowned_count ?? 0;
  if (kol >= 50) s += 4;
  else if (kol >= 20) s += 2;
  else if (kol >= 10) s += 1;

  const bc = token.bluechip_owner_percentage ?? 0;
  if (bc >= 0.02) s += 3;
  else if (bc >= 0.01) s += 1;

  if (smNetBuy) s += 3;

  return Math.min(s, 15);
}

// ─── Phase 4: New Wallets Score (10 pts) ───────────────────────

export function scoreNewWallets(analysis: NewWalletAnalysis): number {
  let s = 0;

  const growth = analysis.holderGrowth7d;
  if (growth !== null) {
    if (growth > 0.3) s += 4;
    else if (growth > 0.1) s += 3;
    else if (growth > 0) s += 1;
    else s -= 1;
  }

  const fw = analysis.freshWalletRate;
  if (fw <= 0.02) s += 3;
  else if (fw <= 0.1) s += 2;

  const newTop = analysis.newTop20Count;
  if (newTop >= 5) s += 3;
  else if (newTop >= 2) s += 2;
  else if (newTop >= 1) s += 1;

  return Math.max(Math.min(s, 10), 0);
}

// ─── Phase 5: Accumulation Score (15 pts) ──────────────────────

export function analyzeAccumulation(
  holders: Holder[],
  kline: KlineCandle[],
  token: TrendingToken,
  info: TokenInfo | null
): AccumulationAnalysis {
  const top20 = holders.slice(0, 20);

  const buyOnlyCount = top20.filter(
    (h) => (h.buy_tx_count_cur ?? 0) > 0 && (h.sell_tx_count_cur ?? 0) === 0
  ).length;

  const otcTransferCount = top20.filter(
    (h) => h.transfer_in && (h.buy_tx_count_cur ?? 0) === 0
  ).length;

  const diamondHandsCount = top20.filter((h) =>
    (h.maker_token_tags ?? []).includes("diamond_hands")
  ).length;

  const holderCount = info?.stat?.top_10_holder_rate
    ? token.holder_count
    : token.holder_count;
  const whaleCount = info?.wallet_tags_stat?.whale_wallets ?? 0;
  const whaleDensity =
    holderCount > 0 ? whaleCount / holderCount : 0;

  const sellingCount = top20.filter(
    (h) =>
      (h.sell_tx_count_cur ?? 0) > (h.buy_tx_count_cur ?? 0) &&
      (h.sell_tx_count_cur ?? 0) > 0
  ).length;

  let volatility7d = 0;
  let volumeTrend: "increasing" | "decreasing" | "stable" = "stable";

  if (kline.length >= 2) {
    const highs = kline.map((c) => parseFloat(c.high));
    const lows = kline.map((c) => parseFloat(c.low));
    const closes = kline.map((c) => parseFloat(c.close));
    const maxH = Math.max(...highs);
    const minL = Math.min(...lows);
    const avgC = closes.reduce((a, b) => a + b, 0) / closes.length;
    volatility7d = avgC > 0 ? (maxH - minL) / avgC : 0;

    const volumes = kline.map((c) => parseFloat(c.volume));
    const half = Math.floor(volumes.length / 2);
    const firstHalf =
      volumes.slice(0, half).reduce((a, b) => a + b, 0) / half;
    const secondHalf =
      volumes.slice(half).reduce((a, b) => a + b, 0) /
      (volumes.length - half);
    if (secondHalf > firstHalf * 1.2) volumeTrend = "increasing";
    else if (secondHalf < firstHalf * 0.8) volumeTrend = "decreasing";
  }

  const athMcap = token.history_highest_market_cap || 1;
  const priceToAthRatio = token.market_cap / athMcap;

  let signals = 0;
  if (buyOnlyCount >= 3) signals++;
  if (otcTransferCount >= 2) signals++;
  if (volatility7d < 0.15 && volatility7d > 0) signals++;
  if (priceToAthRatio >= 0.2 && priceToAthRatio <= 0.4) signals++;

  let rating: AccumulationAnalysis["rating"] = "neutral";
  if (sellingCount >= 5) rating = "dumping";
  else if (signals >= 3) rating = "strong";
  else if (signals >= 2) rating = "suspected";

  return {
    buyOnlyCount,
    otcTransferCount,
    diamondHandsCount,
    whaleDensity,
    volatility7d,
    priceToAthRatio,
    volumeTrend,
    sellingCount,
    rating,
  };
}

export function scoreAccumulation(a: AccumulationAnalysis): number {
  let s = 0;

  if (a.buyOnlyCount >= 5) s += 4;
  else if (a.buyOnlyCount >= 3) s += 2;

  if (a.otcTransferCount >= 3) s += 3;
  else if (a.otcTransferCount >= 1) s += 1;

  if (a.diamondHandsCount >= 3) s += 2;
  else if (a.diamondHandsCount >= 1) s += 1;

  if (a.whaleDensity > 0.03) s += 2;
  else if (a.whaleDensity > 0.02) s += 1;

  if (a.volatility7d < 0.15 && a.volatility7d > 0) {
    if (a.volumeTrend === "increasing") s += 2;
    else s += 1;
  }

  if (a.priceToAthRatio >= 0.2 && a.priceToAthRatio <= 0.4) s += 2;
  else if (a.priceToAthRatio > 0.4 && a.priceToAthRatio <= 0.6) s += 1;

  if (a.sellingCount >= 5) s -= 3;

  return Math.max(Math.min(s, 15), 0);
}

// ─── Phase 6: Community Score (10 pts) ─────────────────────────

export function scoreCommunity(token: TrendingToken): number {
  let s = 0;

  if (token.twitter_username || token.website) s += 2;

  const rename = token.twitter_rename_count ?? 0;
  if (rename === 0) s += 2;
  else if (rename === 1) s += 1;

  const delPost = token.twitter_del_post_token_count ?? 0;
  if (delPost === 0) s += 2;
  else s -= 2;

  if (token.dexscr_update_link === 1) s += 1;
  if ((token.dexscr_boost_fee ?? 0) > 0) s += 1;

  // Twitter takeover quality
  const isCto = token.cto_flag === 1;
  const isClosed = token.creator_close;
  if (isCto && isClosed) {
    const tooManyTokens = (token.twitter_create_token_count ?? 0) > 5;
    const tooManyRenames = rename >= 2;
    if (tooManyRenames || tooManyTokens) s -= 1;
    else s += 2;
  }

  return Math.max(Math.min(s, 10), 0);
}

// ─── Phase 7: KOL Heat Score (10 pts) ──────────────────────────

export interface KolAnalysis {
  kolTradeCount: number;
  kolBuyRatio: number;
  simultaneousBuy: boolean;
  renownedGrowth: number | null;
}

export function analyzeKolActivity(
  tokenAddress: string,
  kolTrades: KolTrade[],
  prevRenamed: number | null,
  currentRenamed: number
): KolAnalysis {
  const relevant = kolTrades.filter(
    (t) => t.base_address === tokenAddress
  );

  const uniqueKols = new Set(relevant.map((t) => t.maker));
  const kolTradeCount = uniqueKols.size;

  const buys = relevant.filter((t) => t.side === "buy");
  const kolBuyRatio =
    relevant.length > 0 ? buys.length / relevant.length : 0;

  // Check for simultaneous buys within 1h windows
  const buyTimestamps = buys.map((t) => t.timestamp).sort();
  let simultaneousBuy = false;
  for (let i = 0; i < buyTimestamps.length - 2; i++) {
    if (buyTimestamps[i + 2] - buyTimestamps[i] <= 3600) {
      simultaneousBuy = true;
      break;
    }
  }

  const renownedGrowth =
    prevRenamed !== null && prevRenamed > 0
      ? (currentRenamed - prevRenamed) / prevRenamed
      : null;

  return { kolTradeCount, kolBuyRatio, simultaneousBuy, renownedGrowth };
}

export function scoreKolHeat(k: KolAnalysis): number {
  let s = 0;

  if (k.kolTradeCount >= 10) s += 3;
  else if (k.kolTradeCount >= 5) s += 2;
  else if (k.kolTradeCount >= 3) s += 1;

  if (k.kolBuyRatio >= 0.7) s += 3;
  else if (k.kolBuyRatio >= 0.5) s += 1;

  if (k.simultaneousBuy) s += 2; // but also flagged as alert

  if (k.renownedGrowth !== null) {
    if (k.renownedGrowth > 0.2) s += 2;
    else if (k.renownedGrowth > 0) s += 1;
  }

  return Math.min(s, 10);
}

// ─── Aggregate ─────────────────────────────────────────────────

export function computeScores(
  safety: number,
  health: number,
  smartMoney: number,
  newWallets: number,
  accumulation: number,
  community: number,
  kolHeat: number
): ScoreBreakdown {
  return {
    safety,
    health,
    smartMoney,
    newWallets,
    accumulation,
    community,
    kolHeat,
    total:
      safety +
      health +
      smartMoney +
      newWallets +
      accumulation +
      community +
      kolHeat,
  };
}
