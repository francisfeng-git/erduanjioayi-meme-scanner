import { execFile } from "child_process";
import { promisify } from "util";
import type { TrendingToken, Chain } from "./types.js";

const execFileAsync = promisify(execFile);

const GMGN_CLI =
  process.env.GMGN_CLI_PATH || `${process.env.HOME}/.npm-global/bin/gmgn-cli`;

const XXYY_API_KEY = process.env.XXYY_API_KEY || "xxyy_ak_49f0a47eff3c4b008d45d8";
const XXYY_BASE_URL = process.env.XXYY_API_BASE_URL || "https://www.xxyy.io";

// ─── GMGN search via trending + keyword filter ────────

function filtersForChain(chain: string): string[] {
  if (chain === "sol") return ["renounced", "frozen", "has_social", "not_wash_trading"];
  return ["not_honeypot", "renounced", "has_social"];
}

async function gmgnSearch(
  keyword: string,
  chains: Chain[],
  limit: number
): Promise<{ tokens: TrendingToken[]; rateLimited: boolean }> {
  const tokens: TrendingToken[] = [];
  const kw = keyword.toLowerCase();

  for (const chain of chains) {
    try {
      const { stdout } = await execFileAsync(
        GMGN_CLI,
        [
          "market", "trending",
          "--chain", chain,
          "--interval", "24h",
          "--order-by", "smart_degen_count",
          "--direction", "desc",
          "--limit", String(limit),
          "--filter", ...filtersForChain(chain),
          "--raw",
        ],
        { timeout: 30_000 }
      );

      const data = JSON.parse(stdout);
      const rank: TrendingToken[] = data?.data?.rank ?? [];

      for (const t of rank) {
        t.chain = chain;
        if (
          t.name.toLowerCase().includes(kw) ||
          t.symbol.toLowerCase().includes(kw) ||
          t.address.toLowerCase().includes(kw)
        ) {
          tokens.push(t);
        }
      }
    } catch (err: any) {
      const msg = err.stderr || err.message || String(err);
      if (msg.includes("429") || msg.includes("RATE_LIMIT")) {
        console.log(`  [${chain.toUpperCase()}] GMGN rate limited, will fallback to xxyy`);
        return { tokens, rateLimited: true };
      }
      console.log(`  [${chain.toUpperCase()}] GMGN search error: ${msg.slice(0, 120)}`);
    }
    // Inter-chain delay
    await new Promise((r) => setTimeout(r, 1500));
  }

  return { tokens, rateLimited: false };
}

// ─── xxyy search via feed + trending ──────────────────

interface XxyyFeedItem {
  tokenAddress: string;
  symbol: string;
  name: string;
  createTime: number;
  holders: number;
  priceUSD: number;
  marketCapUSD: number;
  devHoldPercent?: number;
  volume?: number;
  buyCount?: number;
  sellCount?: number;
  topHolderPercent?: number;
  dexName?: string;
  launchFrom?: string;
  security?: {
    mintAuthority?: { value: boolean; passed: boolean };
    freezeAuthority?: { value: boolean; passed: boolean };
    topHolder?: { value: number; passed: boolean };
    lpBurned?: { value: number; passed: boolean };
  };
  smartWallets?: { total: number } | null;
  links?: { tg: string; x: string; web: string };
}

interface XxyyTrendingItem {
  tokenAddress: string;
  symbol: string;
  name: string;
  priceUSD: string;
  marketCapUSD: string;
  holders: number;
  volume: number;
  liquid: number;
  buyCount: number;
  sellCount: number;
  devHoldPercent: string;
  links?: { tg: string; x: string; web: string };
  security?: {
    mintAuthority?: { value: boolean; passed: boolean };
    freezeAuthority?: { value: boolean; passed: boolean };
    topHolder?: { value: number; passed: boolean };
    lpBurned?: { value: number; passed: boolean };
  };
  smartWallets?: { total: number } | null;
}

async function xxyyRequest<T>(
  method: "GET" | "POST",
  path: string,
  params?: Record<string, string>,
  body?: unknown
): Promise<T | null> {
  let url = `${XXYY_BASE_URL}${path}`;
  if (params) {
    const qs = new URLSearchParams(params).toString();
    if (qs) url += `?${qs}`;
  }

  const init: RequestInit = {
    method,
    headers: {
      Authorization: `Bearer ${XXYY_API_KEY}`,
      "Content-Type": "application/json",
    },
    signal: AbortSignal.timeout(30_000),
  };
  if (body !== undefined) init.body = JSON.stringify(body);

  const res = await fetch(url, init);
  if (!res.ok) return null;

  const json = (await res.json()) as { code: number; data: T; success: boolean };
  if (!json.success && json.code !== 200) return null;
  return json.data;
}

async function xxyyFeedSearch(
  keyword: string,
  chains: readonly string[]
): Promise<SearchResult[]> {
  const results: SearchResult[] = [];
  const feedChains = chains.filter((c) => c === "sol" || c === "bsc");

  for (const chain of feedChains) {
    for (const type of ["COMPLETED", "ALMOST"] as const) {
      try {
        const data = await xxyyRequest<{ items: XxyyFeedItem[] }>(
          "POST",
          `/api/trade/open/api/feed/${type}`,
          { chain },
          { keywords: [keyword] }
        );
        if (data?.items) {
          for (const item of data.items) {
            results.push(feedItemToResult(item, chain));
          }
        }
      } catch {
        // silently skip
      }
    }
    await new Promise((r) => setTimeout(r, 1000));
  }

  return results;
}

async function xxyyTrendingSearch(
  keyword: string,
  chains: readonly string[]
): Promise<SearchResult[]> {
  const results: SearchResult[] = [];
  const kw = keyword.toLowerCase();
  const trendChains = chains.filter((c) => c === "sol" || c === "bsc");

  for (const chain of trendChains) {
    try {
      const data = await xxyyRequest<XxyyTrendingItem[]>(
        "POST",
        "/api/trade/open/api/trending-list",
        { chain },
        { period: "24H" }
      );
      if (data) {
        for (const item of data) {
          if (
            item.symbol.toLowerCase().includes(kw) ||
            item.name.toLowerCase().includes(kw) ||
            item.tokenAddress.toLowerCase().includes(kw)
          ) {
            results.push(trendingItemToResult(item, chain));
          }
        }
      }
    } catch {
      // silently skip
    }
    await new Promise((r) => setTimeout(r, 1000));
  }

  return results;
}

// ─── Unified search result ───────────────────────────

export interface SearchResult {
  source: "gmgn" | "xxyy";
  chain: string;
  address: string;
  symbol: string;
  name: string;
  price: number;
  marketCap: number;
  holders: number;
  volume: number;
  liquidity: number;
  smartMoneyCount: number;
  hasSocial: boolean;
  securityPassed: boolean;
}

function trendingToResult(t: TrendingToken): SearchResult {
  return {
    source: "gmgn",
    chain: t.chain,
    address: t.address,
    symbol: t.symbol,
    name: t.name,
    price: t.price,
    marketCap: t.market_cap,
    holders: t.holder_count,
    volume: t.volume,
    liquidity: t.liquidity,
    smartMoneyCount: t.smart_degen_count ?? 0,
    hasSocial: !!(t.website || t.twitter_username),
    securityPassed: t.rug_ratio < 0.3,
  };
}

function feedItemToResult(item: XxyyFeedItem, chain: string): SearchResult {
  return {
    source: "xxyy",
    chain,
    address: item.tokenAddress,
    symbol: item.symbol,
    name: item.name,
    price: item.priceUSD,
    marketCap: item.marketCapUSD,
    holders: item.holders ?? 0,
    volume: item.volume ?? 0,
    liquidity: 0,
    smartMoneyCount: 0,
    hasSocial: !!(item.links?.x || item.links?.tg || item.links?.web),
    securityPassed: item.security?.mintAuthority?.passed !== false,
  };
}

function trendingItemToResult(item: XxyyTrendingItem, chain: string): SearchResult {
  return {
    source: "xxyy",
    chain,
    address: item.tokenAddress,
    symbol: item.symbol,
    name: item.name,
    price: parseFloat(item.priceUSD) || 0,
    marketCap: parseFloat(item.marketCapUSD) || 0,
    holders: item.holders ?? 0,
    volume: item.volume ?? 0,
    liquidity: item.liquid ?? 0,
    smartMoneyCount: item.smartWallets?.total ?? 0,
    hasSocial: !!(item.links?.x || item.links?.tg || item.links?.web),
    securityPassed: item.security?.mintAuthority?.passed !== false,
  };
}

// ─── Dedup by address ─────────────────────────────────

function dedup(results: SearchResult[]): SearchResult[] {
  const seen = new Map<string, SearchResult>();
  for (const r of results) {
    const key = r.address.toLowerCase();
    const existing = seen.get(key);
    // Prefer gmgn over xxyy
    if (!existing || (r.source === "gmgn" && existing.source === "xxyy")) {
      seen.set(key, r);
    }
  }
  return Array.from(seen.values());
}

// ─── Format search results ───────────────────────────

function usd(n: number): string {
  if (n >= 1_000_000) return "$" + (n / 1_000_000).toFixed(2) + "M";
  if (n >= 1_000) return "$" + (n / 1_000).toFixed(1) + "K";
  return "$" + n.toFixed(2);
}

export function formatSearchResults(results: SearchResult[], keyword: string): string {
  const L: string[] = [];
  L.push("==================================================");
  L.push(`Search: "${keyword}" | ${results.length} results`);
  L.push("==================================================");
  L.push("");

  if (results.length === 0) {
    L.push("No tokens found.");
    return L.join("\n");
  }

  for (let i = 0; i < results.length; i++) {
    const r = results[i];
    const tag = `[${r.chain.toUpperCase()}]`;
    const src = r.source === "gmgn" ? "GMGN" : "XXYY";

    L.push(`#${i + 1} ${tag} $${r.symbol.toUpperCase()} - ${r.name}  (${src})`);
    L.push(`   ${r.address}`);
    L.push(
      `   Price: $${r.price < 0.01 ? r.price.toExponential(2) : r.price.toFixed(4)} | MCap: ${usd(r.marketCap)} | Holders: ${r.holders.toLocaleString()}`
    );
    L.push(
      `   Vol: ${usd(r.volume)} | Liq: ${usd(r.liquidity)} | SM: ${r.smartMoneyCount} | Social: ${r.hasSocial ? "Y" : "N"} | Safe: ${r.securityPassed ? "Y" : "N"}`
    );
    L.push("");
  }

  L.push("==================================================");
  return L.join("\n");
}

// ─── Main search function ─────────────────────────────

export type SearchSource = "auto" | "gmgn" | "xxyy";

export async function searchTokens(
  keyword: string,
  chains: Chain[],
  limit: number = 200,
  source: SearchSource = "auto"
): Promise<SearchResult[]> {
  console.log(`\n[Search] Keyword: "${keyword}" | Chains: ${chains.map((c) => c.toUpperCase()).join(", ")} | Source: ${source}`);

  let results: SearchResult[] = [];

  if (source === "gmgn" || source === "auto") {
    console.log("[Search] Trying GMGN...");
    const { tokens: gmgnTokens, rateLimited } = await gmgnSearch(keyword, chains, limit);
    results = gmgnTokens.map(trendingToResult);
    console.log(`[Search] GMGN found ${results.length} results`);

    // Auto mode: fallback to xxyy on rate limit or empty
    if (source === "auto" && (rateLimited || results.length === 0)) {
      console.log("[Search] Trying XXYY fallback...");
      const [feedResults, trendResults] = await Promise.all([
        xxyyFeedSearch(keyword, chains).catch(() => []),
        xxyyTrendingSearch(keyword, chains).catch(() => []),
      ]);
      results = [...results, ...feedResults, ...trendResults];
      console.log(`[Search] XXYY found ${feedResults.length + trendResults.length} additional results`);
    }
  } else {
    // source === "xxyy"
    const xxyyChains = chains.filter((c) => c === "sol" || c === "bsc");
    const nonXxyyChains = chains.filter((c) => c !== "sol" && c !== "bsc");

    if (xxyyChains.length > 0) {
      console.log(`[Search] Using XXYY for ${xxyyChains.map((c) => c.toUpperCase()).join("/")}...`);
      const [feedResults, trendResults] = await Promise.all([
        xxyyFeedSearch(keyword, xxyyChains).catch(() => []),
        xxyyTrendingSearch(keyword, xxyyChains).catch(() => []),
      ]);
      results = [...feedResults, ...trendResults];
      console.log(`[Search] XXYY found ${results.length} results`);
    }

    if (nonXxyyChains.length > 0) {
      console.log(`[Search] XXYY does not support ${nonXxyyChains.map((c) => c.toUpperCase()).join("/")}. Falling back to GMGN...`);
      const { tokens } = await gmgnSearch(keyword, nonXxyyChains as Chain[], limit);
      const gmgnResults = tokens.map(trendingToResult);
      results = [...results, ...gmgnResults];
      console.log(`[Search] GMGN found ${gmgnResults.length} results for ${nonXxyyChains.map((c) => c.toUpperCase()).join("/")}`);
    }
  }

  // Dedup and sort by market cap
  results = dedup(results);
  results.sort((a, b) => b.marketCap - a.marketCap);

  return results;
}
