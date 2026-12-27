import { NextResponse } from "next/server";
import { ALL_FAMOUS_ETF_TICKERS } from "../../../lib/etfs";
import { priceOf } from "../../../lib/yahoo";
import { archivedChart, openPriceArchive, readPriceSnapshot } from "../../../lib/price-archive";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request) {
  const params = new URL(request.url).searchParams;
  const ticker = params.get("ticker")?.trim().toUpperCase();
  const requestedId = params.get("archiveId");
  if (requestedId != null && (!/^[1-9]\d*$/.test(requestedId) || !Number.isSafeInteger(Number(requestedId)))) {
    return NextResponse.json({ error: "Snapshot archivio non valido" }, { status: 400 });
  }
  if (!ticker || !ALL_FAMOUS_ETF_TICKERS.includes(ticker)) {
    return NextResponse.json({ error: "Ticker non presente nel catalogo" }, { status: 400 });
  }
  try {
    const period1 = new Date();
    period1.setUTCFullYear(period1.getUTCFullYear() - 20);
    let snapshot;
    if (requestedId != null) {
      const db = openPriceArchive();
      try { snapshot = readPriceSnapshot(db, ticker, period1.toISOString().slice(0, 10), Number(requestedId)); }
      finally { db.close(); }
      if (!snapshot) return NextResponse.json({ error: "Snapshot non trovato o con storico insufficiente" }, { status: 404 });
    } else {
      snapshot = await archivedChart(ticker, period1, { refresh: params.get("refresh") === "1" });
    }
    const { chart, archive } = snapshot;
    const prices = (chart?.quotes || [])
      .filter((quote) => quote.date && Number.isFinite(priceOf(quote)) && priceOf(quote) > 0)
      .map((quote) => ({ date: new Date(quote.date).toISOString().slice(0, 10), price: priceOf(quote),
        closePrice: Number.isFinite(quote.close) && quote.close > 0 ? quote.close : null,
        adjustedPrice: Number.isFinite(quote.adjclose) && quote.adjclose > 0 ? quote.adjclose : null }))
      .sort((a, b) => a.date.localeCompare(b.date));
    if (prices.length < 2) throw new Error("Storico insufficiente");
    const splitEvents = (chart?.events?.splits || []).map((split) => ({
      date: new Date(split.date).toISOString().slice(0, 10),
      numerator: Number.isFinite(split.numerator) && split.numerator > 0 ? split.numerator : null,
      denominator: Number.isFinite(split.denominator) && split.denominator > 0 ? split.denominator : null,
    }));
    const splits = splitEvents.map((split) => split.date);
    const payload = { ticker, currency: chart?.meta?.currency || null, prices, splits, splitEvents, archive, generatedAt: new Date().toISOString() };
    return NextResponse.json(payload);
  } catch (error) {
    return NextResponse.json({ error: error?.message || String(error) }, { status: 502 });
  }
}
