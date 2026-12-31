"use client";

import { useState } from "react";

import { FlatNumberField } from "@/components/app/flat-number-field";
import { SourceLabel } from "@/components/app/source-label";
import { NotUpdatedBadge } from "@/components/app/update-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { gainPerEuro } from "@/lib/finance";
import { AMENITY_LABELS, moneySchema } from "@/lib/flat";
import { euro } from "@/lib/format";
import type { Prediction } from "@/lib/prediction";
import { canBuy, rankUpgrades, type UpgradeCosts } from "@/lib/upgrades";
import { inSentence } from "@/lib/why-price";

const SHOWN_FIRST = 5;
const VIEWS = { buy: "You can buy", missing: "All missing" };
type View = keyof typeof VIEWS;

function PerEuro({ gain, cost }: { gain: number; cost: number | null }) {
  if (cost === null) return <span className="text-muted-foreground">Enter a cost to compare</span>;
  if (cost === 0) return <span>No cost</span>;
  const value = gainPerEuro(gain, cost);
  if (value === null) return null;
  return (
    <span className="tabular-nums">
      {value < 0.01 ? "Less than €0.01" : euro(value, "en", 2)} a year per €1 spent
    </span>
  );
}

/** Amenities the flat lacks, with the change in yearly income. The costs stay in this browser. */
export function Upgrades({
  prediction,
  stressed,
  costs,
  onCosts,
}: {
  prediction: Prediction;
  stressed: boolean;
  costs: UpgradeCosts;
  onCosts: (costs: UpgradeCosts) => void;
}) {
  const [view, setView] = useState<View>("buy");
  const [all, setAll] = useState(false);
  // The order follows when the user leaves a field. Otherwise the field would move away while typing.
  const [sortedBy, setSortedBy] = useState(costs);
  const missing = rankUpgrades(prediction.upgrades, sortedBy);
  const ranked = view === "buy" ? missing.filter(({ amenity }) => canBuy(amenity)) : missing;

  return (
    <section aria-labelledby="upgrades" className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="upgrades" className="font-display text-2xl">
          Upgrades
        </h2>
        {prediction.example && <Badge variant="outline">Example data</Badge>}
        <NotUpdatedBadge />
      </div>
      {missing.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          The model finds no missing amenity that goes with a higher yearly income.
        </p>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            Things your flat lacks that go with a higher yearly income. Enter what they would cost you, and
            the list sorts by yearly gain per euro.
          </p>
          <ul className="flex flex-wrap gap-x-4 gap-y-2 text-[12.5px] text-muted-foreground">
            <li className="flex items-center gap-2">
              Yearly gain <SourceLabel source="predicted" />
            </li>
            <li className="flex items-center gap-2">
              Cost <SourceLabel source="entered" />
            </li>
            <li className="flex items-center gap-2">
              Gain per euro <SourceLabel source="calculated" />
            </li>
          </ul>
          <ToggleGroup
            aria-label="Upgrades to show"
            variant="outline"
            size="lg"
            value={[view]}
            onValueChange={([name]) => {
              // Pressing the active button again keeps it.
              if (name) setView(name as View);
            }}
          >
            {Object.entries(VIEWS).map(([name, label]) => (
              <ToggleGroupItem key={name} value={name} className="min-h-11 aria-pressed:border-primary">
                {label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <p className="text-[12.5px] text-muted-foreground">
            {view === "buy"
              ? "Without parts of the building, such as an elevator, and rules, such as pets allowed."
              : "Also parts of the building and rules, which you cannot simply buy."}
          </p>
          {ranked.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Nothing you can buy goes with a higher yearly income.
            </p>
          )}
          <ol
            hidden={ranked.length === 0}
            aria-label="Upgrades, best first"
            className="divide-y rounded-lg border bg-card"
            onBlur={() => setSortedBy(costs)}
          >
            {ranked.slice(0, all ? undefined : SHOWN_FIRST).map(({ amenity, income_gain }) => {
              const name = AMENITY_LABELS[amenity];
              const cost = costs[amenity] ?? null;
              return (
                <li
                  key={amenity}
                  className="grid gap-3 p-4 text-sm sm:grid-cols-[minmax(0,1fr)_15rem] sm:items-center"
                >
                  <div className="space-y-1">
                    <h3 className="font-semibold">{name}</h3>
                    <p className="tabular-nums">Flats with this earn {euro(income_gain)} more per year</p>
                    <p className="text-[12.5px]">
                      <PerEuro gain={income_gain} cost={cost} />
                    </p>
                  </div>
                  <FlatNumberField
                    label={`Cost of ${inSentence(name)} (€)`}
                    value={cost}
                    schema={moneySchema.shape.purchasePrice}
                    onValueChange={(value) => onCosts({ ...costs, [amenity]: value })}
                    message="Enter €0 or more, or leave it empty."
                    nullable
                  />
                </li>
              );
            })}
          </ol>
          {ranked.length > SHOWN_FIRST && (
            <Button
              variant="outline"
              className="min-h-11"
              aria-expanded={all}
              onClick={() => setAll((shown) => !shown)}
            >
              {all ? "Show fewer" : `Show ${ranked.length - SHOWN_FIRST} more`}
            </Button>
          )}
          <p className="text-[12.5px] text-muted-foreground">
            Income is before tax and running costs. These are differences between flats, not proof that buying
            something pays. Each is counted alone, so the gains do not add up.
            {stressed && " The stress test does not change this part."}
          </p>
        </>
      )}
    </section>
  );
}
