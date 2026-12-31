// The steps that lead from a typical Tirana flat to the price of this flat.
import { AMENITIES, type Amenity, AMENITY_LABELS, type Flat } from "./flat";
import { euro, signedEuro } from "./format";
import type { Prediction } from "./prediction";

const EVERYTHING_ELSE = "everything else";

/** For the middle of a sentence: "dishwasher", but "TV", "Wi-Fi" and "BBQ grill". */
export function inSentence(label: string): string {
  return /^(TV|Wi-Fi|BBQ)/.test(label) ? label : label.charAt(0).toLowerCase() + label.slice(1);
}

/** What a step is called. The service names only the amenity, also if the flat lacks it. Without the "No",
 * "free street parking +€2.3" would say the opposite of what the model means. */
export function stepName(label: string, flat: Flat): string {
  const amenity = AMENITIES.find((name): name is Amenity => name.replaceAll("_", " ") === label);
  if (amenity) {
    const name = AMENITY_LABELS[amenity];
    return flat.amenities.includes(amenity) ? name : `No ${inSentence(name)}`;
  }
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export type PriceStep = { name: string; euros: number; from: number; to: number };

/** Every step starts where the one before it ended. The last one ends at the predicted price. */
export function priceSteps({ base_rate, reasons }: Prediction, flat: Flat): PriceStep[] {
  let price = base_rate;
  return reasons.map(({ label, euros }) => {
    const from = price;
    price += euros;
    return { name: stepName(label, flat), euros, from, to: price };
  });
}

/** The chart in one sentence, for screen readers. */
export function priceSummary(prediction: Prediction, flat: Flat): string {
  const named = prediction.reasons
    .filter(({ label }) => label !== EVERYTHING_ELSE)
    .map(({ label, euros }) => ({ name: stepName(label, flat), euros }))
    .sort((a, b) => b.euros - a.euros);
  const [up, down] = [named.at(0), named.at(-1)];
  const parts = [
    `From ${euro(prediction.base_rate)} per night for a typical Tirana flat to ${euro(prediction.rate.likely)} for yours`,
  ];
  if (up && up.euros > 0) parts.push(`the largest rise is ${inSentence(up.name)}, ${signedEuro(up.euros)}`);
  if (down && down.euros < 0)
    parts.push(`the largest fall is ${inSentence(down.name)}, ${signedEuro(down.euros)}`);
  return `${parts.join("; ")}.`;
}
