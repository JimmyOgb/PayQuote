import { NextResponse } from "next/server";
import { CMC_API_BASE, fetchCmcJson, getCmcApiKey } from "@/lib/cmc";
import type { ApiErrorResponse, FiatApiResponse, FiatCurrency } from "@/types/payquote";

const FIAT_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

interface FiatCacheEntry {
  data: FiatCurrency[];
  fetchedAt: string;
  expiresAt: number;
  creditCount: number;
  httpStatus: number;
}

let fiatCache: FiatCacheEntry | null = null;

interface CmcFiatMapResponse {
  data?: FiatCurrency[];
}

export async function GET() {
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

  const now = Date.now();
  if (fiatCache && now < fiatCache.expiresAt) {
    const payload: FiatApiResponse = {
      data: fiatCache.data,
      cached: true,
      fetchedAt: fiatCache.fetchedAt,
      creditCount: 0,
      debug: {
        endpoint: `${CMC_API_BASE}/v1/fiat/map`,
        status: fiatCache.httpStatus,
        creditCount: 0,
      },
    };
    return NextResponse.json(payload);
  }

  try {
    const path = "/v1/fiat/map?sort=id";
    const { ok, status, body } = await fetchCmcJson<CmcFiatMapResponse>(path, apiKey, {
      next: { revalidate: 3600 },
    });

    if (!ok || !Array.isArray(body.data)) {
      const message =
        body?.status?.error_message ||
        `CoinMarketCap /v1/fiat/map failed with HTTP ${status}.`;
      const err: ApiErrorResponse = {
        error: message,
        code: "CMC_UPSTREAM_ERROR",
        httpStatus: status >= 400 ? status : 502,
        cmcErrorCode: body?.status?.error_code ?? null,
      };
      return NextResponse.json(err, { status: err.httpStatus });
    }

    const currencies: FiatCurrency[] = body.data
      .map((item) => ({
        id: Number(item.id),
        name: String(item.name),
        sign: String(item.sign ?? ""),
        symbol: String(item.symbol),
      }))
      .sort((a, b) => a.symbol.localeCompare(b.symbol));

    const fetchedAt = body.status?.timestamp ?? new Date().toISOString();
    const creditCount = Number(body.status?.credit_count ?? 1);

    fiatCache = {
      data: currencies,
      fetchedAt,
      expiresAt: now + FIAT_CACHE_TTL_MS,
      creditCount,
      httpStatus: status,
    };

    const payload: FiatApiResponse = {
      data: currencies,
      cached: false,
      fetchedAt,
      creditCount,
      debug: {
        endpoint: `${CMC_API_BASE}/v1/fiat/map?sort=id`,
        status,
        creditCount,
      },
    };

    return NextResponse.json(payload);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to reach CoinMarketCap API.";
    const err: ApiErrorResponse = {
      error: message,
      code: "CMC_NETWORK_ERROR",
      httpStatus: 502,
    };
    return NextResponse.json(err, { status: 502 });
  }
}
