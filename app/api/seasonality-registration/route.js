import { NextResponse } from "next/server";
import { ALL_FAMOUS_ETF_TICKERS } from "../../../lib/etfs";
import { archivedChart } from "../../../lib/price-archive";
import { parseCalendarDate, prepareResearchHistory, researchRealizedWindow } from "../../../lib/seasonality-research";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request) {
  const params = new URL(request.url).searchParams;
  const ticker = (params.get("ticker") || "").trim().toUpperCase();
  const start = params.get("start");
  const end = params.get("end");
  const costPct = Number(params.get("costPct") ?? 0);
  const first = parseCalendarDate(start);
  const last = parseCalendarDate(end);
  const today = new Date().toISOString().slice(0, 10);
  if (!ALL_FAMOUS_ETF_TICKERS.includes(ticker) || first == null || last == null || last <= first || last - first > 366 * 86400000 || last >= parseCalendarDate(today) ||
      !Number.isFinite(costPct) || costPct < 0 || costPct >= 100) {
    return NextResponse.json({ error: "Ticker o finestra completata non validi" }, { status: 400 });
  }
  try {
    const { chart, archive } = await archivedChart(ticker, new Date(first));
    if (archive.fetchedAt.slice(0, 10) <= end) throw new Error("Archivio precedente alla fine della finestra: aggiornare i prezzi prima della verifica");
    const history = prepareResearchHistory(chart?.quotes || [], [], today);
    history.costPct = costPct;
    return NextResponse.json({ ticker, startDate: start, endDate: end, costPct, archive, asOf: today, missingAdjusted: history.missingAdjusted, ...researchRealizedWindow(history, start, end) });
  } catch (error) {
    return NextResponse.json({ error: error?.message || String(error) }, { status: 502 });
  }
}
