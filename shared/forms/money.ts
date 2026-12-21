// Amounts are kept in the currency's smallest unit (cents), like Stripe does.

export const CURRENCIES = ["usd", "eur", "gbp", "cad", "aud", "nzd", "inr", "sgd", "chf", "sek", "nok", "dkk", "pln", "brl", "mxn", "jpy"] as const;
const WHOLE = new Set(["jpy"]);

export const toMinor = (amount: number, currency: string) => Math.round(amount * (WHOLE.has(currency) ? 1 : 100));
export const fmtMoney = (minor: number, currency: string) => new Intl.NumberFormat("en-US", { style: "currency", currency }).format(WHOLE.has(currency) ? minor : minor / 100);
