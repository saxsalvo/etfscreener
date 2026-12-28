// These identify share classes, not all of their exchange listings.
export const EXAMPLE_FUNDS = [
  { isin: "IE00BK5BQT80", ticker: "VWCE.MI", key: "world", name: "Vanguard FTSE All-World UCITS ETF USD Accumulation", assetClass: "equity", source: "https://www.borsaitaliana.it/borsa/etf/dettaglio.html?isin=IE00BK5BQT80" },
  { isin: "IE00BDBRDM35", ticker: "AGGH.MI", key: "bonds", name: "iShares Core Global Aggregate Bond UCITS ETF EUR Hedged (Acc)", assetClass: "bonds", source: "https://www.ishares.com/de/privatanleger/de/produkte/291770/" },
  { isin: "IE00BKM4GZ66", ticker: "EIMI.MI", key: "emerging", name: "iShares Core MSCI EM IMI UCITS ETF USD (Acc)", assetClass: "equity", source: "https://www.ishares.com/it/investitori-privati/it/prodotti/264659/" },
  { isin: "IE00B4L5Y983", ticker: "SWDA.MI", aliases: ["SWDA.L"], key: "developed", name: "iShares Core MSCI World UCITS ETF USD (Acc)", assetClass: "equity", source: "https://www.ishares.com/nl/professionele-beleggers/nl/producten/251882/" },
  { isin: "IE00B5BMR087", ticker: "SXR8.DE", aliases: ["CSPX.L"], key: "sp500", name: "iShares Core S&P 500 UCITS ETF USD (Acc)", assetClass: "equity", source: "https://www.ishares.com/uk/individual/en/products/253743/fund" },
  { isin: "IE00BF4RFH31", ticker: "IUSN.DE", aliases: ["WSML.L"], key: "smallcap", name: "iShares MSCI World Small Cap UCITS ETF USD (Acc)", assetClass: "equity", source: "https://www.ishares.com/de/professionelle-anleger/de/produkte/296576/" },
  { isin: "IE00B4K48X80", ticker: "SMEA.MI", aliases: ["EUNK.DE"], key: "europe", name: "iShares Core MSCI Europe UCITS ETF EUR (Acc)", assetClass: "equity", source: "https://www.ishares.com/uk/individual/en/products/251861/SMEA" },
];

const VERIFIED_LISTINGS = [
  {
    isin: "IE00B4ND3602",
    ticker: "EGLN.L",
    aliases: ["IGLN.L"],
    name: "iShares Physical Gold ETC",
    assetClass: "gold",
    distribution: "none",
    replication: "physical",
    domicile: "Ireland",
    ucits: false,
    source: "https://www.ishares.com/uk/professionals/en/products/258441/",
  },
];

export function validIsin(isin) {
  if (!/^[A-Z]{2}[A-Z0-9]{9}[0-9]$/.test(isin)) return false;
  const digits = [...isin].map((character) => /[A-Z]/.test(character) ? String(character.charCodeAt(0) - 55) : character).join("");
  return [...digits].reverse().reduce((sum, digit, index) => {
    const number = Number(digit) * 2;
    return sum + (index % 2 ? Math.floor(number / 10) + number % 10 : Number(digit));
  }, 0) % 10 === 0;
}

export function knownFund(ticker) {
  return [...EXAMPLE_FUNDS, ...VERIFIED_LISTINGS].find((item) => item.ticker === ticker || item.aliases?.includes(ticker)) || null;
}
