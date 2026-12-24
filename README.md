# ETF Performance Screener

ETF Performance Screener is a personal Next.js research dashboard for comparing ETFs with Yahoo Finance market data. It combines technical indicators, long-term risk context, seasonal analysis, profile-based status ratings, a local watchlist, and a relative market-rotation dashboard.

The application is for education and personal research. It is not investment advice, a brokerage service, or a source of certified fund-flow data.

## Main features

- Screens a curated ETF universe by ticker, name, category, AUM, TER, seasonal success rate, and per-column numeric or categorical filters.
- Sorts all available columns and lets users choose the visible table columns.
- Saves the watchlist and personal notes locally, with CSV/JSON import and export; the investment profile uses a technical browser cookie.
- Opens TradingView charts using exchange-aware links for supported Yahoo ticker suffixes.
- Provides a future-seasonality page for active or upcoming favorable seasonal windows.
- Shows a plain-language market overview, optional watchlist alerts, and educational portfolio examples.
- Provides a simple/quant column view, explainable indicators, historical comparison, PAC projection, and contribution-based rebalancing.

## Metrics

Market calculations use Yahoo Finance close when available, falling back to adjusted close. Returns and comparisons therefore do not necessarily include dividends and can differ from total-return charts.

The simple view includes available TER, listing currency, 52-week drawdown, seasonal window and a concise technical context. Replication method, distribution policy, hedging and ETN classifications are not available in the existing feed. The known-leveraged exclusion uses catalog categories only and can miss instruments. Example filter presets are transparent screening criteria, not personalized recommendations.

The table renders 50 results per page by default to keep interactions responsive; page size can be changed or set to all. Filters, sorting and seasonal scans still operate on the full matching set, not just the current page.

### Short and medium term

- `RSI 14`: simple-average RSI over 14 sessions.
- `Positive 10D` and `Positive 20D`: number of positive closes in the recent window.
- `Streak 20D`: current consecutive run of positive sessions.
- `Dist SMA20`: $((Price / SMA20) - 1) * 100$.
- `RVOL`: current volume divided by average 20-session volume.
- `Vol 20D`: annualized standard deviation of 20 daily returns.
- `1D`, `3D`, `1W`, `1M`, `1Y`, `3Y`, `5Y`, `10Y`: cumulative adjusted-close returns.

### Long-term structure and risk

- `Dist SMA200`: $((Price / SMA200) - 1) * 100$, the price distance from the 200-session simple moving average.
- `Cross SMA50/200`: Golden regime when $SMA50 > SMA200$, Death regime when $SMA50 < SMA200$. An asterisk marks a cross detected in the latest five trading sessions.
- `DD da ATH`: $((CurrentPrice / AvailableATH) - 1) * 100$, the current decline from the highest available adjusted-close price.
- `Posizione 52W`: $((Price - Low52W) / (High52W - Low52W)) * 100$ over roughly 252 sessions.
- `52W High`: distance from the 52-week high.
- `Max DD 52W`: worst peak-to-trough drawdown observed inside the last 52 weeks.
- `AUM`: assets under management reported by the provider when available.

Click a column label for its short description. `Visiona metriche` opens formula, purpose, and example cards for every metric.

## Trend, Score, and Status dialogs

The Trend badge opens a row-specific dialog. It lists price, SMA20, SMA50, and SMA200 and evaluates the exact rules:

- Strong: $Price > SMA20 > SMA50 > SMA200$
- Weak: $Price \le SMA20$, $Price \le SMA50$, and $SMA20 \le SMA50$
- Neutral: every other combination

The Score badge opens a row-specific scorecard. It shows each backend component and its contribution: price/SMA20, SMA alignment, RSI, positive sessions, RVOL, volatility, SMA20 distance, and fund-quality points. Score is capped at 100 and does not include seasonality.

The Status badge opens a detailed rating dialog. It shows the active profile, score thresholds, actual metric values, each profile rule, contribution, SMA50/200 regime, last cross date, and recent-cross warning.

## Term profiles

The `Term` button controls how `Strong Buy`, `Buy`, `Hold`, and `Sell` are calculated.

- `Long term` uses Dist SMA200, SMA50/200 regime, drawdown from ATH, 52-week range position, 1-year return, and fund quality.
- `Short term` uses trend, RSI, positive 20-day sessions, Dist SMA20, RVOL, 20-day volatility, and 1-month return.
- `Custom` lets the user choose from all supported trend, momentum, risk, return, and long-term inputs.

The normalized status score maps to Strong Buy at $\ge 75$, Buy at $\ge 55$, Hold at $\ge 35$, and Sell below 35.

## Watchlist

Use the star beside a ticker to add or remove it from the watchlist. The `Solo watchlist` control in the filters panel shows only saved ETFs. The watchlist is saved in browser local storage, migrating the previous `etf_watchlist` cookie on first use. Notes are also local. CSV/JSON import merges catalog tickers and replaces notes for imported tickers; exports contain the notes, so handle them as personal files.

The data-status panel shows request times, failed tickers, and the latest session and retrieval time when available. A failed request does not prove a delisting. Watchlist seasonality is calculated on request; the existing engine reports active favorable windows only, not upcoming or unfavorable windows.

## Portfolio tools

Historical comparison retrieves up to 20 years of available daily prices for 2–4 catalog tickers and compares common dates only. Values use listing currencies without conversion; drawdowns and monthly returns are calculated on the common sample. TER estimates use a hypothetical 10,000 initial investment, zero gross return and constant fees and should not be added to actual historical returns.

The PAC tool uses a user-specified constant annual return and end-of-month contributions; it excludes seasonality, inflation, taxes and costs. Rebalancing distributes new contributions across underweight positions in proportion to their shortfalls, without selling, and states when exact targets are unattainable. All results are illustrative, not investment advice.

## Market overview and watchlist alerts

The overview compares four illustrative US-listed ETFs: VT (global equities), BND (US bonds), GLD (gold), and DBC (commodities). These are examples rather than comprehensive measures of their asset classes. One-week, one-month, and approximately 60-session returns and relative volume are shown in each ETF's listing currency. The summary compares only ETFs with valid returns and the same latest session date as VT. Relative labels compare the selected return with VT, using a one-percentage-point threshold. Check the displayed dates: quotes can be delayed, stale, incomplete, or unavailable.

Optional in-app watchlist alerts use configurable thresholds for absolute daily return and reported annual TER. Settings are saved in browser local storage. Alerts are evaluated only using currently loaded data while the page is open; they are not live notifications, and missing quotes or metrics can prevent alerts. The educational allocation examples are illustrations, not recommendations.

## Relative strength and rotation

The Relative Strength dialog ranks returns, not actual subscriptions, redemptions, or transfers between funds. Yahoo Finance does not provide certified ETF net-flow or investor-transfer data. Neither returns nor trading volume establish the direction of capital flows.

It shows:

- ETF strength and weakness rankings by actual approximately one-month observation dates, return, category, and RVOL.
- Categories ranked by average return for the selected period, average RVOL, average score, and number of ETFs.

## Seasonality and Bull/Bear context

The seasonal engine examines daily and monthly ETF returns across 10, 15, and 20 years where available. It identifies favorable windows containing the current date using positive average return and a configurable minimum success rate. Tables show median, worst observation and year, positive rate and sample count. Windows are selected from the same historical data, so results can be overstated and are not forecasts.

Historical daily and monthly samples are additionally classified with SPY:

- `Bull`: SPY close is at or above its SMA200 on that sample date.
- `Bear`: SPY close is below its SMA200 on that sample date.

The seasonality dialog displays the current SPY regime and Bull/Bear averages and sample counts. These classifications provide context for the market environment; they do not predict outcomes and are not universal across every asset class.

## Project structure

- `app/page.js`: main screener UI, filters, dialogs, profiles, watchlist, and rotation dashboard.
- `app/market-overview.js`: educational overview and configurable in-app watchlist alerts.
- `app/portfolio-tools.js`: comparison and hypothetical portfolio simulations.
- `app/watchlist-manager.js`: local notes and watchlist import/export.
- `app/api/etfs/route.js`: Yahoo data aggregation, return, trend, score, risk, and long-term metric payload.
- `app/api/seasonality/route.js`: seasonality endpoint and SPY benchmark retrieval.
- `app/api/history/route.js`: cached price history for comparisons.
- `app/future-seasonality/page.js`: future seasonality view.
- `lib/etfs.js`: categorized ETF ticker catalog, including additional liquid global tickers.
- `lib/market-overview.js`: market comparison and watchlist alert calculations.
- `lib/technical-metrics.js`: SMA200 distance, ATH drawdown, range position, and SMA cross calculations.
- `lib/investment-status.js`: profile-based status engine.
- `lib/seasonality.js`: seasonal statistics and Bull/Bear sample separation.
- `lib/visible-columns.js`: visible-column preference migration.

## Setup

Requires Node.js 22 or later.

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

For a production build:

```bash
npm run build
npm run start
```

## Verification

```bash
node --test lib/*.test.js
npm run build
npm run verify
```

## Disclaimer

All metrics, ratings, seasonal windows, and rotation signals are informational. Past performance, technical signals, historical seasonal behavior, and relative strength do not guarantee future results. Review fund documentation, trading costs, currency exposure, liquidity, tax treatment, and personal risk tolerance before acting.

## License

This project is licensed for personal, educational, and hobby use only. Commercial use, resale, monetized deployment, and commercial integration require written permission. See [LICENSE](LICENSE).