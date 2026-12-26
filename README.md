# ETF Performance Screener

ETF Performance Screener is a personal Next.js research dashboard for comparing ETFs with Yahoo Finance market data. It combines technical indicators, long-term risk context, seasonal analysis, profile-based status ratings, a local watchlist, and a relative market-rotation dashboard.

The application is for education and personal research. It is not investment advice, a brokerage service, or a source of certified fund-flow data.

## Main features

- Screens a curated ETF universe by ticker, name, category, AUM, TER, and per-column numeric or categorical filters.
- Sorts all available columns and lets users choose the visible table columns.
- Saves the watchlist and personal notes locally, with CSV/JSON import and export; the investment profile uses a technical browser cookie.
- Opens TradingView charts using exchange-aware links for supported Yahoo ticker suffixes.
- Provides a separate seasonality lab for future windows, exact periods and historical market regimes.
- Separates the screener, market overview, seasonality lab, and a financial-education page with an original quiz.
- Shows a plain-language market overview, optional watchlist alerts, and educational portfolio examples.
- Provides a simple/quant column view, explainable indicators, historical comparison, PAC projection, and contribution-based rebalancing.
- Offers a local-only questionnaire and declared-position review on the Portfolio page.

## Metrics

Market calculations use Yahoo Finance close when available, falling back to adjusted close. Returns and comparisons therefore do not necessarily include dividends and can differ from total-return charts.

The simple view includes available TER, listing currency, 52-week drawdown and a concise technical context. Seasonality is available on its dedicated page. Replication method, distribution policy, hedging and ETN classifications are not available in the existing feed. The known-leveraged exclusion uses catalog categories only and can miss instruments. Example filter presets are transparent screening criteria, not personalized recommendations.

The table renders 50 results per page by default to keep interactions responsive; page size can be changed or set to all. Filters and sorting operate on the full matching set, not just the current page. The filtered set can be passed to the seasonality page.
Catalog categories have localized, human-readable labels; underlying category keys and previously saved filter selections remain unchanged. The categories are overlapping catalog labels rather than verified fund classifications.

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

The data-status panel shows request times, failed tickers, and the latest session and retrieval time when available. A failed request does not prove a delisting. The seasonality page can analyze the local watchlist on request.

## Portfolio tools

The **Portfolio** page keeps questionnaire answers and entered positions in page memory only; it does not persist them or send them to the server. It illustrates 20/80, 60/40, or 80/20 equity/bond examples using the transparent rules shown on the page, or withholds an example for a short horizon or missing/uncertain emergency reserve. These arbitrary examples are not suitability assessments, recommended allocations, loss estimates, or investment advice; age, income and experience are discussion points, not inputs to the example rule.

The position review accepts ticker or checksum-valid ISIN, user-entered current values in a single currency, and user-declared exposure. It reports weights and simple concentration checks, but cannot verify holdings, actual overlap, suitability, or the best ETF. Only three share-class ISINs (VWCE, AGGH and EIMI) are recognized locally; shown `.MI` symbols are example listings, not proof of the user's listing. Other valid ISINs remain unidentified and are clearly marked. The three fund examples are educational, not recommendations; verify current fund documentation and listing.

Historical comparison retrieves up to 20 years of available daily prices for 2–4 catalog tickers and compares common dates only. Values use listing currencies without conversion; drawdowns and monthly returns are calculated on the common sample. TER estimates use a hypothetical 10,000 initial investment, zero gross return and constant fees and should not be added to actual historical returns.

The PAC tool uses a user-specified constant annual return and end-of-month contributions; it excludes seasonality, inflation, taxes and costs. Rebalancing distributes new contributions across underweight positions in proportion to their shortfalls, without selling, and states when exact targets are unattainable. All results are illustrative, not investment advice.

## Market overview and watchlist alerts

The **Markets** page loads only its illustrative ETFs and the local watchlist, rather than the entire catalog. Examples are VT (global equities), SPY (US large caps), VGK (developed Europe), VPL (developed Pacific including Australia), BND (US bonds), IEAC.MI (euro-denominated investment-grade corporate bonds), GLD (gold), and DBC (commodities). VT overlaps the regional equity examples; euro corporate bonds are not a proxy for all European bonds. They are examples, not comprehensive measures or investment recommendations.

The period selector changes the return shown on each card as well as the ranking: one week is approximately five sessions, three months approximately 60 sessions, and one month approximately one calendar month. Returns are shown in listing currencies, without conversion; summaries and relative labels exclude ETFs with a different or missing currency or a different latest session from VT. Relative labels use a one-percentage-point threshold. Quotes can be delayed, stale, incomplete, or unavailable.

Optional in-app watchlist alerts on the Markets page use configurable thresholds for absolute daily return and reported annual TER. Settings are saved in browser local storage. Alerts are evaluated only using currently loaded data while the page is open; they are not live notifications, and missing quotes or metrics can prevent alerts. The educational allocation examples are illustrations, not recommendations.

## Financial education

The **Learn** page contains short original lessons on investing, diversification, inflation, rates, debt, cycles and costs, followed by a ten-question quiz with explanations. Quiz answers are kept only in the current page state and are not saved or sent to external services. The page links to Ray Dalio's public channel for further exploration; the lessons and quiz are original and not official channel content.

## Relative strength and rotation

The Relative Strength dialog ranks returns, not actual subscriptions, redemptions, or transfers between funds. Yahoo Finance does not provide certified ETF net-flow or investor-transfer data. Neither returns nor trading volume establish the direction of capital flows.

It shows:

- ETF strength and weakness rankings by actual approximately one-month observation dates, return, category, and RVOL.
- Categories ranked by average return for the selected period, average RVOL, average score, and number of ETFs.

## Seasonality and Bull/Bear context

Open **Future seasonality** or click a ticker. Analyze the watchlist, selected catalog tickers, the complete catalog, or the full filtered screener selection. An exact analysis evaluates the chosen future dates; search considers windows wholly inside a 5–93 day range, with durations from 5 to 60 calendar days in 5-day steps. Search returns at most the five highest-ranking windows per ticker. SHV and BIL are shown separately as short-term Treasury references over the full requested period, without the search thresholds; their prices and distributions can distort comparisons. Catalog scans issue many Yahoo requests, with three browser workers; progress, failures, benchmark errors and cancellation are visible. Cancellation stops scheduling, but already-started server requests may finish.

The lab compares 10, 15, 20 and 30 historical start years, counting back from the selected training cutoff (default 2015). Selection, filters, score and ranking use windows completed by December 31 of that year only; crossing windows that end later are excluded. History must also extend to the beginning of the horizon, independently of configurable coverage (default 80%, minimum 50%); at least five samples must match the selected filters. A fund with only 16 years of history cannot qualify for a 20-year horizon even at 80% coverage. Entry is the first available session on or after the target start; exit is the last on or before the target end, each at most seven days away. February 29 samples are skipped in non-leap years. Future dates are indicative, not guaranteed trading sessions. Insufficient periods are marked, never extrapolated. The success score is the minimum win rate among sufficient horizons only. Search applies the selected minimum score (default 60%); exact analysis displays insufficient periods when no average-return threshold is set.

The optional minimum average return applies to both search and exact periods. After the selected regime and trend filters, the non-annualized mean return must meet the threshold in every sufficient horizon; a window with no sufficient horizon is excluded. Negative thresholds are allowed. Leave the field blank to disable the filter. Search applies it before ranking and the five-result limit, and the qualifying-window count reflects the filter.

For each historical window, SPY on the ETF entry date (or the latest preceding SPY session within seven days) defines `Bull` when close is at or above its 200-session SMA, and `Bear` otherwise. This is not a classification of the entire calendar year. Benchmark data or the first 200 sessions may be missing; such samples have an unknown regime and are excluded from bull/bear filters, but remain in all-regime results. An optional ETF trend filter combines with the regime: it compares the entry close with the close 20 sessions earlier (positive or flat/negative), provided the two are no more than 45 calendar days apart. Missing trend data are excluded when filtering; the entry close is only known at the end of that session. Coverage still counts all available windows, while at least five observations must match all selected filters.

Each horizon displays the mean return and sample count for the selected filters, even when coverage is insufficient. Details also show the median, best and worst return and population standard deviation of historical window returns (dispersion, not annualized volatility). Bull/bear breakdowns, the year-by-year table and charts include all available observations regardless of filters. The overlaid chart normalizes each year to its actual entry close and aligns observations by calendar days from the scheduled start; missing sessions are connected, not estimated. Select a year below the chart to highlight its curve, and select it again to return to the full overview. Names depend on Yahoo chart metadata; category labels come from the overlapping catalog and are not verified fund classifications. Daily/monthly analysis, shared days and active windows remain accessible from the result detail and use the separate legacy engine's 10/15/20-year calculations.

The lab uses only Yahoo Finance adjusted closes for ETF and SPY, excluding and reporting quotes without a valid adjusted close; it never substitutes ordinary close. Adjustments depend on Yahoo data quality. Costs and taxes are not included. Other app features and the separate daily/monthly engine retain their own price conventions. The available history and fetch time are shown; dates and classifications use UTC calendar days.

The transparent heuristic ranking uses the minimum across sufficient horizons: 40% win rate, 25% median mapped from -5% to +5%, 20% worst return mapped from -10% to 0%, and 15% sample count capped at 20; mapped components are clamped to 0–100. The top card and timeline summarize selected windows, not a forecast. The timeline labels the start and end of each merged zone and can expand to show the individual windows; overlapping or consecutive windows form a zone. The cutoff and all choices must be fixed before inspecting subsequent years; repeatedly changing them invalidates out-of-sample independence. Subsequent completed windows are summarized separately, and fewer than five matching samples means validation unavailable; even five is weak. The descriptive traffic light is red for training or holdout win rate below 50% or negative median; green only with at least 60% wins and positive medians in both samples, 10 holdout cases, positive advantage over at least five comparable years and 70% stability over at least 24 variants; otherwise yellow. It is not a probability or a test of statistical significance.

The timeline paginates instruments and the detailed results paginate windows, independently, in batches of 50 or 100 or in a scrollable all-results view. The Excel export is generated locally and includes all loaded results regardless of page: analysis parameters, requested instrument status and errors, references, window statistics, horizon and bull/bear statistics, training and validation observations, and available chart points. Rows contain tickers and window dates to relate sheets. Columns use the API field names, percentages use a 0–100 scale, and missing values are blank. Search still returns at most five windows per instrument; discarded windows, raw price history and the separate on-demand daily/monthly analysis are not exported. A cancelled analysis is identified as partial and lists instruments not completed. Large exports may require substantial browser memory; sheets are split rather than truncated at Excel's row limit.

Stability evaluates entry and exit offsets of ±3 calendar days (48 alternatives), counting evaluable variants whose minimum success remains within 10 percentage points and meets the selected thresholds. The ordinary-period comparison takes equal-weighted yearly averages of all valid overlapping windows of the same duration contained within each matched training year, using the same regime and trend filters and the longest sufficient horizon. Its difference in success rates is descriptive, not a permutation test. Current SPY regime and ETF 20-session trend are compared with similar training observations and show their dates and sample count. Walk-forward, confidence intervals, transaction costs and permutation testing are not implemented. Overlapping windows, data quality and repeated research choices can overstate patterns; none is a forecast or investment advice.

## Project structure

- `app/page.js`: main screener UI, filters, dialogs, profiles, watchlist, and rotation dashboard.
- `app/market/page.js`: market overview and watchlist data loading.
- `app/market-overview.js`: market cards and configurable in-app watchlist alerts.
- `app/education/page.js`: financial lessons and quiz.
- `app/navigation.js`: navigation between application sections.
- `app/portfolio-tools.js`: comparison and hypothetical portfolio simulations.
- `app/portfolio/page.js`: local questionnaire and user-declared position review.
- `app/watchlist-manager.js`: local notes and watchlist import/export.
- `app/api/etfs/route.js`: Yahoo data aggregation, return, trend, score, risk, and long-term metric payload.
- `app/api/seasonality/route.js`: seasonality endpoint and SPY benchmark retrieval.
- `app/api/seasonality-research/route.js`: future-window analysis using Yahoo prices and a cached SPY benchmark.
- `app/api/history/route.js`: cached price history for comparisons.
- `app/future-seasonality/page.js`: future seasonality view.
- `lib/etfs.js`: categorized ETF ticker catalog, including additional liquid global tickers.
- `lib/category-labels.js`: localized category labels without changing catalog keys.
- `lib/etf-selection.js`: validation of explicit catalog ticker requests.
- `lib/education.js`: original bilingual lessons, quiz and answer grading.
- `lib/market-overview.js`: market comparison and watchlist alert calculations.
- `lib/portfolio-configurator.js`: illustrative scenario rules, ISIN validation, and declared position weights.
- `lib/technical-metrics.js`: SMA200 distance, ATH drawdown, range position, and SMA cross calculations.
- `lib/investment-status.js`: profile-based status engine.
- `lib/seasonality.js`: seasonal statistics and Bull/Bear sample separation.
- `lib/seasonality-research.js`: future-window backtesting, coverage and entry-date regime calculations.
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