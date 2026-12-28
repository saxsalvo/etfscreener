# ETF Performance Screener

ETF Performance Screener is a personal Next.js research dashboard for comparing ETFs with Yahoo Finance market data. It combines technical indicators, long-term risk context, seasonal analysis, a local watchlist, and a relative market-rotation dashboard.

The application is for education and personal research. It is not investment advice, a brokerage service, or a source of certified fund-flow data.

## Main features

- Screens a curated ETF universe by ticker, name, category, AUM, TER, and per-column numeric or categorical filters.
- Sorts all available columns and lets users choose the visible table columns.
- Saves the watchlist and personal notes locally, with CSV/JSON import and export.
- Opens TradingView charts using exchange-aware links for supported Yahoo ticker suffixes.
- Provides a separate seasonality lab for future windows, exact periods and historical market regimes.
- Separates the screener, market overview, seasonality lab, and a financial-education page with an original quiz.
- Shows a plain-language market overview, optional watchlist alerts, and educational portfolio examples.
- Provides simple/expert views, explainable indicators, historical comparison, PAC projection, and contribution-based rebalancing.
- Offers a local-only questionnaire and declared-position review on the Portfolio page.

The Markets ranking and base-100 chart identify each example by its descriptive exposure as well as its ticker; chart selection colors match the plotted lines.

## Metrics

The screener's displayed price and technical indicators use Yahoo close when available, falling back to adjusted close. Its return columns use adjusted close only: if a required endpoint is missing, the return is unavailable, rather than replaced with an ordinary close or a different session. Yahoo adjustments are provider-dependent and can differ from a certified total-return series. The market overview, historical comparison and future-seasonality lab use adjusted closes as described below; the ledger uses ordinary closes with explicit distributions.

The default simple view shows name, indicative exposure, trend, one-year return, recent volatility and annual cost (including the illustrative cost on EUR 10,000). Expert view exposes technical columns. Instruments are ranked within separate equity, bond, physical-gold, cash/very-short-bond, currency and other groups; classification is incomplete, and unknown instruments appear under Other. The leveraged exclusion uses known catalog categories only. Replication, distribution, hedging and ETN classifications are not available in the feed.

Listings are grouped only by a checksum-valid provider ISIN or a small verified share-class mapping. A provider ISIN conflicting with a known mapping prevents grouping. Filters and search are applied to listings before grouping; the first matching listing supplies the displayed values, and alternative matching listings can be selected in the details. Prices, currencies and volume are never combined. Search or watchlist filtering can therefore leave a single listing visible.

The table uses TanStack Table for pagination and renders 50 results per page by default; page size can be changed or set to all. Existing filters and sorting operate on the full matching set before listing groups and pagination, not just the current page. Column filter choices reflect the selected asset group and the other active filters; selected values remain removable if they no longer match. While data are loading, choices only reflect listings loaded so far. The filtered set can be passed to the seasonality page.
Catalog categories have localized, human-readable labels; underlying category keys and previously saved filter selections remain unchanged. The categories are overlapping catalog labels rather than verified fund classifications.

The catalog uses `2B7A.DE` and `2B7C.DE` for the verified Xetra listings and `SPYM` for the former `SPLG`. `IRBO` was renamed to `ARTY`, and `SLY` was merged into `SPSM`; both current tickers are already in the catalog. See [iShares](https://www.ishares.com/ch/professionals/en/products/287109/ishares-s-p-500-industrials-sector-ucits-etf-iuis), [State Street](https://www.ssga.com/library-content/assets/pdf/apac/important-information/2025/us-etf-changes-jp-ja-20251031.pdf), and the [SEC](https://www.sec.gov/Archives/edgar/data/1100663/000119312524159938/d420147d497.htm). Previously saved watchlists and registrations are not migrated; removed ticker registrations cannot be checked through catalog-restricted APIs.

Confirmed retired listings removed from the catalog include `AMJ`, `BAL`, `BKSB`, `BKUS`, `EATV`, `EATZ`, `HDRO`, `INFR`, `JHMA`, `JHME`, `JHMF`, `JHMH`, `JHMI`, `JJCTF`, `JJG`, `NIB`, `NUSI`, `RJA`, `RJI`, and `RJN`. Sources include [John Hancock](https://www.prnewswire.com/news-releases/john-hancock-investment-management-announces-changes-to-its-etf-lineup-301631644.html), [Barclays ETN coverage](https://finance.yahoo.com/news/ipath-etn-redemptions-death-knell-211850770.html), [Franklin Templeton](https://www.franklintempleton.com/press-releases/news-room/2025/franklin-templeton-announces-plan-to-liquidate-clearbridge-sustainable-infrastructure-etf), and [NEOS](https://neosfunds.com/qqqh/). An unavailable Yahoo response alone does not establish that other tickers have ceased trading.

### Short and medium term

- `RSI 14`: simple-average RSI over 14 sessions.
- `Positive 10D` and `Positive 20D`: number of positive closes in the recent window.
- `Streak 20D`: current consecutive run of positive sessions.
- `Dist SMA20`: $((Price / SMA20) - 1) * 100$.
- `RVOL`: current volume divided by average 20-session volume.
- `Vol 20D`: annualized standard deviation of 20 daily returns.
- `1D`, `3D`, `1W`, `1M`, `1Y`, `3Y`, `5Y`, `10Y`: cumulative returns from available adjusted-close history, subject to Yahoo's adjustments.

### Long-term structure and risk

- `Dist SMA200`: $((Price / SMA200) - 1) * 100$, the price distance from the 200-session simple moving average.
- `Cross SMA50/200`: Golden regime when $SMA50 > SMA200$, Death regime when $SMA50 < SMA200$. An asterisk marks a cross detected in the latest five trading sessions.
- `DD da ATH`: $((CurrentPrice / AvailableATH) - 1) * 100$, the current decline from the highest available price under the technical-indicator convention above.
- `Posizione 52W`: $((Price - Low52W) / (High52W - Low52W)) * 100$ over roughly 252 sessions.
- `52W High`: distance from the 52-week high.
- `Max DD 52W`: worst peak-to-trough drawdown observed inside the last 52 weeks.
- `AUM`: assets under management reported by the provider when available.

Click a column label for its short description and a fund name for listing-specific details. Clicking a trend chip opens its price and moving averages first. Fund facts not supplied by Yahoo or a locally verified source remain unavailable rather than being inferred; the local iShares Physical Gold ETC mapping for EGLN.L and IGLN.L uses the [issuer's product information](https://www.ishares.com/uk/professionals/en/products/258441/), which should be checked for updates.

## Trend strength

The screener uses one descriptive indicator: 100 times the number of the 20-, 50- and 200-session moving averages below the current price, divided by three and rounded. Above all three is “positive”, at or below all three is “weak”, and other combinations are “neutral”. If any input is missing, the indicator is unavailable. Even very small changes can yield 100; it is not a measure of return, risk or future performance, and is not investment advice. The API's legacy score and status remain available for other consumers but are not displayed as screener ratings.

## Watchlist

Use a fund's details or the expert view star to add or remove its selected listing from the watchlist. The `Solo watchlist` control in the filters panel shows only saved listings. The watchlist is saved in browser local storage, migrating the previous `etf_watchlist` cookie on first use. Notes are also local. CSV/JSON import merges catalog tickers and replaces notes for imported tickers; exports contain the notes, so handle them as personal files.

The data-status panel shows request times, failed tickers, and the latest session and retrieval time when available. A failed request does not prove a delisting. The seasonality page can analyze the local watchlist on request.

Screener and Markets share successful quote rows in browser local storage for up to 10 minutes from their retrieval time. On load they reuse fresh rows and request only missing or expired tickers; failures are not cached. Explicit refresh bypasses and replaces the local cache. Other server-side archive updates may not appear until the cached row expires or is refreshed. The quote cache is not included in the local backup.

The watchlist manager also provides a local JSON backup of the watchlist, all notes, registered windows and market rankings, saved position and ledger drafts, simulations and market-alert settings. Import validates the complete file and asks before replacing those items. Older backups without the ranking registry preserve the existing registry; current backups can replace or clear it. It attempts to restore previous values if a write fails and reports any incomplete rollback. The backup excludes questionnaire answers, unsaved page state, visual preferences and the server-side price archive. It can contain sensitive financial information: protect the file.

## Portfolio tools

The **Portfolio** page keeps questionnaire answers and entered positions in page memory and does not send them to the server. Positions can optionally be saved as an explicit browser-local draft and restored manually; questionnaire answers are not saved. Drafts are readable by anyone with access to that browser. Unsaved changes trigger a navigation warning where the browser permits it. The page illustrates 20/80, 60/40, or 80/20 equity/bond examples using the transparent rules shown on the page, or withholds an example for a short horizon or missing/uncertain emergency reserve. These arbitrary examples are not suitability assessments, recommended allocations, loss estimates, or investment advice; age, income and experience are discussion points, not inputs to the example rule.

The position review accepts ticker or checksum-valid ISIN, user-entered current values in a single currency, and user-declared exposure. A local, partial ticker/name snapshot and a small set of share-class ISINs provide editable suggestions; neither the snapshot nor its inferred categories are verified in real time. Other valid ISINs can be entered manually. It compares all declared classes (including unknown/mixed) with an available illustrative example, reports concentration, and calculates weighted TER only on positions with a declared TER, showing the coverage. Declared main currencies are not a breakdown of underlying currency exposure. The tool cannot verify holdings, actual overlap, suitability, or the best ETF. Verify current fund documentation and listings.

Positions can optionally be exported to a local CSV and imported back after full validation; importing replaces the current positions after confirmation. The file contains positions and values, so the user must protect and remove it as appropriate. Questionnaire answers are not included. Spreadsheet formula-like cells are escaped on export. CSV import is limited to 30 positions and 100 KB.

The separate ledger records external cash flows, purchases and sales, distributions, fees, taxes and same-currency internal cash transfers across accounts. It stays in page memory unless explicitly saved as a browser-local draft or exported as JSON/CSV; drafts require manual restoration and unsubmitted form fields are not included. Anyone with access to the browser or exported file can read the financial data. On explicit request, only its ticker symbols are sent to the server and Yahoo for catalog histories; account names, quantities and cash flows remain local. The server downloads public ECB reference rates. Monthly values and annualized money-weighted XIRR are in EUR, using closing prices, explicit distributions and historical ECB rates, not actual execution FX rates. Cumulative time-weighted return assumes external flows occur at the start of each day; the optional SPY ETF comparison uses adjusted close and historical EUR conversion, with actual matched dates shown.

Splits with a Yahoo numerator and denominator are applied to quantities; historical nominal prices are reconstructed assuming Yahoo closes are already split-adjusted. Missing or ambiguous ratios block the calculation; Yahoo is not an independent verification, and users must reconcile events and fractional shares with their broker. Other corporate actions, currency conversion trades and security transfers are unsupported. Missing/stale data, insufficient cash or holdings, currency mismatches and incomplete histories can prevent or invalidate results. Custom target differences are descriptive, not trade recommendations. Broker PDFs are not yet supported.

Historical comparison retrieves up to 20 years of available daily prices for 2–4 catalog tickers and compares common dates only. Choose listing currencies or EUR; EUR conversion uses the ECB reference rate at each common date, with at most seven days' fallback, including conversion of GBp to GBP. Missing currency or exchange rates stop the converted comparison. Drawdowns and monthly returns are calculated on the common sample. TER estimates use a hypothetical 10,000 initial investment, zero gross return and constant fees and should not be added to actual historical returns.

The PAC tool uses a user-specified constant annual return and end-of-month contributions; it excludes seasonality, inflation, taxes and costs. Rebalancing distributes new contributions across underweight positions in proportion to their shortfalls, without selling, and states when exact targets are unattainable. All results are illustrative, not investment advice.

## Market overview and watchlist alerts

The **Markets** page loads only its illustrative ETFs and the local watchlist, rather than the entire catalog. Examples are VT (global equities), SPY (US large caps), VGK (developed Europe), VPL (developed Pacific including Australia), BND (US bonds), IEAC.MI (euro-denominated investment-grade corporate bonds), GLD (gold), and DBC (commodities). VT overlaps the regional equity examples; euro corporate bonds are not a proxy for all European bonds. They are examples, not comprehensive measures or investment recommendations.

The market ranking uses Yahoo adjusted closes and ECB reference exchange rates, converted to the chosen EUR or USD base, on the latest session common to all eight examples. Exchange rates are required only for common sessions used by the displayed returns, chart and indicators; older or non-common archived prices do not block the comparison. Missing adjusted prices or required exchange rates are not substituted. Week uses five common sessions; month, quarter and year use calendar dates; year-to-date starts at the last common close of the previous year. Volatility, one-year high and 200-session average use common sessions; relative volume instead uses each instrument's latest available session. The normalized chart and risk statistics are illustrative and omit trading costs and taxes. Relative labels use a one-percentage-point threshold. Quotes can be delayed, stale, incomplete, or unavailable.

Optional in-app watchlist alerts use a configurable threshold for absolute daily return; TER is a separate watchlist filter, not an alert. Alert settings are saved in browser local storage. Alerts are evaluated only using currently loaded data while the page is open; they are not live notifications, and missing quotes can prevent alerts. The educational allocation examples are illustrations, not recommendations.

## Financial education

The **Learn** page organizes original bilingual lessons into nine topics, including dedicated ETF sections on index composition, active and passive management, replication, accumulating and distributing classes, TER, liquidity, currency risk and fund documentation. Other topics cover investing, diversification, inflation, bonds, behavior and interpreting data. Each topic has its own quiz; a full quiz combines all questions. Feedback shows the selected and correct answers with an explanation, and the final review can retry missed questions. Switching quizzes starts a new attempt. Answers and scores remain in page state and are not saved or sent to external services. A local quick guide provides a few predefined, sourced answers; it is not generative AI and does not access the portfolio or recommend funds. The material is educational, not investment or tax advice. The page links to Ray Dalio's public channel for further exploration; the lessons and quizzes are original and not official channel content.

Shared Card, Button and Table components adapted from the shadcn/studio AdminCN template are used across the application. Their prefixed Tailwind utilities omit Preflight. The template's MIT notice is included in [licenses/admincn-MIT.txt](licenses/admincn-MIT.txt); the complete demo and its global theme are not installed.

## Relative strength and rotation

The Relative Strength dialog ranks returns, not actual subscriptions, redemptions, or transfers between funds. Yahoo Finance does not provide certified ETF net-flow or investor-transfer data. Neither returns nor trading volume establish the direction of capital flows.

It shows:

- ETF strength and weakness rankings by actual approximately one-month observation dates, return, category, and RVOL.
- Categories ranked by average return for the selected period, with average RVOL and number of ETFs.

## Seasonality and Bull/Bear context

Open **Future seasonality** or click a ticker. Analyze the watchlist, selected catalog tickers, the complete catalog, or the filtered screener selection. Search evaluates windows wholly inside a 5–93 day range, with durations of 5–60 calendar days in 5-day steps; exact mode evaluates the selected dates. SHV and BIL remain separate short-term Treasury references outside the ranking. Catalog scans make many Yahoo requests, including optional fund metadata; progress, errors and cancellation are visible. Cancellation stops scheduling, but already-started server requests may finish.

Candidate selection uses only windows completed before the latest five complete calendar years. For example, in 2026 selection ends in 2020 and the unfiltered outcomes for 2021–2025 are displayed separately. Quality exclusions, admission, scoring, zone representatives and seasonal ranking use selection data only. Windows are assigned to periods by actual exit year. The five-year outcomes are not independent if already inspected and used to change the algorithm, parameters or subsequent choices; rerun research cannot make an already-seen holdout blind.

Selection horizons are 10/15/20/30 years and are anchored to scheduled start years; a cross-year horizon can contain one fewer completed observation. Coverage defaults to 80%, each sufficient horizon needs full history span and five filter-matching cases, and missing horizons are explicitly shown as not verifiable. The optional minimum average return applies to every sufficient horizon. Entry is the first available session on or after the target date and exit the last on or before it, each within seven days; February 29 is skipped in non-leap years. Admission requires at least five training cases, ≥60% positive returns, positive median, positive average per-session advantage in at least five matched years and ≥70% stability over at least 24 variants. Ranking is by the training score, then training worst return. The 0–100 score is `0.4 × minimum success + 0.25 × clamp(50 + 10 × minimum median) + 0.2 × clamp(100 + 10 × worst return) + 0.15 × clamp(5 × minimum sample count)`, with each clamp bounded to 0–100 and minima taken across sufficient horizons. This is a heuristic, not a probability.

The comparison uses each selected window's mean daily log return and the mean of daily log returns in the non-overlapping rest of the same complete calendar year; cross-year windows use both calendar years. Annual pairs are equally weighted, and advantage is their difference in percentage points per trading session. The estimated round-trip cost applies once to the window, not to the non-traded remainder. Years with missing adjusted quotes, gaps over seven days or insufficient beginning/end coverage are not comparable. At least five matched years are required; the comparison is descriptive and is not a statistical test.

An on-demand permutation test runs in a browser worker for one ETF. It independently circularly rotates each calendar year's daily log returns, reconstructs prices, repeats the same selection including quality, thresholds, baseline and stability, and records the maximum admitted training score. Its p-value is `(1 + number of simulated maxima >= observed maximum) / (1 + 1000)`; a simulation with no admitted candidate has no maximum. A missing adjusted price or a gap over seven days blocks the test rather than fabricating a series. The test addresses window selection within the specified range for one ETF, not selection across ETFs, ranges, parameters or repeated experiments; its interpretation also depends on the circular-shift null. Shifts preserve much local dependence but disrupt calendar volatility seasonality and relationships with SPY. Results already used to tune the method are not independent, and the p-value is not the probability of future success. The test is available only when an ETF has an admitted candidate, so browsing only such ETFs is itself a selection. The calculation can be slow and can be cancelled.

After a completed analysis, **Combined ranking** is a descriptive market ordering, one row per selected ETF, independent of seasonal windows, admission and scores. The score is `(25 × relative strength + 15 × trend + 15 × risk) / 55`: approximately 45.45%, 27.27% and 27.27%, respectively. Relative strength is `clamp(50 + 2.5 × excess return, 0, 100)`, using the difference in percentage points over the latest 63 common sessions. Trend is the existing share of 20-, 50- and 200-session moving averages below the price. Risk is the mean of `clamp(100 − 2 × annualized volatility, 0, 100)` and `clamp(100 + 2 × maximum drawdown, 0, 100)`, using 20 closes and 252 closes respectively. Volatility uses the population standard deviation of the 19 daily returns, annualized by √252; drawdown is expressed as a non-positive percentage. **Predictive power has not been demonstrated**: the score is not a probability, forecast or investment recommendation. The seasonality laboratory remains historical exploration, not proof of future performance.

The combined ranking retrieves current archived histories independently of whether seasonal processing succeeded, and an archived benchmark: VT for recognized equities, BND for recognized bonds and GLD for recognized physical gold. These are broad examples, not identical exposures. Unclassified, leveraged/inverse, currency, cash and other ambiguous instruments have no assigned benchmark and are explicitly excluded. Calculations use adjusted closes converted to EUR with ECB rates on each price date or the previous available rate within seven days; 252 valid instrument closes and 64 common dates are required. The snapshot acquisition dates and common latest session must be no more than seven calendar days old, and needed missing prices or exchange rates are not substituted. If archives are stale, update the affected instruments and benchmarks with `npm run prices:update` as described below, then rerun the analysis. The common session, benchmark and both archive IDs and timestamps are shown. RSI and relative volume use the instrument snapshot through the latest common session; TER uses seasonal Yahoo metadata when available. They are descriptive and not part of the score. Optional minimum-RSI and maximum-TER filters exclude missing values for the active filter. Rankings across different asset classes compare instruments with different risks; past volatility and drawdowns do not establish future risk.

Combined ranking is calculated after seasonal processing (including any automatic sensitivity checks), with at most three instruments loaded concurrently. The existing archived histories are reused when available; missing histories may trigger Yahoo requests, and ECB history is requested separately. Individual failures and excluded instruments are displayed; a cancelled analysis does not produce a combined ranking. The first nonempty completed ranking each UTC day is automatically saved before table filters as version `market-ranking-v1`, including the selected universe, ordered scores, components, source snapshots and exclusions. Later runs on the same UTC day do not overwrite it, even with a different universe. Registration needs browser local storage and the Web Locks API; failures are shown explicitly. It does not run when the page is closed. Browser data are editable and do not prove when a ranking was recorded: export and retain an external copy for a stronger audit trail.

The registry can check each saved ranking after its horizon. For each ETF, the entry is the first adjusted close after registration (within seven calendar days), and the exit is the last close within 30 calendar days of that entry. Entry and exit are converted to EUR at ECB rates; results exclude costs and taxes, and actual trading at a closing price is not guaranteed. A history snapshot acquired after the horizon, available adjusted prices and exchange rates are required. Pending or failed checks remain explicit, and existing outcomes are not overwritten. Different trading calendars can produce different entry and exit dates. Neither the registry nor its results demonstrate predictive ability. Combined scores and filters are not included in the seasonal Excel workbook.

`node strong-buy-backtest.mjs` runs a separate exploratory comparison of 11 fixed hypotheses, including momentum, volatility and seasonal historical outcomes, using `.data/prices.sqlite` and the local `/api/portfolio-rates` endpoint. It selects three candidates on 2009–2016, chooses one on 2017–2022, and reports 2023 onward without retuning. These periods have already been examined in previous research and the archive contains current, potentially revised prices for today's surviving funds: the final period is **not an independent blind test**. ETF eligibility uses only information before the decision month, including at least five past matching calendar months even for non-seasonal hypotheses, so comparisons are on a common history-qualified universe. Missing future outcomes exclude the whole month from evaluation and are reported, without replacing selected ETFs. Entry and exit use the first and last adjusted close of the target month, converted to EUR, assuming a 0.10% round-trip cost per ETF each month; execution, other costs and taxes are not guaranteed. ETFs and months are correlated, and a high hit rate alone does not establish profitability. The bootstrap groups by calendar year; a few years provide limited precision. If enough recent data are available near the end of a month, the script also shows an **exploratory provisional** order for the next month using incomplete current-month data. It can change before month-end, its earlier timing has not been validated by this backtest, and it is not a recommendation or a probability of success. `--demo` uses simulated prices; `--output=C:\path\new-file.json` optionally saves details and refuses to overwrite an existing file.

`node strong-buy-research.mjs` separately compares 12 additional fixed risk, trend and reversal hypotheses under the same universe, costs, monthly execution assumptions and time split. It selects three on 2009–2016, picks one on 2017–2022, and compares that choice with the unchanged 60-session low-volatility rule and 12-1 momentum from 2023 onward, including paired yearly differences. It also labels a separate ordering of all variants on the latter period as post-hoc, not a validation. It supports the same `--demo` and non-overwriting `--output=...` options. All periods have already been inspected, and adding hypotheses increases data-snooping risk: results are exploratory, not proof of predictive power. This script does not change the app ranking or its forward registry.

The separate **ETF research** page displays the post-hoc 75% low-volatility / 25% 12-1 momentum variant across the entire screener catalog, not the seasonality page's combined ranking. It reuses the backtest's feature and percentile formulas, but requires only 61 valid recent closes and the two monthly endpoints instead of the original 45-fund universe and five matching past months; its larger, mixed-asset universe and eligibility have not been validated by that backtest. Scores are relative to the ETFs actually available, not probabilities; exclusions and snapshot freshness are shown. The current-month view reconstructs the ordering using data before the month, not an authenticated historical registration. The next-month view uses the latest available closes before today, including early in the still-open month; its timing was not validated by the backtest. Results appear progressively as archived histories are checked; they can reorder while loading. Missing or stale snapshots are not downloaded automatically, but can be requested with the page's explicit refresh button, potentially triggering many provider requests. The page uses Yahoo adjusted prices and ECB rates.

All candidates passing the initial filters are assessed before this ranking. Overlapping or consecutive candidates for each ticker are merged into zones, and the best admitted candidate represents each zone; when none qualifies, the zone is listed as excluded with reasons. Zone boundaries span the merged candidates, **not** a single trade: displayed statistics apply only to the representative window. Explicit health/biotech/pharmaceutical and physical-gold theme groups preserve individual ETF statistics and do not claim measured correlation. The map shows admitted representative windows only; intensity reflects their relative ordering in the ranking, not a probability.

For each historical window, SPY on the ETF entry date (or the latest preceding SPY session within seven days) defines `Bull` when close is at or above its 200-session SMA, and `Bear` otherwise. This is not a classification of the entire calendar year. Benchmark data or the first 200 sessions may be missing; such samples have an unknown regime and are excluded from bull/bear filters, but remain in all-regime results. An optional ETF trend filter combines with the regime: it compares the entry close with the close 20 sessions earlier (positive or flat/negative), provided the two are no more than 45 calendar days apart. Missing trend data are excluded when filtering; the entry close is only known at the end of that session. Coverage still counts all available windows, while at least five observations must match all selected filters.

Each card shows the selection and unfiltered five-year verification separately. An annual seasonal chart can be loaded on demand from the original snapshot: it includes up to 30 complete selection years, without regime/trend filters or transaction costs. Each trading session's log return is assigned to its close, non-trading calendar days are zero, and February 29 is merged into March 1. Thin lines show individual compounded paths; the emphasized line compounds the cross-year mean daily log return. Optional detrending subtracts 1/365 of each year's annual log return from each calendar day. The representative window is shaded. Separately, window-specific paths normalize each year at entry and connect missing sessions without estimation. Category labels are indicative. Daily/monthly analysis uses the separate legacy engine.

For each displayed representative window, a year audit checks the years expected from the 30-year selection horizon and subsequent periods for missing observations, duplicates and incorrect assignment; exceptions are displayed, not silently counted as losses. The verification is unfiltered. Years excluded from selection by regime/trend, unknown classifications, invalid calendar dates, future periods, dates before a known fund inception and dates outside fetched history are identified separately. The strip shows the last 20 completed calendar years by actual exit year; a gray cell has no usable observation. Exact same-session SPY comparisons use only ETF/SPY pairs with adjusted closes on both ETF entry and exit dates. Averages and outperformance share use matched pairs only, in their respective trading currencies, without FX conversion; missing SPY quotes are not substituted.

The instrument funnel counts each requested ticker once at its furthest reached stage: error, invalid series, insufficient history, initial success, initial average return, comparison/advantage, stability, or admitted; SHV/BIL and unprocessed tickers are separate. A ticker can have multiple candidate windows, so the category describes its best progress, not the number of rejected windows. Cancelled or ongoing scans are partial.

The lab uses only Yahoo Finance adjusted closes for ETF and SPY, excluding and reporting quotes without a valid adjusted close; it never substitutes ordinary close. The separate daily/monthly engine also requires adjusted closes and rejects an ETF series with missing adjustments rather than silently bridging gaps. Adjustments depend on Yahoo data quality and the archive is not necessarily a point-in-time record of what was known at the historical cutoff. An optional estimated round-trip cost applies to every window and SPY comparison as `(1 + gross return) × (1 − total cost) − 1`; the non-traded rest-of-year baseline has no transaction cost. Taxes and currency conversion are excluded. The fund's TER is not subtracted again. The same cost is retained when a future window is registered and checked. The available history and archive acquisition time are shown; dates and classifications use UTC calendar days.

The optional annual walk-forward chooses a window from the available earlier history and checks the next exit year, without using that year's result for selection. Training begins at the later of 29 years before the initial cutoff or the year after the first available quote; its start then stays fixed while the end expands. At least ten expected years, the chosen coverage and five filtered cases are required. Search applies the initial win-rate and average-return thresholds, then sorts by the historical heuristic; it does not use the main ranking's rest-of-year comparison or stability admission. For a search range spanning New Year, training ends two years before the exit year so it precedes every possible entry; otherwise it ends the prior year. Entry-day regime and trend are only known at the close and may not be executable. Missing or filtered outcomes and years without a qualifying choice are shown; the cumulative return is unavailable if any year is missing. This is a retrospective, potentially already inspected simulation, not an independent prospective test. It can be slow, especially across the catalog; the workbook includes its annual results when requested.

Before seasonal calculations, the selection portion of each instrument series with at least 252 valid adjusted closes is excluded as invalid if it contains 20 consecutive identical closes, a daily change of at least ±50%, or at least 80% exactly zero 20-session returns. Shorter series are marked as insufficient for this check, not automatically valid. The heuristic can flag real events or illiquidity, and passing does not prove a series correct. Invalid data are separate from Yahoo errors and shown in the funnel and workbook. The catalog symbol formerly listed as `SGLN` is `SGLN.L` (London, GBp); Yahoo resolves `SGLN` to a different US company. Existing watchlists and registered windows are not migrated.

Stability evaluates entry and exit offsets of ±3 calendar days (48 alternatives), counting variants whose initial minimum win rate stays within 10 percentage points and meets initial thresholds. Current SPY regime and ETF trend are descriptive. Confidence intervals are not implemented.

Separately, range sensitivity repeats the entire candidate search and admission with both search bounds translated together by −3, −2, −1, +1, +2 and +3 calendar days. For each original admitted zone, the best ranked translated zone overlapping its original bounds is reported, including non-admission reasons and comparison statistics. A shifted interval may start on or before today: it is a sensitivity experiment, not an available trade. The displayed min/max advantage include all variants with an available advantage, even rejected variants. These results are informative and never affect the original ranking. For up to 20 admitted zones they run automatically after the scan, once per ticker; above 20 they run on request. They reuse the exact server-side price snapshot for up to two hours. An expired or unavailable snapshot (for example after a restart or on another server instance) requires rerunning the analysis; it is never silently replaced. Large searches can take substantial CPU time.

The map paginates instruments and results paginate theme groups, independently, in batches of 50/100 or an all-results scroll. Excel is generated locally and includes every **loaded representative zone** regardless of page, including excluded zones and cash references. The first sheet summarizes zones; other sheets include parameters, instrument status, data quality, statistics, observations, window paths, year audit, calculated range sensitivity and a column glossary. Completed permutation tests include their p-values and a sheet of simulated maxima, with a blank score when no candidate was admitted. Matched SPY returns are shown alongside available observations. Dates are Excel dates and percentage cells are formatted percentages. Other candidates, the annual mean chart and raw price history are not exported. Quotes without adjusted closes are listed by date; Yahoo failures are classified as temporary/retry or unverified, never asserted to prove a nonexistent ticker. Cancelled analyses are marked partial. Large exports require substantial browser memory and sheets split at Excel's row limit.

The export reports available Yahoo annual fund expenses, inception dates, the latest EUR/USD close and correlation with SPY over the last 252 common daily returns (in each instrument's trading currency). These metadata do not convert returns; adjusted fund returns already reflect fund expenses, and the optional trading cost is accounted for separately. Missing metadata remain blank and are reported in data quality. A small sourced mapping suggests CSSPX.MI as an indicative UCITS alternative for IVV, SPY and VOO because the benchmark is the S&P 500; costs, currency, distributions, domicile and taxation may differ. Other UCITS alternatives remain blank without a verified mapping. These suggestions are not investment recommendations. The sourced history-warning list is not exhaustive.

Register a representative future window before entry to store the chosen dates, universe, parameters and comparison locally; export the registration JSON and keep an external copy. Local storage is editable, can be erased and does not provide a trusted timestamp or a blind/immutable preregistration. On opening the page, completed unchecked windows are checked once, sequentially; manual checks and retries remain available. A snapshot acquired on or before the scheduled end cannot verify the result: update prices explicitly and retry. Successful checks persist their adjusted-price returns, actual sessions, snapshot and verification times in the browser; failed checks stay unverified and are shown. Totals count each registration separately, including duplicates; a zero return is not a success. Results include the registered estimated cost, or zero for old registrations without a cost, and exclude taxes. The registry cannot prove the recorded choice was made beforehand. Overlapping windows, missing data and repeated research choices can overstate patterns; none is a forecast or investment advice.

## Price archive and Neon

Set `DATABASE_URL` to a Neon PostgreSQL connection string in Vercel's **Production** environment and redeploy. The server uses the Neon HTTP driver and creates `etf_price_snapshots` on first use; the database role needs permission to create tables and to read and insert into that table. Schema or connection errors are reported rather than silently switching to local storage. Do not put credentials in the repository or send them in chat. `.env.example` lists the requested variables with empty values; copy them to `.env.local` for local development and fill in the values privately. Only `DATABASE_URL` is used by this archive; the other variables are not required.

Without `DATABASE_URL`, local development uses SQLite at `.data/prices.sqlite`, or the path specified by `ETF_PRICE_DB`. Vercel instead reports a configuration error when `DATABASE_URL` is missing; its filesystem cannot provide a reliable persistent SQLite archive. Switching databases does not migrate old snapshots: IDs belong to their original database. To preserve old local data, back up SQLite separately; stop the server cleanly before copying it or use SQLite's online backup facilities.

The archive stores compressed, immutable Yahoo chart snapshots. On first use, or when a longer period is needed, it downloads and stores history; otherwise it reuses the latest covering snapshot even if stale. Acquisition time, snapshot ID and last price session are distinct and shown in the relevant views. Metadata and some exchange-rate requests can still contact providers. Neon stores shared market histories and ticker symbols requested by users; it does not store portfolio accounts, quantities, transactions, browser notes or questionnaire answers. Database use, storage and Yahoo requests can incur provider limits or costs. The browser backup does not include this archive.

Refresh is explicit, for example through the Markets refresh button or:

```bash
npm run prices:update -- --tickers=SPY,QQQ
npm run prices:update -- --all --from=1980-01-01
```

The command loads `.env.local` if present, reports failures and exits nonzero on incomplete updates. A covering snapshot fetched on the same UTC day is reused, including when a refresh is requested. Concurrent server instances can still download the same ticker simultaneously; there is no distributed download lock. Large catalog updates can trigger provider limits; no scheduler is installed. There is no automatic retry or guarantee of availability. The history API can request a particular `archiveId`; research accepts `priceSnapshot` and `benchmarkSnapshot` IDs for the ETF and SPY. These preserve the stored price series, not the entire analysis environment: dates, external metadata and FX data, software versions and parameters can change. IDs are local to this database; the separate temporary sensitivity ID still expires after two hours.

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
- `app/api/seasonality-registration/route.js`: adjusted-price verification of a completed registered window.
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
- `lib/seasonality-export.js`: localized research workbook, data-quality sheets and column glossary.
- `lib/seasonality-notices.js`: sourced instrument-history warnings and indicative theme groups.
- `lib/visible-columns.js`: visible-column preference migration.

## Setup

Requires Node.js 22.13 or later with `node:sqlite` available. SQLite may be marked experimental by the Node.js version in use.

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

With a separately started local test server, set `TEST_BASE_URL` to its local URL and run `node --test scripts/integration.test.js`. The smoke tests use invalid API inputs and do not call Yahoo. To also exercise successful history and registration requests with synthetic prices, start the server with `ETF_PRICE_DB` set to a new dedicated test path named `integration-test-prices-<unique>.sqlite`, and set `TEST_PRICE_DB` to the same path for the test process. Remove that test database only after stopping the server.

## Disclaimer

All metrics, ratings, seasonal windows, and rotation signals are informational. Past performance, technical signals, historical seasonal behavior, and relative strength do not guarantee future results. Review fund documentation, trading costs, currency exposure, liquidity, tax treatment, and personal risk tolerance before acting.

## License

This project is licensed for personal, educational, and hobby use only. Commercial use, resale, monetized deployment, and commercial integration require written permission. See [LICENSE](LICENSE).