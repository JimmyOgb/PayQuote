export interface FiatCurrency {
  id: number;
  name: string;
  sign: string;
  symbol: string;
}

export interface FiatApiResponse {
  data: FiatCurrency[];
  cached: boolean;
  fetchedAt: string;
  creditCount: number;
  debug: {
    endpoint: string;
    status: number;
    creditCount: number;
  };
}

export interface CryptoAsset {
  id: number;
  symbol: string;
  name: string;
  isStablecoin: boolean;
}

export type QuoteStatusTone = "healthy" | "moderate" | "warning";

export interface QuoteStatusBadge {
  label:
    | "Peg Healthy"
    | "Peg Drift Warning"
    | "Calm"
    | "Moderate"
    | "High Volatility";
  tone: QuoteStatusTone;
  detail: string;
}

export interface CmcEndpointProof {
  name: string;
  endpoint: string;
  queryParams: Record<string, string>;
  httpStatus: number;
  creditCount: number;
  rawSnippet: unknown;
}

export interface QuoteDebugInfo {
  timestamp: string;
  totalCreditCount: number;
  endpoints: CmcEndpointProof[];
}

export interface QuoteData {
  amountFiat: number;
  fiatSymbol: string;
  cryptoId: number;
  cryptoSymbol: string;
  cryptoName: string;
  isStablecoin: boolean;
  baseCryptoAmount: number;
  bufferPct: number;
  bufferedCryptoAmount: number;
  effectiveFiatPerCrypto: number;
  spotFiatPerCrypto: number;
  usdPrice: number;
  percentChange1h: number | null;
  percentChange24h: number | null;
  volume24hUsd: number | null;
  lastUpdated: string;
  status: QuoteStatusBadge;
}

export interface QuoteApiResponse {
  quote: QuoteData;
  debug: QuoteDebugInfo;
}

export interface ApiErrorResponse {
  error: string;
  code?: string;
  httpStatus?: number;
  cmcErrorCode?: number | null;
}
