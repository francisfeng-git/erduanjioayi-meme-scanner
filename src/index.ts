import { runScan } from "./scanner.js";
import { DEFAULT_CONFIG } from "./types.js";
import type { ScanConfig, Chain } from "./types.js";
import { searchTokens, formatSearchResults } from "./search.js";
import type { SearchSource } from "./search.js";

interface ParsedArgs {
  mode: "scan" | "search";
  searchKeyword?: string;
  searchSource: SearchSource;
  config: ScanConfig;
}

function parseArgs(): ParsedArgs {
  const args = process.argv.slice(2);
  const config = { ...DEFAULT_CONFIG };
  let mode: "scan" | "search" = "scan";
  let searchKeyword: string | undefined;
  let searchSource: SearchSource = "auto";

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    const next = args[i + 1];
    switch (arg) {
      case "--search":
        mode = "search";
        searchKeyword = next;
        i++;
        break;
      case "--source":
        searchSource = next as SearchSource;
        i++;
        break;
      case "--chains":
        config.chains = next.split(",").map((c) => c.trim()) as Chain[];
        i++;
        break;
      case "--chain":
        config.chains = [next as Chain];
        i++;
        break;
      case "--narrative":
        config.narrative = next;
        i++;
        break;
      case "--mcap-min":
        config.mcapMin = Number(next);
        i++;
        break;
      case "--mcap-max":
        config.mcapMax = Number(next);
        i++;
        break;
      case "--holders-min":
        config.holdersMin = Number(next);
        i++;
        break;
      case "--age-min-days":
        config.ageMinDays = Number(next);
        i++;
        break;
      case "--top-n":
        config.topN = Number(next);
        i++;
        break;
    }
  }

  return { mode, searchKeyword, searchSource, config };
}

async function main() {
  const { mode, searchKeyword, searchSource, config } = parseArgs();

  if (mode === "search" && searchKeyword) {
    console.log(`🔍 Meme Coin Search: "${searchKeyword}"`);
    console.log(`   链: ${config.chains.map((c) => c.toUpperCase()).join(", ")}`);
    console.log(`   数据源: ${searchSource === "auto" ? "GMGN -> XXYY (限流回退)" : searchSource.toUpperCase()}`);
    console.log("");

    const results = await searchTokens(searchKeyword, config.chains, 200, searchSource);
    console.log(formatSearchResults(results, searchKeyword));
    return;
  }

  // Default: scan mode
  console.log("🔍 Meme Coin Scanner 启动");
  console.log(
    `   链: ${config.chains.map((c) => c.toUpperCase()).join(", ")} | 市值: ${(config.mcapMin / 1e6).toFixed(1)}M-${(config.mcapMax / 1e6).toFixed(0)}M | 持有人≥${config.holdersMin} | 存活≥${config.ageMinDays}天`
  );
  if (config.narrative) console.log(`   叙事: ${config.narrative}`);
  console.log("");

  const report = await runScan(config);
  console.log(report);
}

main().catch((err) => {
  console.error("Scanner error:", err);
  process.exit(1);
});
