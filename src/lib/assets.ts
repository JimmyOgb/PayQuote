import type { CryptoAsset } from "@/types/payquote";

export const SUPPORTED_CRYPTOS: CryptoAsset[] = [
  { id: 1, symbol: "BTC", name: "Bitcoin", isStablecoin: false },
  { id: 1027, symbol: "ETH", name: "Ethereum", isStablecoin: false },
  { id: 5426, symbol: "SOL", name: "Solana", isStablecoin: false },
  { id: 1839, symbol: "BNB", name: "BNB", isStablecoin: false },
  { id: 825, symbol: "USDT", name: "Tether USDt", isStablecoin: true },
  { id: 3408, symbol: "USDC", name: "USD Coin", isStablecoin: true },
];

export function formatCryptoAmount(value: number, isStablecoin: boolean): string {
  if (!Number.isFinite(value)) return "0";
  if (isStablecoin) {
    return value.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 4,
    });
  }
  if (value >= 100) {
    return value.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 4,
    });
  }
  if (value >= 1) {
    return value.toLocaleString("en-US", {
      minimumFractionDigits: 4,
      maximumFractionDigits: 6,
    });
  }
  return value.toLocaleString("en-US", {
    minimumFractionDigits: 6,
    maximumFractionDigits: 8,
  });
}

export function formatFiatAmount(value: number, sign?: string): string {
  if (!Number.isFinite(value)) return "0.00";
  const formatted = value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return sign ? `${sign}${formatted}` : formatted;
}

export function formatUsdPrice(value: number): string {
  if (!Number.isFinite(value)) return "$0.00";
  const decimals = value >= 10 ? 2 : 4;
  return `$${value.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function formatCompactUsd(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "N/A";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: "compact",
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatPct(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "N/A";
  const prefix = value > 0 ? "+" : "";
  return `${prefix}${value.toFixed(2)}%`;
}
