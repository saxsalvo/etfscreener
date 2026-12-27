const NOTICES = {
  XMHQ: {
    date: "2019-06-21",
    it: "Indice e strategia cambiati il 21/06/2019: lo storico precedente non è omogeneo.",
    en: "Index and strategy changed on 2019-06-21: earlier history is not homogeneous.",
    source: "https://www.theglobeandmail.com/investing/markets/stocks/XMHQ-A/profile/",
  },
  PPH: {
    date: "2011-12-21",
    it: "Ex Pharmaceutical HOLDRS: conversione in ETF nel dicembre 2011; lo storico precedente non è omogeneo.",
    en: "Former Pharmaceutical HOLDRS: converted to an ETF in December 2011; earlier history is not homogeneous.",
    source: "https://www.vaneck.com/globalassets/home/media/managedassets/library/assets/press-releases-archive/market-vectors_-exchange-offers-for-holdrs-expire.pdf",
  },
  "SGLN.L": {
    date: null,
    it: "SGLN nel catalogo è stato corretto in SGLN.L (Londra, GBp): il simbolo Yahoo SGLN identifica un'altra società.",
    en: "Catalog ticker SGLN was corrected to SGLN.L (London, GBp): Yahoo ticker SGLN identifies a different company.",
    source: "https://finance.yahoo.com/quote/SGLN.L/",
  },
};

const GROUPS = {
  health: ["XLV", "VHT", "IYH", "FHLC", "IXJ", "XBI", "IBB", "BBH", "FBT", "ARKG", "GNOM", "IDNA", "IHI", "XPH", "IHE", "PJP", "PPH", "PBE", "PSCH", "XHS", "XHE", "HEAL", "HEAL.MI"],
  gold: ["GLD", "IAU", "GLDM", "SGOL", "BAR", "OUNZ", "IAUM", "PHYS"],
};

const UCITS_ALTERNATIVES = {
  IVV: "https://www.ishares.com/us/products/239726/ishares-core-s-and-p-500-etf",
  SPY: "https://www.ssga.com/us/en/intermediary/capabilities/spdr-core-equity-etfs/spy-sp-500",
  VOO: "https://investor.vanguard.com/investment-products/etfs/profile/voo",
};

export function researchNotice(ticker, lang = "it") {
  const notice = NOTICES[ticker];
  return notice ? { date: notice.date, text: notice[lang] || notice.it, source: notice.source } : null;
}

export function researchTheme(ticker) {
  return Object.entries(GROUPS).find(([, tickers]) => tickers.includes(ticker))?.[0] ?? null;
}

export function researchAssessment(row, lang = "it") {
  const it = lang === "it";
  const reasons = [];
  if (row.admission.advantage != null && row.admission.advantage <= 20) reasons.push(it ? "vantaggio debole (≤20 pp)" : "weak advantage (≤20 pp)");
  if (row.finalCheck.complete && row.finalCheck.available && (row.finalCheck.successRate < 60 || row.finalCheck.median <= 0)) {
    reasons.push(it ? "controllo esplorativo debole" : "weak exploratory check");
  }
  return reasons.length ? `${it ? "Indicatori misti" : "Mixed indicators"}: ${reasons.join("; ")}` :
    it ? "Soglie superate, campione ridotto" : "Thresholds met, small sample";
}

export function researchUcitsAlternative(ticker) {
  const originalSource = UCITS_ALTERNATIVES[ticker];
  return originalSource ? {
    ticker: "CSSPX.MI",
    originalSource,
    source: "https://www.ishares.com/uk/individual/en/products/253743/ishares-core-sp-500-ucits-etf-usd-acc-fund",
  } : null;
}

export function researchAdmissionReason(reason, lang = "it") {
  const it = lang === "it";
  const descriptions = {
    comparison_insufficient: it ? "confronto incompleto o meno di 5 casi" : "incomplete comparison or fewer than 5 cases",
    comparison_success: it ? "successo del confronto sotto il 60%" : "comparison win rate below 60%",
    comparison_median: it ? "mediana del confronto non positiva" : "non-positive comparison median",
    baseline_insufficient: it ? "confronto con periodi ordinari insufficiente" : "insufficient ordinary-period comparison",
    advantage: it ? "vantaggio non positivo" : "non-positive advantage",
    stability_not_evaluated: it ? "stabilità non calcolata" : "stability not calculated",
    stability_insufficient: it ? "meno di 24 varianti valutabili" : "fewer than 24 evaluable variants",
    unstable: it ? "instabile" : "unstable",
    no_overlapping_zone: it ? "nessuna zona sovrapposta" : "no overlapping zone",
  };
  return descriptions[reason] || reason;
}
