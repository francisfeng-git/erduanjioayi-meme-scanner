import type {
  ScanConfig,
  TrendingToken,
  ScanResult,
  NewWalletAnalysis,
  Snapshot,
  Chain,
} from "./types.js";
import {
  fetchTrending,
  fetchTokenSecurity,
  fetchTokenInfo,
  fetchHolders,
  fetchKline,
  fetchKolTrades,
  fetchSmartMoneyTrades,
} from "./gmgn.js";
import {
  scoreSafety,
  scoreHealth,
  scoreSmartMoney,
  scoreNewWallets,
  analyzeAccumulation,
  scoreAccumulation,
  scoreCommunity,
  analyzeKolActivity,
  scoreKolHeat,
  computeScores,
} from "./scoring.js";
import type { KolAnalysis } from "./scoring.js";
import {
  loadSnapshots,
  getHolderCount7dAgo,
  getRenamed7dAgo,
  saveSnapshot,
} from "./history.js";
import { collectTriggers } from "./triggers.js";
import { formatReport } from "./report.js";

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

async function fetchCandidates(
  chain: Chain,
  config: ScanConfig
): Promise<TrendingToken[]> {
  const now = Math.floor(Date.now() / 1000);
  const minCreation = now - config.ageMinDays * 86400;

  console.log(`  [${chain.toUpperCase()}] Fetching trending...`);
  let trending: TrendingToken[];
  try {
    trending = await fetchTrending(chain);
  } catch (err) {
    console.log(`  [${chain.toUpperCase()}] Failed to fetch trending: ${err instanceof Error ? err.message : err}`);
    return [];
  }

  const candidates = trending.filter((t) => {
    if (t.creation_timestamp > minCreation) return false;
    if (t.market_cap < config.mcapMin || t.market_cap > config.mcapMax) return false;
    if (t.holder_count < config.holdersMin) return false;
    if (config.narrative) {
      const kw = config.narrative.toLowerCase();
      if (!t.name.toLowerCase().includes(kw) && !t.symbol.toLowerCase().includes(kw))
        return false;
    }
    return true;
  });

  console.log(
    `  [${chain.toUpperCase()}] ${candidates.length}/${trending.length} candidates`
  );
  return candidates;
}

async function deepScanCandidates(
  chain: Chain,
  topCandidates: TrendingToken[],
  globalKolTrades: Map<string, import("./types.js").KolTrade[]>,
  globalSmTrades: Map<string, import("./types.js").KolTrade[]>
): Promise<{
  results: ScanResult[];
  kolAnalyses: Map<string, KolAnalysis>;
}> {
  const now = Math.floor(Date.now() / 1000);
  const results: ScanResult[] = [];

  for (const token of topCandidates) {
    try {
      await sleep(2000);

      const oneHourAgo = now - 3600;
      const sevenDaysAgo = now - 7 * 86400;

      const [security, info, holders, kline7d, kline5m] = await Promise.all([
        fetchTokenSecurity(chain, token.address).catch(() => null),
        fetchTokenInfo(chain, token.address).catch(() => null),
        fetchHolders(chain, token.address, 20).catch(() => []),
        fetchKline(chain, token.address, "1d", sevenDaysAgo, now).catch(() => []),
        fetchKline(chain, token.address, "5m", oneHourAgo, now).catch(() => []),
      ]);

      // Safety hard filters
      if (security) {
        if (security.is_honeypot === true) continue;
        const burn = parseFloat(security.burn_ratio || "0");
        const lock = parseFloat(security.lock_percent || "0");
        if (chain === "sol" && burn === 0 && lock === 0) continue;
      }
      if (token.rug_ratio > 0.3) continue;

      // ATH drawdown
      const athMcap = token.history_highest_market_cap || token.market_cap;
      const athDrawdown = athMcap > 0 ? 1 - token.market_cap / athMcap : 0;

      // Alerts
      const alerts: string[] = [];
      if (token.bundler_rate > 0.15)
        alerts.push(`bundler=${(token.bundler_rate * 100).toFixed(1)}%`);
      if (token.twitter_rename_count > 0)
        alerts.push(`推特改名${token.twitter_rename_count}次`);
      if (token.twitter_del_post_token_count > 0)
        alerts.push(`推特删帖${token.twitter_del_post_token_count}条`);
      if (token.twitter_create_token_count > 10)
        alerts.push(`关联代币${token.twitter_create_token_count}个`);
      if (token.entrapment_ratio > 0.5)
        alerts.push(`entrapment=${(token.entrapment_ratio * 100).toFixed(0)}%`);
      if (token.top_10_holder_rate > 0.25)
        alerts.push(`Top10持仓=${(token.top_10_holder_rate * 100).toFixed(1)}%`);
      if (holders.length > 0 && holders[0].unrealized_pnl > 10)
        alerts.push(`巨鲸未实现${(holders[0].unrealized_pnl * 100).toFixed(0)}%盈利`);

      // New wallet analysis
      const prevHolder = getHolderCount7dAgo(chain, token.address);
      const holderGrowth7d =
        prevHolder !== null && prevHolder > 0
          ? (token.holder_count - prevHolder) / prevHolder
          : null;
      const freshWalletRate = info?.stat?.fresh_wallet_rate ?? 0;
      const newTop20Count = holders
        .slice(0, 20)
        .filter((h) => (h.start_holding_at ?? 0) > sevenDaysAgo).length;
      const newWalletAnalysis: NewWalletAnalysis = {
        holderGrowth7d,
        freshWalletRate,
        newTop20Count,
      };

      // Accumulation
      const accumulation = analyzeAccumulation(holders, kline7d, token, info);

      // Trigger alerts
      const snapshots = loadSnapshots(chain, token.address);
      const smTrades = globalSmTrades.get(chain) ?? [];
      const kolTrades = globalKolTrades.get(chain) ?? [];
      const triggers = collectTriggers(token, kline5m, smTrades, kolTrades, snapshots);

      // Scores (KOL score filled later)
      const safety = scoreSafety(token);
      const health = scoreHealth(token);
      const smartMoney = scoreSmartMoney(token, true);
      const newWallets = scoreNewWallets(newWalletAnalysis);
      const accum = scoreAccumulation(accumulation);
      const community = scoreCommunity(token);

      results.push({
        token,
        security,
        info,
        holders,
        kline: kline7d,
        scores: computeScores(safety, health, smartMoney, newWallets, accum, community, 0),
        alerts,
        triggers,
        accumulation,
        newWalletAnalysis,
        athDrawdown,
      });
    } catch (err) {
      console.error(
        `  Skip ${token.symbol}: ${err instanceof Error ? err.message : err}`
      );
    }
  }

  // ─── Phase 5: KOL + SM scoring ──────────────────────
  const kolTrades = globalKolTrades.get(chain) ?? [];
  const smTrades = globalSmTrades.get(chain) ?? [];
  const kolAnalyses = new Map<string, KolAnalysis>();

  for (const r of results) {
    const addr = r.token.address;
    const prevRenamed = getRenamed7dAgo(chain, addr);
    const ka = analyzeKolActivity(addr, kolTrades, prevRenamed, r.token.renowned_count);
    kolAnalyses.set(addr, ka);
    if (ka.simultaneousBuy) r.alerts.push("多KOL同时段买入⚠️");

    const kolScore = scoreKolHeat(ka);
    const smRelevant = smTrades.filter((t) => t.base_address === addr);
    const smBuyVol = smRelevant.filter((t) => t.side === "buy").reduce((s, t) => s + (t.amount_usd || 0), 0);
    const smSellVol = smRelevant.filter((t) => t.side === "sell").reduce((s, t) => s + (t.amount_usd || 0), 0);
    const smartMoney = scoreSmartMoney(r.token, smBuyVol > smSellVol);

    r.scores = computeScores(
      r.scores.safety, r.scores.health, smartMoney,
      r.scores.newWallets, r.scores.accumulation, r.scores.community, kolScore
    );
  }

  // ─── Phase 6: Save snapshots ────────────────────────
  for (const r of results) {
    const volMcap = r.token.market_cap > 0 ? r.token.volume / r.token.market_cap : 0;
    saveSnapshot(chain, r.token.address, r.token.symbol, {
      timestamp: now,
      market_cap: r.token.market_cap,
      holder_count: r.token.holder_count,
      smart_degen_count: r.token.smart_degen_count,
      renowned_count: r.token.renowned_count,
      bundler_rate: r.token.bundler_rate,
      vol_mcap_ratio: volMcap,
      score: r.scores.total,
    });
  }

  return { results, kolAnalyses };
}

export async function runScan(config: ScanConfig): Promise<string> {
  // ─── Phase 1: Fetch KOL + SM trades sequentially ───
  console.log("[1] Fetching KOL & Smart Money trades...");
  const globalKolTrades = new Map<string, import("./types.js").KolTrade[]>();
  const globalSmTrades = new Map<string, import("./types.js").KolTrade[]>();

  for (const chain of config.chains) {
    const [kol, sm] = await Promise.all([
      fetchKolTrades(chain).catch(() => []),
      fetchSmartMoneyTrades(chain).catch(() => []),
    ]);
    globalKolTrades.set(chain, kol);
    globalSmTrades.set(chain, sm);
    await sleep(1500);
  }

  // ─── Phase 2: Fetch trending for all chains ─────────
  console.log("\n[2] Fetching trending tokens...");
  const allCandidates: TrendingToken[] = [];

  for (let ci = 0; ci < config.chains.length; ci++) {
    if (ci > 0) await sleep(2000);
    const candidates = await fetchCandidates(config.chains[ci], config);
    allCandidates.push(...candidates);
  }

  if (allCandidates.length === 0) {
    return "未发现符合条件的代币。";
  }

  // Sort by smart_degen_count desc, take global top N for deep scan
  allCandidates.sort((a, b) => (b.smart_degen_count ?? 0) - (a.smart_degen_count ?? 0));
  const topCandidates = allCandidates.slice(0, config.topN);
  console.log(`\n[3] Deep scanning top ${topCandidates.length} from ${allCandidates.length} candidates...`);

  // ─── Phase 3: Deep scan top N (grouped by chain) ───
  // Group by chain to reuse KOL/SM data efficiently
  const byChain = new Map<Chain, TrendingToken[]>();
  for (const t of topCandidates) {
    const list = byChain.get(t.chain as Chain) ?? [];
    list.push(t);
    byChain.set(t.chain as Chain, list);
  }

  const allResults: ScanResult[] = [];
  const allKolAnalyses = new Map<string, KolAnalysis>();

  for (const [chain, tokens] of byChain) {
    console.log(`  [${chain.toUpperCase()}] Scanning ${tokens.length} tokens...`);
    const { results, kolAnalyses } = await deepScanCandidates(
      chain, tokens, globalKolTrades, globalSmTrades
    );
    allResults.push(...results);
    for (const [k, v] of kolAnalyses) allKolAnalyses.set(k, v);
  }

  if (allResults.length === 0) {
    return "未发现符合条件的代币。";
  }

  // Sort all results by score
  allResults.sort((a, b) => b.scores.total - a.scores.total);

  console.log(`\n[Report] ${allResults.length} tokens from ${config.chains.length} chains`);
  return formatReport(allResults, config.chains, config.narrative, allKolAnalyses);
}
