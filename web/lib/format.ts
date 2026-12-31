export type Locale = "en" | "sq";

// Separators are set here, not taken from the browser's locale data, so that
// the server and every browser print the same text.
function number(value: number, locale: Locale, decimals: number): string {
  const english = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
    signDisplay: "negative",
  }).format(value);
  if (locale === "en") return english;
  return english.replace(/[.,]/g, (mark) => (mark === "," ? "." : ","));
}

/** euro(5700) is "€5,700"; euro(5700, "sq") is "5.700 €". */
export function euro(value: number, locale: Locale = "en", decimals = 0): string {
  const text = number(value, locale, decimals);
  if (locale === "sq") return `${text}\u00a0€`;
  return text.startsWith("-") ? `-€${text.slice(1)}` : `€${text}`;
}

/** A change with its sign: signedEuro(4.04) is "+€4.0", signedEuro(-3.6) is "-€3.6". */
export function signedEuro(value: number, locale: Locale = "en", decimals = 1): string {
  const text = euro(value, locale, decimals);
  // A change that rounds to zero has no sign.
  return Number(value.toFixed(decimals)) > 0 ? `+${text}` : text;
}

/** count(68183) is "68,183". */
export function count(value: number, locale: Locale = "en"): string {
  return number(value, locale, 0);
}

/** A decimal quantity, such as a payback period in years. */
export function decimal(value: number, locale: Locale = "en", decimals = 1): string {
  return number(value, locale, decimals);
}

/** Takes a share from 0 to 1: percent(0.641, "en", 1) is "64.1%". */
export function percent(share: number, locale: Locale = "en", decimals = 0): string {
  return `${number(share * 100, locale, decimals)}%`;
}

/** range(720, 1080, euro) is "€720 to €1,080". */
export function range(
  low: number,
  high: number,
  format: (value: number, locale: Locale) => string,
  locale: Locale = "en",
): string {
  const join = locale === "en" ? " to " : " – ";
  return `${format(low, locale)}${join}${format(high, locale)}`;
}
