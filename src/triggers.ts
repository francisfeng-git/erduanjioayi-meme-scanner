import type {
  TrendingToken,
  KlineCandle,
  KolTrade,
  Snapshot,
  TriggerAlert,
} from "./types.js";

// ─── 1. 5m Volume Surge ≥ 3x average ──────────────────

export function checkVolumeSurge(candles5m: KlineCandle[]): TriggerAlert | null {
  if (candles5m.length < 3) return null;

  const volumes = candles5m.map((c) => parseFloat(c.volume));
  const avg = volumes.reduce((a, b) => a + b, 0) / volumes.length;
  const latest = volumes[volumes.length - 1];

  if (avg > 0 && latest >= avg * 3) {
    return {
      type: "volume_surge",
      label: "🔥 5m交易量突增",
      value: `${(latest / avg).toFixed(1)}x 均值 (最新$${(latest / 1000).toFixed(1)}K vs 均$${(avg / 1000).toFixed(1)}K)`,
    };
  }
  return null;
}

// ─── 2. Net Buy (1h) sustained > $5K ──────────────────

export function checkNetBuy(
  token: TrendingToken,
  smTrades: KolTrade[]
): TriggerAlert | null {
  const oneHourAgo = Date.now() / 1000 - 3600;
  const recent = smTrades.filter(
    (t) => t.base_address === token.address && t.timestamp > oneHourAgo
  );

  const buyVol = recent
    .filter((t) => t.side === "buy")
    .reduce((s, t) => s + (t.amount_usd || 0), 0);
  const sellVol = recent
    .filter((t) => t.side === "sell")
    .reduce((s, t) => s + (t.amount_usd || 0), 0);

  const netBuy = buyVol - sellVol;

  if (netBuy > 5000) {
    return {
      type: "net_buy_sustained",
      label: "💰 1h净买入 > $5K",
      value: `净买入 $${(netBuy / 1000).toFixed(1)}K (买$${(buyVol / 1000).toFixed(1)}K / 卖$${(sellVol / 1000).toFixed(1)}K)`,
    };
  }
  return null;
}

// ─── 3. Holders 1h新增 > 50 ───────────────────────────

export function checkHolderSpike(
  currentHolders: number,
  snapshots: Snapshot[]
): TriggerAlert | null {
  if (snapshots.length === 0) return null;

  // Find snapshot closest to 1h ago
  const oneHourAgo = Date.now() / 1000 - 3600;
  let closest: Snapshot | null = null;
  let minDiff = Infinity;
  for (const s of snapshots) {
    const diff = Math.abs(s.timestamp - oneHourAgo);
    if (diff < minDiff) {
      minDiff = diff;
      closest = s;
    }
  }

  // Only use if within 20min of target (2 scan cycles)
  if (!closest || minDiff > 1200) return null;

  const delta = currentHolders - closest.holder_count;
  if (delta > 50) {
    return {
      type: "holder_spike",
      label: "👥 1h持有人激增",
      value: `+${delta} (${closest.holder_count.toLocaleString()} → ${currentHolders.toLocaleString()})`,
    };
  }
  return null;
}

// ─── 4. Smart Money 买入 ──────────────────────────────

export function checkSmartMoneyBuy(
  tokenAddress: string,
  smTrades: KolTrade[]
): TriggerAlert | null {
  const oneHourAgo = Date.now() / 1000 - 3600;
  const recentBuys = smTrades.filter(
    (t) =>
      t.base_address === tokenAddress &&
      t.side === "buy" &&
      t.timestamp > oneHourAgo
  );

  if (recentBuys.length === 0) return null;

  const totalUsd = recentBuys.reduce((s, t) => s + (t.amount_usd || 0), 0);
  const wallets = new Set(recentBuys.map((t) => t.maker));

  // Check for tagged wallets (smart_degen, kol, whale, etc.)
  const taggedNames = recentBuys
    .filter((t) => t.maker_info?.twitter_username)
    .map((t) => `@${t.maker_info!.twitter_username}`)
    .slice(0, 3);

  const nameStr = taggedNames.length > 0 ? ` (${taggedNames.join(", ")})` : "";

  return {
    type: "smart_money_buy",
    label: "🧠 Smart Money买入",
    value: `${wallets.size}个钱包 $${(totalUsd / 1000).toFixed(1)}K${nameStr}`,
  };
}

// ─── 5. X Mentions (placeholder — needs X API) ────────

export function checkXMentions(): TriggerAlert | null {
  // Requires X API integration — returns null in MVP
  return null;
}

// ─── Aggregate all triggers ───────────────────────────

export function collectTriggers(
  token: TrendingToken,
  candles5m: KlineCandle[],
  smTrades: KolTrade[],
  kolTrades: KolTrade[],
  snapshots: Snapshot[]
): TriggerAlert[] {
  const alerts: TriggerAlert[] = [];

  const allTrades = [...smTrades, ...kolTrades];

  const v = checkVolumeSurge(candles5m);
  if (v) alerts.push(v);

  const nb = checkNetBuy(token, allTrades);
  if (nb) alerts.push(nb);

  const hs = checkHolderSpike(token.holder_count, snapshots);
  if (hs) alerts.push(hs);

  const sm = checkSmartMoneyBuy(token.address, smTrades);
  if (sm) alerts.push(sm);

  const xm = checkXMentions();
  if (xm) alerts.push(xm);

  return alerts;
}
