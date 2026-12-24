import { NextResponse } from "next/server";
import { ALL_FAMOUS_ETF_TICKERS } from "../../../lib/etfs";
import { cacheGet, cacheSet } from "../../../lib/cache";
import { yahooFinance, priceOf, withTimeout, NO_VALIDATE } from "../../../lib/yahoo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request) {
  const ticker = new URL(request.url).searchParams.get("ticker")?.trim().toUpperCase();
  if (!ticker || !ALL_FAMOUS_ETF_TICKERS.includes(ticker)) {
    return NextResponse.json({ error: "Ticker non presente nel catalogo" }, { status: 400 });
  }
  const key = `comparison-history:${ticker}`;
  const cached = cacheGet(key, 60 * 60 * 1000);
  if (cached) return NextResponse.json(cached);
  try {
    const period1 = new Date();
    period1.setUTCFullYear(period1.getUTCFullYear() - 20);
    const chart = await withTimeout(
      yahooFinance.chart(ticker, { period1, interval: "1d", return: "array" }, NO_VALIDATE),
      25000,
      `storico ${ticker}`
    );
    const prices = (chart?.quotes || [])
      .filter((quote) => quote.date && Number.isFinite(priceOf(quote)) && priceOf(quote) > 0)
      .map((quote) => ({ date: new Date(quote.date).toISOString().slice(0, 10), price: priceOf(quote) }))
      .sort((a, b) => a.date.localeCompare(b.date));
    if (prices.length < 2) throw new Error("Storico insufficiente");
    const payload = { ticker, currency: chart?.meta?.currency || null, prices, generatedAt: new Date().toISOString() };
    return NextResponse.json(cacheSet(key, payload));
  } catch (error) {
    return NextResponse.json({ error: error?.message || String(error) }, { status: 502 });
  }
}
