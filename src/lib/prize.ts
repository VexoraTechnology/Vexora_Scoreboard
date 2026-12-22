// Sums prize pools typed as free text ("₹5,00,000", "$2,500", "10k USD") per currency symbol for the home page stat.
export interface PrizeTotal { symbol: string; amount: number }

export function parsePrize(text: string | null): PrizeTotal | null {
  if (!text) return null;
  const match = text.trim().match(/^([^\d\s.]*)\s*(\d[\d,]*(?:\.\d+)?)\s*([kKmM])?\s*([A-Za-z]{3})?$/);
  if (!match) return null;
  const factor = match[3]?.toLowerCase() === 'k' ? 1_000 : match[3]?.toLowerCase() === 'm' ? 1_000_000 : 1;
  const amount = parseFloat((match[2] ?? '').replace(/,/g, '')) * factor;
  const symbol = match[1] || (match[4] ? match[4].toUpperCase() : '');
  return Number.isFinite(amount) && amount > 0 ? { symbol, amount } : null;
}

// The currency with the largest total (mixed currencies are never added together).
export function sumPrizes(texts: Array<string | null>): PrizeTotal | null {
  const totals = new Map<string, number>();
  for (const text of texts) {
    const prize = parsePrize(text);
    if (prize) totals.set(prize.symbol, (totals.get(prize.symbol) ?? 0) + prize.amount);
  }
  const best = [...totals.entries()].sort((a, b) => b[1] - a[1])[0];
  return best ? { symbol: best[0], amount: best[1] } : null;
}
