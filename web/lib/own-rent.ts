import { compareOwnRent } from "./finance";
import type { RentAnswer } from "./rent-estimate";

/** "Ordinary" means in line (inclusive +/-10%), not merely possible within a wide range. */
export function ordinaryRentAreas(ownRent: number, clusters: RentAnswer["other_clusters"]): string[] {
  return [
    ...new Set(
      clusters
        .filter(({ rent }) => compareOwnRent(ownRent, rent) === "within_estimate")
        .flatMap(({ zones }) => zones.map((zone) => zone.trim()).filter(Boolean)),
    ),
  ];
}
