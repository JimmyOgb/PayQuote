# PayQuote — Live Crypto Invoice & Rate Calculator

> **Real-Time Settlement & Volatility-Guarded Crypto Invoicing for Global Commerce**  
> Built for the **Build with CMC: API Hackathon Round 2** · **Track: Markets and Trading Tools**

[![Live Demo](https://img.shields.io/badge/Live%20Demo-payquote.vercel.app-10b981?style=for-the-badge&logo=vercel)](https://payquote.vercel.app)
[![CoinMarketCap Pro API](https://img.shields.io/badge/Powered%20By-CoinMarketCap%20Pro%20API-3861fb?style=for-the-badge&logo=coinmarketcap)](https://coinmarketcap.com/api/)
[![Next.js 16](https://img.shields.io/badge/Next.js-16.4%20App%20Router-000000?style=for-the-badge&logo=nextdotjs)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178c6?style=for-the-badge&logo=typescript)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-4.x-38bdf8?style=for-the-badge&logo=tailwindcss)](https://tailwindcss.com/)

---

## Live Demo
**Production URL:** [https://payquote.vercel.app](https://payquote.vercel.app)

---

## 1. The Real-World Problem

Every day, millions of freelancers, international contractors, cross-border agencies, and merchant businesses price their services in fiat currency (USD, EUR, GBP, NGN, KES, BRL, AED, etc.) but settle payment in cryptocurrency (BTC, ETH, SOL, BNB, USDT, USDC).

In practice, this payment workflow suffers from four major friction points:

1. **Exchange Rate Drift:** Spot prices move between invoice generation and client settlement. A quote calculated with stale data or manual spreadsheet math easily results in underpayment.
2. **Invisible Volatility Risk:** Volatile assets can swing 5–15% within hours. Invoicing parties need an upfront protective buffer (0–5%) so settlement remains fair even if the market dips during transfer confirmation.
3. **Unchecked Stablecoin Peg Drift:** Merchants assume USDT and USDC are always worth exactly $1.0000. In reality, depegging events or liquidity strains happen. Businesses need to know whether a stablecoin’s live peg is healthy or drifting before accepting payment.
4. **Lack of Auditability & Client Trust:** Clients want proof that the exchange rate used on their invoice is authentic, sourced from an institutional-grade pricing authority rather than an arbitrary markup.

**PayQuote solves this end-to-end.** Powered directly by the **CoinMarketCap Pro API**, PayQuote generates auditable, volatility-buffered crypto invoices with live peg-health monitoring, ready to share or print in seconds.

---

## 2. Key Features & How to Use PayQuote

### Step-by-Step Workflow

1. **Enter Invoice Amount & Select Fiat Currency:**
   - Type your invoice amount (e.g., `350.00`).
   - Select your fiat currency from a 100% live dropdown of 90+ currencies (loaded directly from CoinMarketCap's fiat directory).
2. **Select Settlement Cryptocurrency:**
   - Choose between top liquid assets: **Bitcoin (BTC)**, **Ethereum (ETH)**, **Solana (SOL)**, **BNB**, or major stablecoins **Tether (USDT)** and **USD Coin (USDC)**.
3. **Apply Optional Volatility Buffer (0% to 5%):**
   - Fine-tune a protective settlement buffer slider to shield against intra-hour market drops. PayQuote calculates the buffered payable total while transparently showing the raw spot base amount.
4. **Add Optional Payment Metadata:**
   - Attach a receiving wallet address (e.g., Ethereum address, Solana address, Bitcoin segwit address) and a client/invoice reference note (`INV-2026-089`).
5. **Generate Live Quote:**
   - Instantly fetches authoritative conversion rates and 24h market telemetry directly from CoinMarketCap.
6. **Share or Export:**
   - **Copy Quote Text:** Generates a structured invoice summary formatted for WhatsApp, Telegram, or email.
   - **Print / PDF:** Clean, high-contrast, distraction-free print layout with background striping and telemetry optimized for PDF export.
7. **Inspect Live CMC API Proof:**
   - Open the bottom collapsible drawer to view the exact CoinMarketCap endpoints called, HTTP response codes, credit usage, and raw sanitized response JSON.

---

## 3. CoinMarketCap API Integration & Live Evidence

PayQuote queries **3 official CoinMarketCap Pro API endpoints** through server-side Next.js Route Handlers:

| Endpoint | Internal Route | Method & Params | Purpose & Credit Conservation |
|---|---|---|---|
| `GET /v1/fiat/map` | `/api/fiat` | `sort=id` | Populates the live fiat selector (90+ fiat currencies with symbol, sign, and name). Cached server-side for **1 hour** (`3600s`) to conserve API credits. |
| `GET /v2/tools/price-conversion` | `/api/quote` | `amount=<n>&symbol=<fiat>&convert_id=<cryptoId>` | Calculates the exact, authoritative fiat-to-crypto conversion rate. |
| `GET /v3/cryptocurrency/quotes/latest` | `/api/quote` | `id=<cryptoId>&convert=USD` | Retrieves live USD spot price, 1h change, 24h change, 24h trading volume, and sub-minute timestamp. |

### Server-Side Proxy Pattern (`src/lib/cmc.ts`)

All requests run strictly on the server; the `X-CMC_PRO_API_KEY` header is never exposed to the client or browser:

```typescript
// src/lib/cmc.ts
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

  const body = (await response.json()) as T & { status?: CmcStatusBlock };
  return {
    ok: response.ok && Number(body?.status?.error_code ?? 0) === 0,
    status: response.status,
    body,
  };
}
```

### Live Sanitized API Response Snippet

Captured from a live production call to `/api/quote?amount=350&fiatSymbol=USD&cryptoId=5426&bufferPct=2` on `payquote.vercel.app`:

```json
{
  "quote": {
    "amountFiat": 350,
    "fiatSymbol": "USD",
    "cryptoId": 5426,
    "cryptoSymbol": "SOL",
    "cryptoName": "Solana",
    "isStablecoin": false,
    "baseCryptoAmount": 4.89572525994025,
    "bufferPct": 2,
    "bufferedCryptoAmount": 4.993639765139055,
    "effectiveFiatPerCrypto": 70.08915669956296,
    "spotFiatPerCrypto": 71.49093983355421,
    "usdPrice": 71.49093983355422,
    "percentChange1h": 0.009722381093,
    "percentChange24h": 0.862350837432,
    "volume24hUsd": 2577411510.4935207,
    "lastUpdated": "2026-11-27T23:39:03.000Z",
    "status": {
      "label": "Calm",
      "tone": "healthy",
      "detail": "24h move +0.86% (<2%)"
    }
  },
  "debug": {
    "timestamp": "2026-11-27T23:40:55.089Z",
    "totalCreditCount": 2,
    "endpoints": [
      {
        "name": "Price Conversion",
        "endpoint": "https://pro-api.coinmarketcap.com/v2/tools/price-conversion",
        "queryParams": { "amount": "350", "symbol": "USD", "convert_id": "5426" },
        "httpStatus": 200,
        "creditCount": 1
      },
      {
        "name": "Latest Cryptocurrency Quotes",
        "endpoint": "https://pro-api.coinmarketcap.com/v3/cryptocurrency/quotes/latest",
        "queryParams": { "id": "5426", "convert": "USD" },
        "httpStatus": 200,
        "creditCount": 1
      }
    ]
  }
}
```

---

## 4. Architecture & Zero-Mock Guarantee

```
┌────────────────────────────────────────────────────────┐
│                   Browser Client (React)               │
│   • Invoice Form   • Live Card   • Proof Drawer        │
└───────────┬────────────────────────────────┬───────────┘
            │ GET /api/fiat                  │ GET /api/quote
            ▼                                ▼
┌────────────────────────────────────────────────────────┐
│             Next.js App Router API Routes              │
│       src/app/api/fiat         src/app/api/quote       │
│   • 1h In-Memory Cache     • Parallel v2 + v3 Calls    │
│   • Input Validation       • Buffer Math & Peg Guard   │
└───────────┬────────────────────────────────┬───────────┘
            │                                │
            │ X-CMC_PRO_API_KEY (Server-only)│
            ▼                                ▼
┌────────────────────────────────────────────────────────┐
│              CoinMarketCap Pro API                     │
│  /v1/fiat/map   /v2/tools/price-conversion   /v3/quotes│
└────────────────────────────────────────────────────────┘
```

- **Strict Zero-Mock Enforcement:** There are no fallback hardcoded rates, simulated random prices, or synthetic mock delays.
- **Fail-Closed Error States:** If `CMC_PRO_API_KEY` is omitted or an upstream rate-limit/network outage occurs, the API returns a structured HTTP error (e.g. `500 MISSING_API_KEY` or `502 CMC_UPSTREAM_ERROR`), and the UI displays an actionable error banner rather than misleading the user with inaccurate numbers.

---

## 5. API Feedback for the CoinMarketCap Team

Based on our direct hands-on implementation during this hackathon, here is our honest feedback for the CMC product and engineering teams:

### What the CMC API Made Possible
- **Sub-Minute Market Freshness:** `/v3/cryptocurrency/quotes/latest` refreshes every ~15–30 seconds. For merchant settlements, this real-time fidelity completely eliminates stale quote disputes.
- **Direct Multi-Currency Fiat Conversion:** `/v2/tools/price-conversion` supporting both fiat ISO codes and crypto CMC IDs meant we did not need to chain third-party forex APIs to get clean rates across EUR, NGN, GBP, or AED.
- **Dynamic Fiat Map:** `/v1/fiat/map` allowed us to build an internationalized currency selector that stays in sync with CMC’s global currency coverage automatically.

### Where It Got in the Way (Constructive Suggestions)
1. **Response Schema Discrepancy Between `v2` and `v3`:**
   - In `/v2/tools/price-conversion`, `data` is formatted either as an object or array, with `quote` keyed by ID: `data.quote[cryptoId].price`.
   - In `/v3/cryptocurrency/quotes/latest`, `data` is returned as an array of objects `[{ id, name, quote: [...] }]` where `quote` is an array of currency objects `[{ id, symbol: "USD", price }]` rather than an object map.
   - **Suggestion:** Adding a dedicated section to the documentation with side-by-side migration snippets highlighting the structural difference between `v2` and `v3` responses would prevent developer friction during integration.
2. **Combined Conversion + Volatility/Volume Metadata:**
   - Generating a production invoice with volatility safeguards currently requires two separate requests (`/v2/tools/price-conversion` + `/v3/cryptocurrency/quotes/latest`), consuming 2 API credits per quote.
   - **Suggestion:** Adding an optional `include_market_data=true` query parameter to `/v2/tools/price-conversion` that bundles `percent_change_24h` and `volume_24h` on the target asset would cut latency and credit consumption in half for merchant and checkout utilities.
3. **Documentation Clarity on `/v3` Endpoints:**
   - The primary navigation docs frequently reference v1/v2 quote schemas, while `/v3` documentation resides in separate guide sections. Unifying the interactive API reference to default to `v3` for quote endpoints will help new developers adopt the newest version faster.

---

## 6. Local Development Setup

### Prerequisites
- Node.js 18+ or 20+ (Node.js 20+ recommended)
- CoinMarketCap Pro API Key ([Get one at coinmarketcap.com/api](https://coinmarketcap.com/api/))

### Installation Steps

1. **Clone the repository:**
   ```bash
   git clone https://github.com/JimmyOgb/PayQuote.git
   cd PayQuote
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Configure environment variables:**
   Copy `.env.example` to `.env.local`:
   ```bash
   cp .env.example .env.local
   ```
   Open `.env.local` and add your CoinMarketCap Pro API key:
   ```env
   CMC_PRO_API_KEY=your_actual_coinmarketcap_pro_api_key_here
   ```
   > `.env.local` is listed in `.gitignore` and is never committed or pushed to remote repositories.

4. **Start the development server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) in your browser.

5. **Build and lint:**
   ```bash
   npm run lint
   npm run build
   ```

---

## License
MIT License. Built for the **CoinMarketCap API Hackathon (Round 2)**.
