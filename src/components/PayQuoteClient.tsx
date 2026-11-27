"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  SUPPORTED_CRYPTOS,
  formatCompactUsd,
  formatCryptoAmount,
  formatFiatAmount,
  formatPct,
  formatUsdPrice,
} from "@/lib/assets";
import type {
  ApiErrorResponse,
  FiatApiResponse,
  FiatCurrency,
  QuoteApiResponse,
  QuoteStatusTone,
} from "@/types/payquote";

function getBadgeClasses(tone: QuoteStatusTone): string {
  switch (tone) {
    case "healthy":
      return "border-emerald-700 bg-emerald-950/70 text-emerald-300";
    case "moderate":
      return "border-amber-600 bg-amber-950/70 text-amber-300";
    case "warning":
      return "border-rose-600 bg-rose-950/70 text-rose-300";
  }
}

export default function PayQuoteClient() {
  // Fiat list state (100% live from /api/fiat)
  const [fiatList, setFiatList] = useState<FiatCurrency[]>([]);
  const [fiatLoading, setFiatLoading] = useState<boolean>(true);
  const [fiatError, setFiatError] = useState<ApiErrorResponse | null>(null);
  const [fiatProof, setFiatProof] = useState<FiatApiResponse["debug"] | null>(null);

  // Invoice input state
  const [amountInput, setAmountInput] = useState<string>("1250");
  const [fiatSymbol, setFiatSymbol] = useState<string>("");
  const [cryptoId, setCryptoId] = useState<number>(1);
  const [bufferPct, setBufferPct] = useState<number>(0);
  const [walletAddress, setWalletAddress] = useState<string>("");
  const [clientNote, setClientNote] = useState<string>("");

  // Quote state (100% live from /api/quote)
  const [quoteLoading, setQuoteLoading] = useState<boolean>(false);
  const [quoteError, setQuoteError] = useState<ApiErrorResponse | null>(null);
  const [quoteResult, setQuoteResult] = useState<QuoteApiResponse | null>(null);

  // UI feedback state
  const [copied, setCopied] = useState<boolean>(false);
  const [proofOpen, setProofOpen] = useState<boolean>(false);

  const applyFiatResponse = useCallback(
    (res: Response, json: FiatApiResponse | ApiErrorResponse) => {
      if (!res.ok || !("data" in json)) {
        const errPayload = json as ApiErrorResponse;
        setFiatError({
          error: errPayload.error || `Failed to load fiat currencies (HTTP ${res.status}).`,
          code: errPayload.code,
          httpStatus: res.status,
          cmcErrorCode: errPayload.cmcErrorCode,
        });
        setFiatList([]);
        return;
      }

      setFiatList(json.data);
      setFiatProof(json.debug);
      setFiatSymbol((prev) => {
        if (prev && json.data.some((f) => f.symbol === prev)) return prev;
        const usd = json.data.find((f) => f.symbol === "USD");
        return usd ? usd.symbol : json.data[0]?.symbol ?? "";
      });
    },
    []
  );

  const loadFiatCurrencies = useCallback(async () => {
    setFiatLoading(true);
    setFiatError(null);
    try {
      const res = await fetch("/api/fiat", { cache: "no-store" });
      const json = (await res.json()) as FiatApiResponse | ApiErrorResponse;
      applyFiatResponse(res, json);
    } catch (err) {
      setFiatError({
        error: err instanceof Error ? err.message : "Network error loading /api/fiat.",
        code: "NETWORK_ERROR",
        httpStatus: 0,
      });
      setFiatList([]);
    } finally {
      setFiatLoading(false);
    }
  }, [applyFiatResponse]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/fiat", { cache: "no-store" })
      .then(async (res) => {
        const json = (await res.json()) as FiatApiResponse | ApiErrorResponse;
        if (!cancelled) applyFiatResponse(res, json);
      })
      .catch((err) => {
        if (!cancelled) {
          setFiatError({
            error: err instanceof Error ? err.message : "Network error loading /api/fiat.",
            code: "NETWORK_ERROR",
            httpStatus: 0,
          });
          setFiatList([]);
        }
      })
      .finally(() => {
        if (!cancelled) setFiatLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [applyFiatResponse]);

  const selectedFiat = useMemo(
    () => fiatList.find((f) => f.symbol === fiatSymbol) ?? null,
    [fiatList, fiatSymbol]
  );

  const parsedAmount = Number(amountInput);
  const isAmountValid = Number.isFinite(parsedAmount) && parsedAmount > 0;

  const handleGenerateQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAmountValid || !fiatSymbol) return;

    setQuoteLoading(true);
    setQuoteError(null);
    setCopied(false);

    try {
      const params = new URLSearchParams({
        amount: String(parsedAmount),
        fiatSymbol,
        cryptoId: String(cryptoId),
        bufferPct: String(bufferPct),
      });

      const res = await fetch(`/api/quote?${params.toString()}`, {
        cache: "no-store",
      });
      const json = (await res.json()) as QuoteApiResponse | ApiErrorResponse;

      if (!res.ok || !("quote" in json)) {
        const errPayload = json as ApiErrorResponse;
        setQuoteResult(null);
        setQuoteError({
          error: errPayload.error || `Quote request failed (HTTP ${res.status}).`,
          code: errPayload.code,
          httpStatus: res.status,
          cmcErrorCode: errPayload.cmcErrorCode,
        });
        return;
      }

      setQuoteResult(json);
    } catch (err) {
      setQuoteResult(null);
      setQuoteError({
        error: err instanceof Error ? err.message : "Network error calling /api/quote.",
        code: "NETWORK_ERROR",
        httpStatus: 0,
      });
    } finally {
      setQuoteLoading(false);
    }
  };

  const handleCopyQuote = async () => {
    if (!quoteResult) return;
    const { quote } = quoteResult;
    const fiatSign =
      fiatList.find((f) => f.symbol === quote.fiatSymbol)?.sign ?? "";

    const lines = [
      `PAYQUOTE LIVE INVOICE QUOTE`,
      `----------------------------------------`,
      `Invoice Amount: ${formatFiatAmount(quote.amountFiat, fiatSign)} ${quote.fiatSymbol}`,
      `Payable Crypto: ${formatCryptoAmount(quote.bufferedCryptoAmount, quote.isStablecoin)} ${quote.cryptoSymbol} (${quote.cryptoName})`,
      quote.bufferPct > 0
        ? `Volatility Buffer: +${quote.bufferPct}% applied (Spot: ${formatCryptoAmount(quote.baseCryptoAmount, quote.isStablecoin)} ${quote.cryptoSymbol})`
        : `Volatility Buffer: 0% (Spot rate)`,
      `Live Rate: 1 ${quote.cryptoSymbol} = ${formatFiatAmount(quote.spotFiatPerCrypto, fiatSign)} ${quote.fiatSymbol} (${formatUsdPrice(quote.usdPrice)} USD)`,
      `Market Status: ${quote.status.label} — ${quote.status.detail}`,
      `CMC Last Updated: ${quote.lastUpdated}`,
    ];

    if (walletAddress.trim()) {
      lines.push(`Receiving Wallet: ${walletAddress.trim()}`);
    }
    if (clientNote.trim()) {
      lines.push(`Note: ${clientNote.trim()}`);
    }
    lines.push(`Powered by live CoinMarketCap Pro API`);

    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const lastProofSummary = useMemo(() => {
    if (quoteResult) {
      return {
        label: "Last call: /api/quote (2 CMC endpoints)",
        credits: quoteResult.debug.totalCreditCount,
        statuses: quoteResult.debug.endpoints.map((ep) => ep.httpStatus),
      };
    }
    if (fiatProof) {
      return {
        label: "Last call: /api/fiat (1 CMC endpoint)",
        credits: fiatProof.creditCount,
        statuses: [fiatProof.status],
      };
    }
    return null;
  }, [quoteResult, fiatProof]);

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col">
      {/* Top Bar */}
      <header className="no-print border-b border-zinc-800 bg-zinc-950/90 backdrop-blur">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-emerald-500 text-zinc-950 font-bold flex items-center justify-center text-lg tracking-tight">
              PQ
            </div>
            <div>
              <h1 className="text-lg font-semibold tracking-tight text-white">
                PayQuote
              </h1>
              <p className="text-xs text-zinc-400">
                Live Crypto Invoice &amp; Settlement Rate Calculator
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium ${
                fiatError
                  ? "border-rose-700 bg-rose-950/60 text-rose-300"
                  : fiatLoading
                  ? "border-zinc-700 bg-zinc-900 text-zinc-300"
                  : "border-emerald-700 bg-emerald-950/60 text-emerald-300"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  fiatError
                    ? "bg-rose-400"
                    : fiatLoading
                    ? "bg-zinc-400 animate-pulse"
                    : "bg-emerald-400"
                }`}
              />
              {fiatError
                ? "CMC API Error"
                : fiatLoading
                ? "Connecting to CMC..."
                : `Live CMC Feed (${fiatList.length} fiats)`}
            </span>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Panel: Invoice Inputs */}
          <section
            aria-label="Invoice inputs"
            className="no-print lg:col-span-5 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5 sm:p-6 shadow-xl"
          >
            <div className="mb-5">
              <h2 className="text-base font-semibold text-white">
                Invoice Parameters
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                All exchange rates and volatility checks are fetched live from CoinMarketCap.
              </p>
            </div>

            {fiatError && (
              <div
                role="alert"
                className="mb-5 rounded-xl border border-rose-700/80 bg-rose-950/50 p-4 text-sm text-rose-200 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-rose-100">
                    Fiat Feed Unavailable
                    {fiatError.httpStatus ? ` (HTTP ${fiatError.httpStatus})` : ""}
                  </span>
                  <button
                    type="button"
                    onClick={() => void loadFiatCurrencies()}
                    className="rounded-md border border-rose-500/60 bg-rose-900/60 px-2.5 py-1 text-xs font-medium text-rose-100 hover:bg-rose-800/70 transition"
                  >
                    Retry
                  </button>
                </div>
                <p className="text-xs text-rose-200/90 leading-relaxed">
                  {fiatError.error}
                </p>
              </div>
            )}

            <form onSubmit={handleGenerateQuote} className="space-y-5">
              {/* Amount + Fiat Selector */}
              <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
                <div className="sm:col-span-3">
                  <label
                    htmlFor="invoice-amount"
                    className="block text-xs font-medium uppercase tracking-wider text-zinc-400 mb-1.5"
                  >
                    Invoice Amount
                  </label>
                  <input
                    id="invoice-amount"
                    type="number"
                    step="any"
                    min="0.01"
                    required
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    placeholder="1250.00"
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-base font-mono text-white placeholder-zinc-500 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="fiat-currency"
                    className="block text-xs font-medium uppercase tracking-wider text-zinc-400 mb-1.5"
                  >
                    Fiat Currency
                  </label>
                  <select
                    id="fiat-currency"
                    value={fiatSymbol}
                    onChange={(e) => setFiatSymbol(e.target.value)}
                    disabled={fiatLoading || fiatList.length === 0}
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm font-medium text-white focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500 disabled:opacity-50"
                  >
                    {fiatLoading && <option value="">Loading fiats...</option>}
                    {!fiatLoading && fiatList.length === 0 && (
                      <option value="">Unavailable</option>
                    )}
                    {fiatList.map((f) => (
                      <option key={f.id} value={f.symbol}>
                        {f.symbol} {f.sign ? `(${f.sign})` : ""} — {f.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Crypto Selector */}
              <div>
                <span className="block text-xs font-medium uppercase tracking-wider text-zinc-400 mb-2">
                  Settlement Cryptocurrency
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {SUPPORTED_CRYPTOS.map((coin) => {
                    const active = cryptoId === coin.id;
                    return (
                      <button
                        key={coin.id}
                        type="button"
                        onClick={() => setCryptoId(coin.id)}
                        className={`rounded-xl border px-3 py-2.5 text-left transition ${
                          active
                            ? "border-emerald-500 bg-emerald-500/15 text-white shadow-sm"
                            : "border-zinc-800 bg-zinc-950/80 text-zinc-300 hover:border-zinc-700 hover:bg-zinc-900"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-sm">{coin.symbol}</span>
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${
                              coin.isStablecoin
                                ? "bg-sky-950 text-sky-300 border border-sky-800/80"
                                : "bg-zinc-800 text-zinc-400"
                            }`}
                          >
                            {coin.isStablecoin ? "Stable" : `#${coin.id}`}
                          </span>
                        </div>
                        <div className="text-[11px] text-zinc-400 truncate mt-0.5">
                          {coin.name}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Volatility Buffer Slider */}
              <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-3.5">
                <div className="flex items-center justify-between mb-2">
                  <label
                    htmlFor="buffer-slider"
                    className="text-xs font-medium uppercase tracking-wider text-zinc-300"
                  >
                    Volatility Buffer (Optional)
                  </label>
                  <span className="font-mono text-xs font-semibold text-emerald-400">
                    +{bufferPct.toFixed(1)}%
                  </span>
                </div>
                <input
                  id="buffer-slider"
                  type="range"
                  min={0}
                  max={5}
                  step={0.5}
                  value={bufferPct}
                  onChange={(e) => setBufferPct(Number(e.target.value))}
                  className="w-full accent-emerald-500 cursor-pointer"
                />
                <div className="flex justify-between text-[11px] text-zinc-500 mt-1 font-mono">
                  <span>0% (Spot)</span>
                  <span>2.5%</span>
                  <span>5% (Max)</span>
                </div>
              </div>

              {/* Optional Wallet Address & Client Note */}
              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="wallet-address"
                    className="block text-xs font-medium uppercase tracking-wider text-zinc-400 mb-1.5"
                  >
                    Receiving Wallet Address{" "}
                    <span className="text-zinc-500 normal-case">(optional)</span>
                  </label>
                  <input
                    id="wallet-address"
                    type="text"
                    value={walletAddress}
                    onChange={(e) => setWalletAddress(e.target.value)}
                    placeholder="0x... / bc1q... / So1..."
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-xs font-mono text-white placeholder-zinc-600 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label
                    htmlFor="client-note"
                    className="block text-xs font-medium uppercase tracking-wider text-zinc-400 mb-1.5"
                  >
                    Client / Invoice Note{" "}
                    <span className="text-zinc-500 normal-case">(optional)</span>
                  </label>
                  <input
                    id="client-note"
                    type="text"
                    value={clientNote}
                    onChange={(e) => setClientNote(e.target.value)}
                    placeholder="INV-2026-042 · Retainer Settlement"
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-sm text-white placeholder-zinc-600 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={quoteLoading || !isAmountValid || !fiatSymbol || fiatLoading}
                className="w-full rounded-xl bg-emerald-500 px-4 py-3 text-sm font-semibold text-zinc-950 hover:bg-emerald-400 active:bg-emerald-600 transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer"
              >
                {quoteLoading ? (
                  <>
                    <span className="h-4 w-4 rounded-full border-2 border-zinc-950 border-t-transparent animate-spin" />
                    Fetching Live CMC Quote...
                  </>
                ) : (
                  "Generate Live Quote"
                )}
              </button>
            </form>
          </section>

          {/* Right Panel: Shareable Payment Quote Card */}
          <section
            aria-label="Shareable payment quote card"
            className="lg:col-span-7"
          >
            {quoteError ? (
              <div
                role="alert"
                className="rounded-2xl border border-rose-700 bg-rose-950/40 p-6 sm:p-8 shadow-xl space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-rose-300">
                    <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
                    Live Quote Error
                  </span>
                  {quoteError.httpStatus ? (
                    <span className="rounded-md border border-rose-700 bg-rose-950 px-2 py-0.5 font-mono text-xs text-rose-200">
                      HTTP {quoteError.httpStatus}
                    </span>
                  ) : null}
                </div>
                <h3 className="text-lg font-semibold text-white">
                  Unable to Generate Live Quote
                </h3>
                <p className="text-sm text-rose-200 leading-relaxed">
                  {quoteError.error}
                </p>
                {quoteError.code && (
                  <p className="text-xs font-mono text-rose-300/80">
                    Error Code: {quoteError.code}
                    {quoteError.cmcErrorCode !== undefined &&
                    quoteError.cmcErrorCode !== null
                      ? ` · CMC Status Code: ${quoteError.cmcErrorCode}`
                      : ""}
                  </p>
                )}
              </div>
            ) : !quoteResult ? (
              <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/40 p-8 sm:p-12 text-center space-y-3">
                <div className="mx-auto h-12 w-12 rounded-2xl border border-zinc-800 bg-zinc-950 flex items-center justify-center text-emerald-400 font-mono text-lg font-bold">
                  ⇄
                </div>
                <h3 className="text-base font-semibold text-white">
                  Ready for Live Quote
                </h3>
                <p className="text-sm text-zinc-400 max-w-md mx-auto">
                  Enter an invoice amount, pick a live fiat currency and settlement asset,
                  and click <span className="text-zinc-200 font-medium">Generate Live Quote</span>{" "}
                  to fetch real-time pricing from CoinMarketCap.
                </p>
              </div>
            ) : (
              <div className="print-card rounded-2xl border border-zinc-800 bg-zinc-900 p-6 sm:p-8 shadow-2xl space-y-6">
                {/* Card Header */}
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-800 pb-5">
                  <div>
                    <div className="text-[11px] font-mono uppercase tracking-widest text-emerald-400">
                      PayQuote // Live Settlement Quote
                    </div>
                    <h2 className="text-xl font-bold text-white mt-1">
                      {quoteResult.quote.cryptoName} ({quoteResult.quote.cryptoSymbol})
                    </h2>
                  </div>

                  <div className="text-right">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${getBadgeClasses(
                        quoteResult.quote.status.tone
                      )}`}
                    >
                      {quoteResult.quote.status.label}
                    </span>
                    <p className="text-[11px] text-zinc-400 mt-1.5">
                      {quoteResult.quote.status.detail}
                    </p>
                  </div>
                </div>

                {/* Primary Amounts */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950/80 p-4">
                    <div className="text-xs uppercase tracking-wider text-zinc-400">
                      Invoice Fiat Amount
                    </div>
                    <div className="mt-1.5 text-2xl sm:text-3xl font-bold font-mono text-white tabular-nums">
                      {formatFiatAmount(
                        quoteResult.quote.amountFiat,
                        selectedFiat?.symbol === quoteResult.quote.fiatSymbol
                          ? selectedFiat.sign
                          : ""
                      )}{" "}
                      <span className="text-base font-normal text-zinc-400">
                        {quoteResult.quote.fiatSymbol}
                      </span>
                    </div>
                  </div>

                  <div className="rounded-xl border border-emerald-700/60 bg-emerald-950/25 p-4">
                    <div className="flex items-center justify-between text-xs uppercase tracking-wider text-emerald-300">
                      <span>Exact Crypto Payable</span>
                      {quoteResult.quote.bufferPct > 0 && (
                        <span className="font-mono text-[11px] bg-emerald-900/60 px-1.5 py-0.5 rounded">
                          +{quoteResult.quote.bufferPct}% buffer
                        </span>
                      )}
                    </div>
                    <div className="mt-1.5 text-2xl sm:text-3xl font-bold font-mono text-emerald-300 tabular-nums break-all">
                      {formatCryptoAmount(
                        quoteResult.quote.bufferedCryptoAmount,
                        quoteResult.quote.isStablecoin
                      )}{" "}
                      <span className="text-base font-normal text-emerald-400/80">
                        {quoteResult.quote.cryptoSymbol}
                      </span>
                    </div>
                    {quoteResult.quote.bufferPct > 0 && (
                      <div className="mt-1 text-[11px] font-mono text-zinc-400">
                        Spot base:{" "}
                        {formatCryptoAmount(
                          quoteResult.quote.baseCryptoAmount,
                          quoteResult.quote.isStablecoin
                        )}{" "}
                        {quoteResult.quote.cryptoSymbol}
                      </div>
                    )}
                  </div>
                </div>

                {/* Rate & Market Telemetry */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-3">
                    <div className="text-zinc-400">Live Rate ({quoteResult.quote.fiatSymbol})</div>
                    <div className="mt-1 font-mono font-semibold text-white">
                      {formatFiatAmount(quoteResult.quote.spotFiatPerCrypto)}{" "}
                      {quoteResult.quote.fiatSymbol}
                    </div>
                  </div>

                  <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-3">
                    <div className="text-zinc-400">USD Spot Price</div>
                    <div className="mt-1 font-mono font-semibold text-white">
                      {formatUsdPrice(quoteResult.quote.usdPrice)}
                    </div>
                  </div>

                  <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-3">
                    <div className="text-zinc-400">1h / 24h Change</div>
                    <div className="mt-1 font-mono font-semibold text-white">
                      {formatPct(quoteResult.quote.percentChange1h)} /{" "}
                      {formatPct(quoteResult.quote.percentChange24h)}
                    </div>
                  </div>

                  <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-3">
                    <div className="text-zinc-400">24h Volume</div>
                    <div className="mt-1 font-mono font-semibold text-white">
                      {formatCompactUsd(quoteResult.quote.volume24hUsd)}
                    </div>
                  </div>
                </div>

                {/* Wallet & Note if provided */}
                {(walletAddress.trim() || clientNote.trim()) && (
                  <div className="space-y-3 border-t border-zinc-800 pt-4">
                    {walletAddress.trim() && (
                      <div>
                        <div className="text-[11px] uppercase tracking-wider text-zinc-400 mb-1">
                          Receiving Wallet Address
                        </div>
                        <div className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-200 break-all">
                          {walletAddress.trim()}
                        </div>
                      </div>
                    )}
                    {clientNote.trim() && (
                      <div>
                        <div className="text-[11px] uppercase tracking-wider text-zinc-400 mb-1">
                          Invoice Note
                        </div>
                        <div className="text-sm text-zinc-200">{clientNote.trim()}</div>
                      </div>
                    )}
                  </div>
                )}

                {/* Timestamp & Actions */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800 pt-4">
                  <div className="text-xs text-zinc-400">
                    CMC <code className="text-zinc-300">last_updated</code>:{" "}
                    <span className="font-mono text-zinc-200">
                      {new Date(quoteResult.quote.lastUpdated).toLocaleString()}
                    </span>
                    <span className="block text-[11px] font-mono text-zinc-500">
                      {quoteResult.quote.lastUpdated}
                    </span>
                  </div>

                  <div className="no-print flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => void handleCopyQuote()}
                      className="rounded-xl border border-zinc-700 bg-zinc-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-zinc-700 transition cursor-pointer"
                    >
                      {copied ? "Copied!" : "Copy Quote Text"}
                    </button>
                    <button
                      type="button"
                      onClick={handlePrint}
                      className="rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-zinc-200 transition cursor-pointer"
                    >
                      Print / PDF
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Bottom Collapsible Drawer: Live CMC API Proof */}
        <section
          aria-label="Live CMC API Proof"
          className="no-print rounded-2xl border border-zinc-800 bg-zinc-900/60 overflow-hidden"
        >
          <button
            type="button"
            onClick={() => setProofOpen((prev) => !prev)}
            aria-expanded={proofOpen}
            className="w-full px-5 py-4 flex flex-wrap items-center justify-between gap-3 text-left hover:bg-zinc-900 transition cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-zinc-700 bg-zinc-950 font-mono text-xs text-emerald-400">
                {proofOpen ? "−" : "+"}
              </span>
              <div>
                <h2 className="text-sm font-semibold text-white">
                  Live CMC API Proof
                </h2>
                <p className="text-xs text-zinc-400">
                  {lastProofSummary
                    ? lastProofSummary.label
                    : "Waiting for first CoinMarketCap API response..."}
                </p>
              </div>
            </div>

            {lastProofSummary && (
              <div className="flex items-center gap-2 text-xs font-mono">
                {lastProofSummary.statuses.map((st, idx) => (
                  <span
                    key={idx}
                    className={`rounded-md border px-2 py-0.5 ${
                      st >= 200 && st < 300
                        ? "border-emerald-700 bg-emerald-950/60 text-emerald-300"
                        : "border-rose-700 bg-rose-950/60 text-rose-300"
                    }`}
                  >
                    HTTP {st}
                  </span>
                ))}
                <span className="rounded-md border border-zinc-700 bg-zinc-950 px-2 py-0.5 text-zinc-300">
                  Credits: {lastProofSummary.credits}
                </span>
              </div>
            )}
          </button>

          {proofOpen && (
            <div className="border-t border-zinc-800 p-5 space-y-4 bg-zinc-950/70">
              {quoteResult ? (
                quoteResult.debug.endpoints.map((ep, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-semibold text-xs text-white">
                        {ep.name}
                      </div>
                      <div className="flex items-center gap-2 font-mono text-[11px]">
                        <span className="rounded border border-emerald-700 bg-emerald-950/60 px-2 py-0.5 text-emerald-300">
                          HTTP {ep.httpStatus}
                        </span>
                        <span className="rounded border border-zinc-700 bg-zinc-950 px-2 py-0.5 text-zinc-300">
                          credit_count: {ep.creditCount}
                        </span>
                      </div>
                    </div>
                    <div className="font-mono text-xs text-emerald-400 break-all">
                      GET {ep.endpoint}?{new URLSearchParams(ep.queryParams).toString()}
                    </div>
                    <pre className="max-h-72 overflow-auto rounded-lg border border-zinc-800 bg-zinc-950 p-3 text-[11px] font-mono text-zinc-300 leading-relaxed">
                      {JSON.stringify(ep.rawSnippet, null, 2)}
                    </pre>
                  </div>
                ))
              ) : fiatProof ? (
                <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-xs text-white">
                      Fiat Map (1h server cache)
                    </span>
                    <span className="font-mono text-[11px] rounded border border-emerald-700 bg-emerald-950/60 px-2 py-0.5 text-emerald-300">
                      HTTP {fiatProof.status} · credit_count: {fiatProof.creditCount}
                    </span>
                  </div>
                  <div className="font-mono text-xs text-emerald-400 break-all">
                    GET {fiatProof.endpoint}
                  </div>
                  <p className="text-xs text-zinc-400">
                    Loaded {fiatList.length} live fiat currencies. Generate a quote to inspect full conversion &amp; quote JSON payloads.
                  </p>
                </div>
              ) : (
                <p className="text-xs text-zinc-400">
                  No live CoinMarketCap API calls have succeeded yet. Ensure{" "}
                  <code className="text-zinc-200">CMC_PRO_API_KEY</code> is set in{" "}
                  <code className="text-zinc-200">.env.local</code>.
                </p>
              )}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
