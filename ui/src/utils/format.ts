import type { CurrencyCode } from "../types";

export function formatMoney(amount: number | null | undefined, currency: CurrencyCode = "USD"): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return "—";
  const locale = currency === "INR" ? "en-IN" : currency === "GBP" ? "en-GB" : "en-US";
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
  }).format(amount);
}

export function formatNumber(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(val)) return "—";
  return new Intl.NumberFormat("en-US").format(Math.round(val));
}

export function formatPct(val: number | null | undefined, digits = 1): string {
  if (val === null || val === undefined || Number.isNaN(val)) return "Pending";
  return `${val.toFixed(digits).replace(/\.0+$/, "")}%`;
}

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}
