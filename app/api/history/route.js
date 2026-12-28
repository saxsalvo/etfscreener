import { NextResponse } from "next/server";
import { ALL_FAMOUS_ETF_TICKERS } from "../../../lib/etfs";
import { priceOf } from "../../../lib/yahoo";
import { archivedChart, findPriceSnapshot } from "../../../lib/price-archive";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request) {
  const params = new URL(request.url).searchParams;
  const ticker = params.get("ticker")?.trim().toUpperCase();
  const requestedId = params.get("archiveId");
  const from = params.get("from");
  if (from != null && (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !Number.isFinite(Date.parse(`${from}T00:00:00Z`)) ||
      new Date(`${from}T00:00:00Z`).toISOString().slice(0, 10) !== from)) {
    return NextResponse.json({ error: "Data iniziale non valida" }, { status: 400 });
  }
  if (requestedId != null && (!/^[1-9]\d*$/.test(requestedId) || !Number.isSafeInteger(Number(requestedId)))) {
    return NextResponse.json({ error: "Snapshot archivio non valido" }, { status: 400 });
  }
  if (!ticker || !ALL_FAMOUS_ETF_TICKERS.includes(ticker)) {
    return NextResponse.json({ error: "Ticker non presente nel catalogo" }, { status: 400 });
  }
  try {
    const period1 = from ? new Date(`${from}T00:00:00Z`) : new Date();
    if (!from) period1.setUTCFullYear(period1.getUTCFullYear() - 20);
    let snapshot;
    if (requestedId != null) {
      snapshot = await findPriceSnapshot(ticker, period1, Number(requestedId));
      if (!snapshot) return NextResponse.json({ error: "Snapshot non trovato o con storico insufficiente" }, { status: 404 });
    } else if (params.get("archiveOnly") === "1") {
      snapshot = await findPriceSnapshot(ticker, period1);
      if (!snapshot) return NextResponse.json({ error: "Archivio non disponibile: richiedi il caricamento" }, { status: 404 });
    } else {
      snapshot = await archivedChart(ticker, period1, { refresh: params.get("refresh") === "1" });
    }
    const { chart, archive } = snapshot;
    const includeMissingAdjusted = params.get("includeMissingAdjusted") === "1";
    const prices = (chart?.quotes || [])
      .filter((quote) => quote.date && (includeMissingAdjusted || (Number.isFinite(priceOf(quote)) && priceOf(quote) > 0)))
      .map((quote) => ({ date: new Date(quote.date).toISOString().slice(0, 10), price: priceOf(quote),
        closePrice: Number.isFinite(quote.close) && quote.close > 0 ? quote.close : null,
        adjustedPrice: Number.isFinite(quote.adjclose) && quote.adjclose > 0 ? quote.adjclose : null,
        volume: Number.isFinite(quote.volume) && quote.volume >= 0 ? quote.volume : null }))
      .filter((quote) => !from || quote.date >= from)
      .sort((a, b) => a.date.localeCompare(b.date));
    if (prices.length < 2) throw new Error("Storico insufficiente");
    const splitEvents = (chart?.events?.splits || []).map((split) => ({
      date: new Date(split.date).toISOString().slice(0, 10),
      numerator: Number.isFinite(split.numerator) && split.numerator > 0 ? split.numerator : null,
      denominator: Number.isFinite(split.denominator) && split.denominator > 0 ? split.denominator : null,
    }));
    const splits = splitEvents.map((split) => split.date);
    const payload = { ticker, name: chart?.meta?.longName || chart?.meta?.shortName || null,
      currency: chart?.meta?.currency || null, prices, splits, splitEvents, archive, generatedAt: new Date().toISOString() };
    return NextResponse.json(payload);
  } catch (error) {
    return NextResponse.json({ error: error?.message || String(error) }, { status: 502 });
  }
}
