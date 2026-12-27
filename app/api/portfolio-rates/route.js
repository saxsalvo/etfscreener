import { NextResponse } from "next/server";
import { cacheGet, cacheSet } from "../../../lib/cache";
import { parseEcbRates } from "../../../lib/ecb-rates";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const cached = cacheGet("portfolio-ecb-rates", 12 * 60 * 60 * 1000);
    if (cached && new URL(request.url).searchParams.get("refresh") !== "1") return NextResponse.json(cached);
    const response = await fetch("https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist.xml", { cache: "no-store", signal: AbortSignal.timeout(25000) });
    if (!response.ok) throw new Error(`BCE: HTTP ${response.status}`);
    const xml = await response.text();
    if (xml.length > 20000000) throw new Error("Storico BCE troppo grande");
    const rates = parseEcbRates(xml);
    const payload = { rates, source: "BCE", latest: rates.at(-1).date };
    return NextResponse.json(cacheSet("portfolio-ecb-rates", payload));
  } catch (error) {
    return NextResponse.json({ error: error?.message || String(error) }, { status: 502 });
  }
}
