export const SUPPORTED_CHAINS = ["sol", "eth", "bsc", "base"] as const;
export type Chain = (typeof SUPPORTED_CHAINS)[number];

export interface ScanConfig {
  chains: Chain[];
  narrative?: string;
  mcapMin: number;
  mcapMax: number;
  holdersMin: number;
  ageMinDays: number;
  bundlerMax: number;
  smMin: number;
  kolMin: number;
  topN: number;
}

export const DEFAULT_CONFIG: ScanConfig = {
  chains: ["sol", "eth", "bsc", "base"],
  mcapMin: 500_000,
  mcapMax: 100_000_000,
  holdersMin: 1000,
  ageMinDays: 30,
  bundlerMax: 0.05,
  smMin: 10,
  kolMin: 5,
  topN: 10,
};

export interface TrendingToken {
  chain: string;
  address: string;
  name: string;
  symbol: string;
  price: number;
  market_cap: number;
  volume: number;
  liquidity: number;
  holder_count: number;
  total_supply: number;
  creation_timestamp: number;
  history_highest_market_cap: number;
  smart_degen_count: number;
  renowned_count: number;
  bundler_rate: number;
  rat_trader_amount_rate: number;
  entrapment_ratio: number;
  top_10_holder_rate: number;
  renounced_mint: number;
  renounced_freeze_account: number;
  burn_ratio: number;
  burn_status: string;
  rug_ratio: number;
  creator_token_status: string;
  creator_close: boolean;
  twitter_username: string;
  twitter_change_flag: number;
  twitter_rename_count: number;
  twitter_del_post_token_count: number;
  twitter_create_token_count: number;
  cto_flag: number;
  dexscr_update_link: number;
  dexscr_boost_fee: number;
  bluechip_owner_percentage: number;
  bot_degen_rate: number;
  is_wash_trading: boolean;
  dev_team_hold_rate: number;
  lock_percent: number;
  is_honeypot: number;
  hot_level: number;
  website: string;
  swaps: number;
  buys: number;
  sells: number;
}

export interface TokenSecurity {
  renounced_mint: boolean;
  renounced_freeze_account: boolean;
  is_honeypot: boolean | null;
  burn_ratio: string;
  lock_percent: string;
  top_10_holder_rate: string;
  rug_ratio?: number;
}

export interface TokenInfo {
  address: string;
  price: string;
  holder_count: number;
  stat: {
    fresh_wallet_rate: number;
    top_10_holder_rate: number;
    dev_team_hold_rate: number;
    creator_hold_rate: number;
    bot_degen_rate: number;
  };
  wallet_tags_stat: {
    smart_wallets: number;
    fresh_wallets: number;
    renowned_wallets: number;
    whale_wallets: number;
    bundler_wallets: number;
  };
  dev: {
    creator_token_status: string;
    twitter_name_change_history?: Array<{
      address: string;
      rename_timestamp: number;
      twitter_username: string;
    }>;
    twitter_create_token_count: number;
    twitter_del_post_token_count: number;
  };
}

export interface Holder {
  address: string;
  amount_percentage: number;
  buy_tx_count_cur: number;
  sell_tx_count_cur: number;
  buy_volume_cur: number;
  sell_volume_cur: number;
  current_transfer_in_amount: number;
  transfer_in: boolean;
  cost_cur: number;
  usd_value: number;
  start_holding_at: number | null;
  is_new: boolean;
  wallet_tag_v2: string;
  tags: string[];
  maker_token_tags: string[];
  unrealized_profit: number;
  unrealized_pnl: number;
}

export interface KlineCandle {
  time: number;
  open: string;
  close: string;
  high: string;
  low: string;
  volume: string;
}

export interface KolTrade {
  base_address: string;
  side: string;
  maker: string;
  timestamp: number;
  amount_usd: number;
  maker_info?: {
    twitter_username?: string;
    name?: string;
    tags?: string[];
  };
}

export interface Snapshot {
  timestamp: number;
  market_cap: number;
  holder_count: number;
  smart_degen_count: number;
  renowned_count: number;
  bundler_rate: number;
  vol_mcap_ratio: number;
  score: number;
}

export interface ScanResult {
  token: TrendingToken;
  security: TokenSecurity | null;
  info: TokenInfo | null;
  holders: Holder[];
  kline: KlineCandle[];
  scores: ScoreBreakdown;
  alerts: string[];
  triggers: TriggerAlert[];
  accumulation: AccumulationAnalysis;
  newWalletAnalysis: NewWalletAnalysis;
  athDrawdown: number;
}

export interface ScoreBreakdown {
  safety: number;
  health: number;
  smartMoney: number;
  newWallets: number;
  accumulation: number;
  community: number;
  kolHeat: number;
  total: number;
}

export interface AccumulationAnalysis {
  buyOnlyCount: number;
  otcTransferCount: number;
  diamondHandsCount: number;
  whaleDensity: number;
  volatility7d: number;
  priceToAthRatio: number;
  volumeTrend: "increasing" | "decreasing" | "stable";
  sellingCount: number;
  rating: "strong" | "suspected" | "neutral" | "dumping";
}

export interface NewWalletAnalysis {
  holderGrowth7d: number | null;
  freshWalletRate: number;
  newTop20Count: number;
}

// ─── Trigger Alerts ────────────────────────────────────

export type TriggerType =
  | "volume_surge"
  | "net_buy_sustained"
  | "holder_spike"
  | "smart_money_buy"
  | "x_mentions";

export interface TriggerAlert {
  type: TriggerType;
  label: string;
  value: string;
}
