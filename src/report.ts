import type {
  ScanResult,
  AccumulationAnalysis,
  Chain,
} from "./types.js";
import type { KolAnalysis } from "./scoring.js";

function pct(n: number): string {
  return (n * 100).toFixed(1) + "%";
}

function usd(n: number): string {
  if (n >= 1_000_000) return "$" + (n / 1_000_000).toFixed(2) + "M";
  if (n >= 1_000) return "$" + (n / 1_000).toFixed(1) + "K";
  return "$" + n.toFixed(2);
}

function ageDays(creationTs: number): number {
  return Math.floor((Date.now() / 1000 - creationTs) / 86400);
}

function volMcapBadge(ratio: number): string {
  if (ratio >= 1.0) return "🟢";
  if (ratio >= 0.5) return "🟡";
  if (ratio >= 0.1) return "🟠";
  return "🔴";
}

function accumRatingLabel(rating: AccumulationAnalysis["rating"]): string {
  switch (rating) {
    case "strong": return "🟢🟢 强吸筹";
    case "suspected": return "🟢 疑似吸筹";
    case "dumping": return "🔴 出货迹象";
    default: return "➡️ 无明显迹象";
  }
}

function chainTag(chain: string): string {
  return `[${chain.toUpperCase()}]`;
}

export function formatReport(
  results: ScanResult[],
  chains: Chain[],
  narrative: string | undefined,
  kolAnalyses: Map<string, KolAnalysis>
): string {
  const now = new Date().toLocaleString("zh-CN", {
    timeZone: "Asia/Singapore",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });

  const L: string[] = [];
  L.push("══════════════════════════════════════════════════════════");
  L.push(`🔍 Meme Coin 扫描报告`);
  L.push(`⏰ ${now} SGT | 链: ${chains.map((c) => c.toUpperCase()).join("/")} | 叙事: ${narrative || "全部"}`);
  L.push("══════════════════════════════════════════════════════════");
  L.push("");
  L.push(`发现 ${results.length} 个候选代币 (跨${chains.length}链):`);
  L.push("");

  for (let i = 0; i < results.length; i++) {
    const r = results[i];
    const t = r.token;
    const s = r.scores;
    const totalBadge = s.total >= 75 ? "🟢" : s.total >= 50 ? "🟡" : "🔴";

    L.push("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    L.push("");
    L.push(
      `${totalBadge} #${i + 1} ${chainTag(t.chain)} $${t.symbol.toUpperCase()} — ${t.name}          总分: ${s.total}/100`
    );
    L.push(
      `   合约: ${t.address.slice(0, 8)}...${t.address.slice(-4)} | 存活: ${ageDays(t.creation_timestamp)}天`
    );
    L.push(
      `   市值: ${usd(t.market_cap)} | ATH: ${usd(t.history_highest_market_cap)} | 回撤: ${pct(r.athDrawdown)} | 持有人: ${t.holder_count.toLocaleString()}`
    );
    L.push(
      `   流动性: ${usd(t.liquidity)} | 价格: $${t.price < 0.01 ? t.price.toExponential(2) : t.price.toFixed(4)}`
    );
    L.push("");

    // Score breakdown
    L.push(
      `   🔒 安全: ${s.safety}/20  📊 健康: ${s.health}/20  🧠 SM: ${s.smartMoney}/15`
    );
    L.push(
      `   🆕 新增: ${s.newWallets}/10  🏦 吸筹: ${s.accumulation}/15  🐦 社区: ${s.community}/10  📣 KOL: ${s.kolHeat}/10`
    );
    L.push("");

    // Volume/Mcap
    const volMcap = t.market_cap > 0 ? t.volume / t.market_cap : 0;
    L.push(
      `   💹 交易量/市值: ${pct(volMcap)} ${volMcapBadge(volMcap)} | 24h交易量: ${usd(t.volume)}`
    );

    // Top holder
    if (r.holders.length > 0) {
      const top = r.holders[0];
      L.push(
        `   🐋 巨鲸: Top1持仓 ${pct(top.amount_percentage)} (${usd(top.usd_value)}), 成本 ${usd(top.cost_cur)}`
      );
    }

    // SM / KOL
    L.push(`   📡 SM: ${t.smart_degen_count}个 | KOL: ${t.renowned_count}个`);

    // New wallets
    const nw = r.newWalletAnalysis;
    const growthStr =
      nw.holderGrowth7d !== null
        ? `holder 7日${nw.holderGrowth7d >= 0 ? "+" : ""}${pct(nw.holderGrowth7d)}`
        : "holder 7日: 首次扫描";
    L.push(
      `   🆕 ${growthStr} | 新钱包率 ${pct(nw.freshWalletRate)} | Top20中${nw.newTop20Count}个近7天入场`
    );

    // Accumulation
    const a = r.accumulation;
    L.push(`   🏦 吸筹分析: ${accumRatingLabel(a.rating)}`);
    L.push(
      `      只买不卖: ${a.buyOnlyCount}/20 | 场外转入: ${a.otcTransferCount}/20 | 钻石手: ${a.diamondHandsCount}/20`
    );
    L.push(
      `      7日波动率: ${pct(a.volatility7d)} | ATH位置: ${pct(a.priceToAthRatio)} | whale密度: ${pct(a.whaleDensity)}`
    );

    // Twitter takeover
    if (t.cto_flag === 1 || t.twitter_rename_count > 0) {
      const ttype =
        t.cto_flag === 1 && t.creator_close
          ? t.twitter_rename_count >= 2 || t.twitter_create_token_count > 5
            ? "⚠️可疑接管"
            : "✅正面CTO"
          : "🔄已改名";
      L.push(
        `   🔄 推特接管: ${ttype} | 改名${t.twitter_rename_count}次 | 关联代币${t.twitter_create_token_count}个`
      );
    }

    // KOL activity
    const ka = kolAnalyses.get(t.address);
    if (ka && ka.kolTradeCount > 0) {
      L.push(
        `   📣 KOL动向: 24h内 ${ka.kolTradeCount}个KOL交易, 买入比${pct(ka.kolBuyRatio)}`
      );
      if (ka.simultaneousBuy)
        L.push(`      ⚠️ 检测到多KOL同时段买入 — 可能协调喊单`);
    }

    // ─── Trigger Alerts (real-time) ─────────────────
    if (r.triggers.length > 0) {
      L.push(`   ⚡ 实时触发:`);
      for (const trig of r.triggers) {
        L.push(`      ${trig.label}: ${trig.value}`);
      }
    }

    // Risk alerts
    if (r.alerts.length > 0) {
      L.push(`   ⚠️ 风险: ${r.alerts.join(" | ")}`);
    }

    L.push("");
  }

  L.push("══════════════════════════════════════════════════════════");
  return L.join("\n");
}
