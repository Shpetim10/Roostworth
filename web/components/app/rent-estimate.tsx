"use client";

import { useEffect, useId, useRef, useState } from "react";

import { useFlat, useMoney } from "@/components/app/flat-provider";
import { LoadingText } from "@/components/app/loading";
import { NumberCard } from "@/components/app/number-card";
import { OwnRentAnalysis } from "@/components/app/own-rent-analysis";
import { SourceLabel } from "@/components/app/source-label";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { decimal, euro, range } from "@/lib/format";
import {
  fetchRentEstimate,
  RENT_FEATURE_GROUPS,
  RENT_FEATURE_LABELS,
  RentEstimateError,
  rentRequestSchema,
  rentType,
  toggleRentFeature,
  type RentAnswer,
  type RentFeature,
} from "@/lib/rent-estimate";

const moneyText = (value: number) => euro(value, "en", 2);

function EstimateResult({
  answer,
  onApply,
  canApply,
}: {
  answer: RentAnswer;
  onApply: (answer: RentAnswer) => void;
  canApply: boolean;
}) {
  const maximum = Math.max(answer.rent.likely, ...answer.other_clusters.map(({ rent }) => rent.likely), 1);
  return (
    <div className="space-y-5" aria-label="Rent estimate results" role="region">
      {answer.example && <Badge variant="outline">Example data</Badge>}
      <NumberCard
        title="Estimated monthly rent"
        value={moneyText(answer.rent.likely)}
        unit="/ month"
        range={`${range(answer.rent.low, answer.rent.high, moneyText)} / month`}
        source="reference"
      >
        <p>Selected rental cluster: {answer.cluster}</p>
        <p>This reference range is not a calibrated machine learning prediction interval.</p>
        <p>
          Reference data: {answer.data_date}. Version: {answer.model_version}.
        </p>
      </NumberCard>
      <Button type="button" className="min-h-11" disabled={!canApply} onClick={() => onApply(answer)}>
        Use this rent
      </Button>
      {!canApply && (
        <p className="text-[12.5px] text-muted-foreground">
          Your entered rent takes priority. Clear it before using the reference rent.
        </p>
      )}
      <div className="space-y-2">
        <h4 className="text-sm font-semibold">How the reference estimate was calculated</h4>
        <ol className="space-y-2 text-sm">
          {answer.steps.map((step, index) => (
            <li key={index} className="rounded-md border p-3">
              <p className="break-words">{step.label}</p>
              <p className="text-[12.5px] text-muted-foreground tabular-nums">
                Factor ×{decimal(step.factor, "en", 4)} · {moneyText(step.rent)} / month
              </p>
            </li>
          ))}
        </ol>
      </div>
      {answer.other_clusters.length > 0 && (
        <div className="space-y-3">
          <h4 className="text-sm font-semibold">The same apartment in other rental clusters</h4>
          <SourceLabel source="reference" />
          <dl className="space-y-4" aria-label="Other rental clusters">
            {answer.other_clusters.map((item) => (
              <div key={item.cluster} className="space-y-1">
                <dt className="text-sm font-semibold">Cluster {item.cluster}</dt>
                <dd className="text-sm tabular-nums">{moneyText(item.rent.likely)} / month</dd>
                <dd className="text-[12.5px] text-muted-foreground tabular-nums">
                  {range(item.rent.low, item.rent.high, moneyText)} / month
                </dd>
                <dd aria-hidden="true" className="h-2 overflow-hidden rounded-sm bg-muted">
                  <span
                    className="block h-full rounded-sm bg-primary"
                    style={{ width: `${(item.rent.likely / maximum) * 100}%` }}
                  />
                </dd>
                <dd className="text-[12.5px] break-words text-muted-foreground">{item.zones.join(", ")}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </div>
  );
}

export function RentEstimate({
  onApply,
  canApply = true,
  ownRentInvalid = false,
}: {
  onApply: (answer: RentAnswer) => void;
  canApply?: boolean;
  ownRentInvalid?: boolean;
}) {
  const { flat, pin } = useFlat();
  const { money, rentSource } = useMoney();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [ownOpen, setOwnOpen] = useState(false);
  const [size, setSize] = useState("");
  const [features, setFeatures] = useState<RentFeature[]>([]);
  const [state, setState] = useState<{
    key: string;
    status: "loading" | "success" | "error" | "changed";
    answer?: RentAnswer;
    error?: string;
  } | null>(null);
  const pending = useRef<AbortController | null>(null);
  const type = rentType(flat.bedrooms);
  const m2 = size.trim() === "" ? null : Number(size);
  const parsed = rentRequestSchema.safeParse({ type, m2, pin, features });
  // Include invalid raw input too: a bad draft must invalidate a previously successful result.
  const key = JSON.stringify({ type, size, pin, features });
  const [previousKey, setPreviousKey] = useState(key);
  if (previousKey !== key) {
    setPreviousKey(key);
    if (state) setState({ key, status: "changed" });
  }
  const current = state?.key === key ? state : null;
  const sizeInvalid = m2 !== null && (!Number.isFinite(m2) || m2 < 10 || m2 > 500);

  useEffect(() => () => pending.current?.abort(), [key]);

  async function estimate() {
    if (!parsed.success) return;
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setState({ key, status: "loading" });
    try {
      const answer = await fetchRentEstimate(
        parsed.data,
        AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)]),
      );
      if (!controller.signal.aborted) setState({ key, status: "success", answer });
    } catch (error) {
      if (!controller.signal.aborted)
        setState({
          key,
          status: "error",
          error:
            error instanceof RentEstimateError
              ? error.message
              : "The rent estimate is unavailable. Please try again.",
        });
    }
  }

  return (
    <div className="min-w-0 space-y-3 rounded-lg border p-3 sm:p-4">
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          className="min-h-11"
          variant="outline"
          aria-expanded={open}
          aria-controls={`${id}-form`}
          onClick={() => setOpen(!open)}
        >
          Estimate it for me
        </Button>
        <Button
          type="button"
          className="min-h-11"
          variant="outline"
          aria-expanded={ownOpen}
          aria-controls={`${id}-own`}
          onClick={() => {
            setOwnOpen(!ownOpen);
            if (!ownOpen && current?.status !== "success" && current?.status !== "loading" && parsed.success)
              void estimate();
          }}
        >
          I know my price
        </Button>
      </div>
      <div className="space-y-1 text-[12.5px] text-muted-foreground">
        <p>Based on published asking rents, not signed contracts.</p>
        <p>This estimate is not learned by our machine learning model.</p>
      </div>
      {ownOpen && (
        <div
          id={`${id}-own`}
          role="region"
          aria-label="Your rent analysis"
          className="space-y-4 rounded-lg border p-3 sm:p-4"
        >
          <h3 className="text-sm font-semibold">How your price compares</h3>
          <p className="text-[12.5px] text-muted-foreground">
            Uses the shared bedrooms and location, plus the size and features in Estimate it for me. Without a
            size or selected features, the reference uses the apartment type only.
          </p>
          {!parsed.success && (
            <p role="alert" className="text-sm text-destructive">
              {!type
                ? "No reference estimate is available for four or more bedrooms."
                : !pin
                  ? "Choose a location first."
                  : "Correct the size or features in Estimate it for me before comparing."}
            </p>
          )}
          {current?.status === "loading" && (
            <p role="status">
              <LoadingText>Looking up the rental reference…</LoadingText>
            </p>
          )}
          {current?.status === "error" && (
            <p role="alert" className="text-destructive">
              {current.error}
            </p>
          )}
          {current?.status === "changed" && (
            <p className="text-muted-foreground">
              Inputs changed. Get a new reference before comparing your price.
            </p>
          )}
          {current?.status !== "success" && current?.status !== "loading" && (
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              disabled={!parsed.success}
              onClick={estimate}
            >
              Get reference comparison
            </Button>
          )}
          <OwnRentAnalysis
            ownRent={rentSource === "entered" ? money.ownRent : null}
            invalid={ownRentInvalid}
            answer={current?.status === "success" ? (current.answer ?? null) : null}
          />
        </div>
      )}
      {open && (
        <div id={`${id}-form`} className="space-y-5" role="region" aria-label="Estimate monthly rent">
          <p className="text-sm">
            Apartment type:{" "}
            <strong>{type === "studio" ? "Studio" : (type ?? "Four or more bedrooms")}</strong>. Uses the
            bedrooms and location in your shared flat form.
          </p>
          {!type && (
            <p role="alert" className="text-sm">
              No reference estimate is available for four or more bedrooms. Enter a monthly rent instead.
            </p>
          )}
          {!pin && (
            <p role="alert" className="text-sm">
              Choose a location first in your shared flat form.
            </p>
          )}
          <div className="max-w-sm space-y-2">
            <Label htmlFor={`${id}-size`}>Apartment size (m², optional)</Label>
            <Input
              id={`${id}-size`}
              inputMode="decimal"
              value={size}
              onChange={(event) => setSize(event.target.value)}
              aria-invalid={sizeInvalid}
              aria-describedby={`${id}-size-help`}
            />
            <p
              id={`${id}-size-help`}
              className={`text-[12.5px] ${sizeInvalid ? "text-destructive" : "text-muted-foreground"}`}
            >
              Enter 10–500 m², or leave blank to use the reference type without a size adjustment.
            </p>
          </div>
          <p className="text-[12.5px] text-muted-foreground">
            Choosing an opposite feature replaces the previous choice.
          </p>
          <div className="grid gap-5 sm:grid-cols-2">
            {RENT_FEATURE_GROUPS.map((group) => (
              <fieldset key={group.name} className="min-w-0 space-y-1">
                <legend className="mb-2 text-sm font-semibold">{group.name}</legend>
                {group.features.map((feature) => (
                  <Label
                    key={feature}
                    className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-normal"
                  >
                    <Checkbox
                      checked={features.includes(feature)}
                      onCheckedChange={(checked) =>
                        setFeatures((previous) => toggleRentFeature(previous, feature, checked))
                      }
                    />
                    {RENT_FEATURE_LABELS[feature]}
                  </Label>
                ))}
              </fieldset>
            ))}
          </div>
          <Button
            type="button"
            className="min-h-11"
            disabled={!parsed.success || current?.status === "loading"}
            onClick={estimate}
          >
            {current?.status === "loading" ? "Estimating rent…" : "Get rent estimate"}
          </Button>
          {current?.status === "loading" && (
            <p role="status" className="text-sm">
              <LoadingText>Looking up the rental reference…</LoadingText>
            </p>
          )}
          {current?.status === "error" && (
            <p role="alert" className="text-sm text-destructive">
              {current.error}
            </p>
          )}
          {current?.status === "changed" && (
            <p className="text-sm text-muted-foreground">
              Inputs changed. Get a new estimate before applying it.
            </p>
          )}
          {current?.status === "success" && current.answer && (
            <EstimateResult answer={current.answer} onApply={onApply} canApply={canApply} />
          )}
        </div>
      )}
    </div>
  );
}
