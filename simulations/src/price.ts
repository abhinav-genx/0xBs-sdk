/** Match OxBS::usd — `"$0.03"`. */
export function usd(amount: number): string {
  const n = Number.isFinite(amount) && amount > 0 ? amount : 0;
  return `$${n.toFixed(2)}`;
}

/** `"$0.01"` / `"0.01"` → atomic USDC (6 decimals). */
export function usdToAtomic(price: string): string {
  const trimmed = price.trim().replace(/^\$/, "").replace(/,/g, "");
  const n = Number(trimmed);
  if (!Number.isFinite(n) || n < 0) return "0";
  return String(Math.round(n * 1_000_000));
}
