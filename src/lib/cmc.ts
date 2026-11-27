import type { CryptoAsset, QuoteStatusBadge } from "@/types/payquote";

export const CMC_API_BASE = "https://pro-api.coinmarketcap.com";

export const SUPPORTED_CRYPTOS: CryptoAsset[] = [
  { id: 1, symbol: "BTC", name: "Bitcoin", isStablecoin: false },
  { id: 1027, symbol: "ETH", name: "Ethereum", isStablecoin: false },
  { id: 5426, symbol: "SOL", name: "Solana", isStablecoin: false },
  { id: 1839, symbol: "BNB", name: "BNB", isStablecoin: false },
  { id: 825, symbol: "USDT", name: "Tether USDt", isStablecoin: true },
  { id: 3408, symbol: "USDC", name: "USD Coin", isStablecoin: true },
];

export const STABLECOIN_IDS = new Set<number>([825, 3408]);

export function getCmcApiKey(): string | null {
  const key = process.env.CMC_PRO_API_KEY?.trim();
  if (!key || key === "your_cmc_pro_api_key_here") {
    return null;
  }
  return key;
}

export interface CmcStatusBlock {
  timestamp?: string;
  error_code?: number;
  error_message?: string | null;
  elapsed?: number;
  credit_count?: number;
}

export async function fetchCmcJson<T>(
  pathWithQuery: string,
  apiKey: string,
  init?: RequestInit & { next?: { revalidate?: number } }
): Promise<{ ok: boolean; status: number; body: T & { status?: CmcStatusBlock } }> {
  const url = `${CMC_API_BASE}${pathWithQuery}`;
  const response = await fetch(url, {
    ...init,
    headers: {
      Accept: "application/json",
      "X-CMC_PRO_API_KEY": apiKey,
      ...(init?.headers ?? {}),
    },
  });

  let body: T & { status?: CmcStatusBlock };
  try {
    body = (await response.json()) as T & { status?: CmcStatusBlock };
  } catch {
    throw new Error(`CoinMarketCap returned non-JSON response (HTTP ${response.status}).`);
  }

  return {
    ok: response.ok && Number(body?.status?.error_code ?? 0) === 0,
    status: response.status,
    body,
  };
}

export function computeLiveStatus(
  cryptoId: number,
  usdPrice: number,
  percentChange24h: number | null
): QuoteStatusBadge {
  if (STABLECOIN_IDS.has(cryptoId)) {
    const deviationPct = Math.abs(usdPrice - 1) * 100;
    if (deviationPct <= 0.5) {
      return {
        label: "Peg Healthy",
        tone: "healthy",
        detail: `USD peg at $${usdPrice.toFixed(4)} (${deviationPct.toFixed(3)}% from $1.00)`,
      };
    }
    return {
      label: "Peg Drift Warning",
      tone: "warning",
      detail: `USD peg drifted to $${usdPrice.toFixed(4)} (${deviationPct.toFixed(3)}% from $1.00)`,
    };
  }

  const absChange = Math.abs(percentChange24h ?? 0);
  if (absChange < 2) {
    return {
      label: "Calm",
      tone: "healthy",
      detail: `24h move ${percentChange24h !== null ? `${percentChange24h >= 0 ? "+" : ""}${percentChange24h.toFixed(2)}%` : "0.00%"} (<2%)`,
    };
  }
  if (absChange <= 5) {
    return {
      label: "Moderate",
      tone: "moderate",
      detail: `24h move ${percentChange24h !== null ? `${percentChange24h >= 0 ? "+" : ""}${percentChange24h.toFixed(2)}%` : "N/A"} (2%–5%)`,
    };
  }
  return {
    label: "High Volatility",
    tone: "warning",
    detail: `24h move ${percentChange24h !== null ? `${percentChange24h >= 0 ? "+" : ""}${percentChange24h.toFixed(2)}%` : "N/A"} (>5%)`,
  };
}
