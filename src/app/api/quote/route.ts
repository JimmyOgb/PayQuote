import { NextRequest, NextResponse } from "next/server";
import {
  CMC_API_BASE,
  SUPPORTED_CRYPTOS,
  computeLiveStatus,
  fetchCmcJson,
  getCmcApiKey,
} from "@/lib/cmc";
import type { ApiErrorResponse, QuoteApiResponse } from "@/types/payquote";

interface CmcConversionQuoteEntry {
  id?: number;
  convert_id?: number;
  symbol?: string;
  price: number;
  last_updated: string;
}

interface CmcConversionItem {
  id: number;
  symbol: string;
  name: string;
  amount: number;
  last_updated: string;
  quote: Record<string, CmcConversionQuoteEntry> | CmcConversionQuoteEntry[];
}

interface CmcConversionResponse {
  data?: CmcConversionItem | CmcConversionItem[];
}

interface CmcQuoteUsd {
  symbol?: string;
  price: number;
  volume_24h?: number | null;
  percent_change_1h?: number | null;
  percent_change_24h?: number | null;
  last_updated: string;
}

interface CmcCryptoQuoteItem {
  id: number;
  name: string;
  symbol: string;
  last_updated?: string;
  quote: Record<string, CmcQuoteUsd | undefined> | CmcQuoteUsd[];
}

interface CmcQuotesLatestResponse {
  data?: Record<string, CmcCryptoQuoteItem> | CmcCryptoQuoteItem[];
}

function extractConvertedQuote(
  data: CmcConversionResponse["data"],
  cryptoId: number,
  fiatSymbol: string
): CmcConversionQuoteEntry | null {
  if (!data) return null;
  const items = Array.isArray(data) ? data : [data];
  const item =
    items.find(
      (entry) =>
        entry.symbol?.toUpperCase() === fiatSymbol &&
        (Array.isArray(entry.quote)
          ? entry.quote.some((q) => Number(q.convert_id ?? q.id) === cryptoId)
          : Boolean(entry.quote?.[String(cryptoId)]))
    ) ?? items[0];

  if (!item?.quote) return null;
  if (Array.isArray(item.quote)) {
    return (
      item.quote.find((q) => Number(q.convert_id ?? q.id) === cryptoId) ??
      item.quote[0] ??
      null
    );
  }
  return item.quote[String(cryptoId)] ?? null;
}

function extractCryptoQuoteItem(
  data: CmcQuotesLatestResponse["data"],
  cryptoId: number
): CmcCryptoQuoteItem | null {
  if (!data) return null;
  if (Array.isArray(data)) {
    return data.find((item) => Number(item.id) === Number(cryptoId)) ?? data[0] ?? null;
  }
  return data[String(cryptoId)] ?? Object.values(data)[0] ?? null;
}

function extractUsdQuote(asset: CmcCryptoQuoteItem | null): CmcQuoteUsd | null {
  if (!asset?.quote) return null;
  if (Array.isArray(asset.quote)) {
    return (
      asset.quote.find((q) => q.symbol?.toUpperCase() === "USD") ??
      asset.quote[0] ??
      null
    );
  }
  return asset.quote.USD ?? null;
}

function badRequest(message: string) {
  const err: ApiErrorResponse = {
    error: message,
    code: "INVALID_PARAMETERS",
    httpStatus: 400,
  };
  return NextResponse.json(err, { status: 400 });
}

export async function GET(request: NextRequest) {
  const apiKey = getCmcApiKey();
  if (!apiKey) {
    const err: ApiErrorResponse = {
      error:
        "CMC_PRO_API_KEY is missing. Add your CoinMarketCap Pro API key to .env.local and restart the server.",
      code: "MISSING_API_KEY",
      httpStatus: 500,
    };
    return NextResponse.json(err, { status: 500 });
  }

  const { searchParams } = request.nextUrl;
  const amountRaw = searchParams.get("amount");
  const fiatSymbolRaw = searchParams.get("fiatSymbol");
  const cryptoIdRaw = searchParams.get("cryptoId");
  const bufferPctRaw = searchParams.get("bufferPct") ?? "0";

  const amount = Number(amountRaw);
  if (!amountRaw || !Number.isFinite(amount) || amount <= 0) {
    return badRequest("Parameter 'amount' must be a positive number.");
  }

  const fiatSymbol = fiatSymbolRaw?.trim().toUpperCase() ?? "";
  if (!/^[A-Z]{2,10}$/.test(fiatSymbol)) {
    return badRequest("Parameter 'fiatSymbol' must be a valid currency symbol (e.g., USD, EUR).");
  }

  const cryptoId = Number(cryptoIdRaw);
  if (!cryptoIdRaw || !Number.isInteger(cryptoId) || cryptoId <= 0) {
    return badRequest("Parameter 'cryptoId' must be a positive integer CoinMarketCap ID.");
  }

  const bufferPct = Number(bufferPctRaw);
  if (!Number.isFinite(bufferPct) || bufferPct < 0 || bufferPct > 5) {
    return badRequest("Parameter 'bufferPct' must be between 0 and 5.");
  }

  const conversionParams = new URLSearchParams({
    amount: String(amount),
    symbol: fiatSymbol,
    convert_id: String(cryptoId),
  });
  const conversionPath = `/v2/tools/price-conversion?${conversionParams.toString()}`;

  const quotesParams = new URLSearchParams({
    id: String(cryptoId),
    convert: "USD",
  });
  const quotesPath = `/v3/cryptocurrency/quotes/latest?${quotesParams.toString()}`;

  try {
    const [conversionRes, quotesRes] = await Promise.all([
      fetchCmcJson<CmcConversionResponse>(conversionPath, apiKey, { cache: "no-store" }),
      fetchCmcJson<CmcQuotesLatestResponse>(quotesPath, apiKey, { cache: "no-store" }),
    ]);

    if (!conversionRes.ok) {
      const msg =
        conversionRes.body?.status?.error_message ||
        `CoinMarketCap /v2/tools/price-conversion failed with HTTP ${conversionRes.status}.`;
      const status = conversionRes.status >= 400 ? conversionRes.status : 502;
      return NextResponse.json(
        {
          error: msg,
          code: "CMC_CONVERSION_ERROR",
          httpStatus: status,
          cmcErrorCode: conversionRes.body?.status?.error_code ?? null,
        } satisfies ApiErrorResponse,
        { status }
      );
    }

    if (!quotesRes.ok) {
      const msg =
        quotesRes.body?.status?.error_message ||
        `CoinMarketCap /v3/cryptocurrency/quotes/latest failed with HTTP ${quotesRes.status}.`;
      const status = quotesRes.status >= 400 ? quotesRes.status : 502;
      return NextResponse.json(
        {
          error: msg,
          code: "CMC_QUOTES_ERROR",
          httpStatus: status,
          cmcErrorCode: quotesRes.body?.status?.error_code ?? null,
        } satisfies ApiErrorResponse,
        { status }
      );
    }

    const convertedQuote = extractConvertedQuote(
      conversionRes.body.data,
      cryptoId,
      fiatSymbol
    );
    if (!convertedQuote || typeof convertedQuote.price !== "number") {
      return NextResponse.json(
        {
          error: `Unexpected CoinMarketCap price-conversion payload for ${fiatSymbol} -> ID ${cryptoId}.`,
          code: "CMC_PARSE_ERROR",
          httpStatus: 502,
        } satisfies ApiErrorResponse,
        { status: 502 }
      );
    }

    const cryptoItem = extractCryptoQuoteItem(quotesRes.body.data, cryptoId);
    const usdQuote = extractUsdQuote(cryptoItem);
    if (!cryptoItem || !usdQuote || typeof usdQuote.price !== "number") {
      return NextResponse.json(
        {
          error: `Unexpected CoinMarketCap quotes/latest payload for crypto ID ${cryptoId}.`,
          code: "CMC_PARSE_ERROR",
          httpStatus: 502,
        } satisfies ApiErrorResponse,
        { status: 502 }
      );
    }

    const baseCryptoAmount = convertedQuote.price;
    const bufferedCryptoAmount = baseCryptoAmount * (1 + bufferPct / 100);
    const spotFiatPerCrypto = baseCryptoAmount > 0 ? amount / baseCryptoAmount : 0;
    const effectiveFiatPerCrypto = bufferedCryptoAmount > 0 ? amount / bufferedCryptoAmount : 0;

    const catalogMatch = SUPPORTED_CRYPTOS.find((c) => c.id === cryptoId);
    const cryptoSymbol = cryptoItem.symbol || catalogMatch?.symbol || String(cryptoId);
    const cryptoName = cryptoItem.name || catalogMatch?.name || cryptoSymbol;
    const isStablecoin = catalogMatch?.isStablecoin ?? (cryptoId === 825 || cryptoId === 3408);

    const percentChange1h =
      typeof usdQuote.percent_change_1h === "number" ? usdQuote.percent_change_1h : null;
    const percentChange24h =
      typeof usdQuote.percent_change_24h === "number" ? usdQuote.percent_change_24h : null;
    const volume24hUsd = typeof usdQuote.volume_24h === "number" ? usdQuote.volume_24h : null;
    const lastUpdated =
      usdQuote.last_updated ||
      convertedQuote.last_updated ||
      quotesRes.body.status?.timestamp ||
      new Date().toISOString();

    const statusBadge = computeLiveStatus(cryptoId, usdQuote.price, percentChange24h);

    const conversionCredits = Number(conversionRes.body.status?.credit_count ?? 1);
    const quotesCredits = Number(quotesRes.body.status?.credit_count ?? 1);

    const payload: QuoteApiResponse = {
      quote: {
        amountFiat: amount,
        fiatSymbol,
        cryptoId,
        cryptoSymbol,
        cryptoName,
        isStablecoin,
        baseCryptoAmount,
        bufferPct,
        bufferedCryptoAmount,
        effectiveFiatPerCrypto,
        spotFiatPerCrypto,
        usdPrice: usdQuote.price,
        percentChange1h,
        percentChange24h,
        volume24hUsd,
        lastUpdated,
        status: statusBadge,
      },
      debug: {
        timestamp: new Date().toISOString(),
        totalCreditCount: conversionCredits + quotesCredits,
        endpoints: [
          {
            name: "Price Conversion",
            endpoint: `${CMC_API_BASE}/v2/tools/price-conversion`,
            queryParams: {
              amount: String(amount),
              symbol: fiatSymbol,
              convert_id: String(cryptoId),
            },
            httpStatus: conversionRes.status,
            creditCount: conversionCredits,
            rawSnippet: {
              status: conversionRes.body.status,
              data: conversionRes.body.data,
            },
          },
          {
            name: "Latest Cryptocurrency Quotes",
            endpoint: `${CMC_API_BASE}/v3/cryptocurrency/quotes/latest`,
            queryParams: {
              id: String(cryptoId),
              convert: "USD",
            },
            httpStatus: quotesRes.status,
            creditCount: quotesCredits,
            rawSnippet: {
              status: quotesRes.body.status,
              data: quotesRes.body.data,
            },
          },
        ],
      },
    };

    return NextResponse.json(payload);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to reach CoinMarketCap API.";
    return NextResponse.json(
      {
        error: message,
        code: "CMC_NETWORK_ERROR",
        httpStatus: 502,
      } satisfies ApiErrorResponse,
      { status: 502 }
    );
  }
}
