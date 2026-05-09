import { execFile } from "child_process";
import { promisify } from "util";
import type {
  TrendingToken,
  TokenSecurity,
  TokenInfo,
  Holder,
  KlineCandle,
  KolTrade,
} from "./types.js";

const execFileAsync = promisify(execFile);

const GMGN_CLI =
  process.env.GMGN_CLI_PATH || `${process.env.HOME}/.npm-global/bin/gmgn-cli`;

async function runCli(args: string[]): Promise<string> {
  try {
    const { stdout } = await execFileAsync(GMGN_CLI, [...args, "--raw"], {
      timeout: 30_000,
    });
    return stdout;
  } catch (err: any) {
    const msg = err.stderr || err.message || String(err);
    throw new Error(`gmgn-cli ${args.slice(0, 2).join(" ")} failed: ${msg}`);
  }
}

// SOL uses renounced/frozen; EVM uses not_honeypot/verified/renounced
function filtersForChain(chain: string): string[] {
  if (chain === "sol") return ["renounced", "frozen", "has_social", "not_wash_trading"];
  return ["not_honeypot", "renounced", "has_social"];
}

export async function fetchTrending(
  chain: string,
  limit: number = 100
): Promise<TrendingToken[]> {
  const raw = await runCli([
    "market", "trending",
    "--chain", chain,
    "--interval", "24h",
    "--order-by", "smart_degen_count",
    "--direction", "desc",
    "--limit", String(limit),
    "--filter", ...filtersForChain(chain),
  ]);
  const data = JSON.parse(raw);
  const tokens: TrendingToken[] = data?.data?.rank ?? [];
  // Tag each token with its chain
  for (const t of tokens) t.chain = chain;
  return tokens;
}

export async function fetchTokenSecurity(
  chain: string,
  address: string
): Promise<TokenSecurity> {
  const raw = await runCli([
    "token", "security", "--chain", chain, "--address", address,
  ]);
  return JSON.parse(raw);
}

export async function fetchTokenInfo(
  chain: string,
  address: string
): Promise<TokenInfo> {
  const raw = await runCli([
    "token", "info", "--chain", chain, "--address", address,
  ]);
  return JSON.parse(raw);
}

export async function fetchHolders(
  chain: string,
  address: string,
  limit: number = 20
): Promise<Holder[]> {
  const raw = await runCli([
    "token", "holders", "--chain", chain, "--address", address,
    "--limit", String(limit),
  ]);
  const data = JSON.parse(raw);
  return data?.list ?? [];
}

export async function fetchKline(
  chain: string,
  address: string,
  resolution: string,
  fromTs: number,
  toTs: number
): Promise<KlineCandle[]> {
  const raw = await runCli([
    "market", "kline",
    "--chain", chain,
    "--address", address,
    "--resolution", resolution,
    "--from", String(fromTs),
    "--to", String(toTs),
  ]);
  const data = JSON.parse(raw);
  return data?.list ?? (Array.isArray(data) ? data : []);
}

export async function fetchKolTrades(
  chain: string,
  limit: number = 200
): Promise<KolTrade[]> {
  const raw = await runCli([
    "track", "kol", "--chain", chain, "--limit", String(limit),
  ]);
  const data = JSON.parse(raw);
  return data?.list ?? [];
}

export async function fetchSmartMoneyTrades(
  chain: string,
  limit: number = 200
): Promise<KolTrade[]> {
  const raw = await runCli([
    "track", "smartmoney", "--chain", chain, "--limit", String(limit),
  ]);
  const data = JSON.parse(raw);
  return data?.list ?? [];
}
