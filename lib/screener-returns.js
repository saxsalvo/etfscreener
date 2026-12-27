function adjusted(quote) {
  return Number.isFinite(quote?.adjclose) && quote.adjclose > 0 ? quote.adjclose : null;
}

function percentage(current, previous) {
  return current != null && previous != null ? (current / previous - 1) * 100 : null;
}

export function screenerReturns(quotes) {
  const last = quotes.length - 1;
  const current = adjusted(quotes[last]);
  const date = last >= 0 ? new Date(quotes[last].date) : null;
  const at = (offset) => adjusted(quotes[last - offset]);
  const before = (target) => {
    for (let index = last; index >= 0; index -= 1) {
      if (new Date(quotes[index].date).getTime() <= target.getTime()) return adjusted(quotes[index]);
    }
    return null;
  };
  const calendar = (years, months = 0) => {
    if (!date || !Number.isFinite(date.getTime())) return null;
    const target = new Date(date);
    if (years) target.setUTCFullYear(target.getUTCFullYear() - years);
    if (months) target.setUTCMonth(target.getUTCMonth() - months);
    return before(target);
  };
  return {
    dailyReturn: percentage(current, at(1)),
    threeDayReturn: percentage(current, at(3)),
    weekReturn: percentage(current, at(5)),
    monthReturn: percentage(current, calendar(0, 1)),
    fiveDayReturn: percentage(current, at(5)),
    quarterReturn: percentage(current, at(60)),
    year1Return: percentage(current, calendar(1)),
    year3Return: percentage(current, calendar(3)),
    year5Return: percentage(current, calendar(5)),
    year10Return: percentage(current, calendar(10)),
    missingAdjusted: quotes.filter((quote) => adjusted(quote) == null).length,
  };
}
