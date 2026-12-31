// Which missing amenities to show, and in which order.
import { gainPerEuro } from "./finance";
import type { Amenity } from "./flat";
import type { Prediction } from "./prediction";

/** What the user typed, in euros. An amenity without a cost is missing or null. */
export type UpgradeCosts = Partial<Record<Amenity, number | null>>;
type Upgrade = Prediction["upgrades"][number];

/** Only gains that are still above zero once rounded to whole euros. First those with a cost, by yearly gain per
 * euro, where a cost of zero beats every other. Then the rest, by yearly gain. */
export function rankUpgrades(upgrades: Upgrade[], costs: UpgradeCosts): Upgrade[] {
  const score = ({ amenity, income_gain }: Upgrade) =>
    costs[amenity] === 0 ? Infinity : (gainPerEuro(income_gain, costs[amenity]) ?? -1);
  return upgrades
    .filter(({ income_gain }) => Math.round(income_gain) > 0)
    .sort((a, b) => {
      const [first, second] = [score(a), score(b)];
      return first === second ? b.income_gain - a.income_gain : second - first;
    });
}
