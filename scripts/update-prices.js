import { ALL_FAMOUS_ETF_TICKERS } from "../lib/etfs.js";
import { archivedChart, openPriceArchive } from "../lib/price-archive.js";

const args = process.argv.slice(2);
const tickerArg = args.find((item) => item.startsWith("--tickers="));
const fromArg = args.find((item) => item.startsWith("--from="));
if ((!args.includes("--all") && !tickerArg) || (args.includes("--all") && tickerArg) ||
    args.some((item) => item !== "--all" && !item.startsWith("--tickers=") && !item.startsWith("--from="))) {
  console.error("Uso: npm run prices:update -- --tickers=SPY,QQQ [--from=1980-01-01] oppure --all");
  process.exitCode = 1;
} else {
  const tickers = args.includes("--all") ? ALL_FAMOUS_ETF_TICKERS : [...new Set(tickerArg.slice(10).toUpperCase().split(",").filter(Boolean))];
  const from = fromArg ? fromArg.slice(7) : "1980-01-01";
  const date = new Date(`${from}T00:00:00Z`);
  if (!tickers.length || tickers.some((ticker) => !ALL_FAMOUS_ETF_TICKERS.includes(ticker)) ||
      !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== from) {
    console.error("Ticker o data non validi.");
    process.exitCode = 1;
  } else {
    const db = openPriceArchive();
    let failed = 0;
    for (const ticker of tickers) {
      try {
        const result = await archivedChart(ticker, date, { db, refresh: true });
        console.log(`${ticker}: snapshot ${result.archive.id}, ${result.archive.fetchedAt}`);
      } catch (error) {
        failed += 1;
        console.error(`${ticker}: ${error.message}`);
      }
    }
    db.close();
    if (failed) {
      console.error(`Aggiornamento incompleto: ${failed} errori su ${tickers.length}.`);
      process.exitCode = 1;
    }
  }
}
