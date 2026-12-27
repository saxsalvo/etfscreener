import { NextResponse } from "next/server";
import { ALL_FAMOUS_ETF_TICKERS } from "../../../lib/etfs";
import { yahooFinance, withTimeout, NO_VALIDATE } from "../../../lib/yahoo";
import { buildSeasonality, missingAdjustedCount } from "../../../lib/seasonality";
import { archivedChart } from "../../../lib/price-archive";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const ticker = String(searchParams.get("ticker") || "").toUpperCase().trim();
  const requested = String(searchParams.get("windows") || "10,15,20")
    .split(",")
    .map(Number)
    .filter((n) => [5, 10, 15, 20, 30].includes(n));
  const windows = requested.length ? [...new Set(requested)].sort((a, b) => a - b) : [10, 15, 20];

  if (!ALL_FAMOUS_ETF_TICKERS.includes(ticker)) {
    return NextResponse.json({ error: "Ticker non presente nella lista" }, { status: 400 });
  }

  try {
    const period1 = new Date();
    period1.setUTCFullYear(period1.getUTCFullYear() - Math.max(...windows) - 1);

    const benchmarkPeriod = new Date(period1);
    benchmarkPeriod.setUTCDate(benchmarkPeriod.getUTCDate() - 300);
    const [snapshot, quote, benchmarkSnapshot] = await Promise.all([
      archivedChart(ticker, period1),
      withTimeout(yahooFinance.quote(ticker, {}, NO_VALIDATE), 12000, "quote " + ticker).catch(() => null),
      archivedChart("SPY", benchmarkPeriod).catch((error) => ({ error: error?.message || String(error) })),
    ]);

    const { chart, archive } = snapshot;
    const benchmarkChart = benchmarkSnapshot.chart;
    const benchmarkMissing = missingAdjustedCount(benchmarkChart?.quotes);
    const seasonality = buildSeasonality(chart?.quotes || [], windows, benchmarkMissing ? [] : benchmarkChart?.quotes || []);
    const payload = {
      ticker,
      archive,
      benchmarkArchive: benchmarkSnapshot.archive || null,
      name: quote?.longName || quote?.shortName || ticker,
      benchmarkError: benchmarkSnapshot.error || (benchmarkMissing ? `${benchmarkMissing} chiusure rettificate SPY mancanti` : !benchmarkChart?.quotes?.length ? "Storico SPY vuoto" : null),
      ...seasonality,
    };
    return NextResponse.json(payload);
  } catch (error) {
    return NextResponse.json({ error: error?.message || String(error) }, { status: 500 });
  }
}
