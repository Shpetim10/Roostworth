"use client";

import { useQuery } from "@tanstack/react-query";
import { cellToLatLng } from "h3-js";
import { RotateCcw, TriangleAlert } from "lucide-react";
import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import { useFlat, useMoney } from "@/components/app/flat-provider";
import { HexagonDetails } from "@/components/app/hexagon-details";
import { HexagonList } from "@/components/app/hexagon-list";
import { LoadingText, Placeholder } from "@/components/app/loading";
import { SourceLabel } from "@/components/app/source-label";
import { UpdatePanel } from "@/components/app/update-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { pinSchema, placeToQuery, queryToPlace } from "@/lib/flat";
import { useIsMobile } from "@/hooks/use-mobile";
import { afterPause, useNewest } from "@/hooks/use-newest";
import { cn } from "@/lib/utils";
import { count } from "@/lib/format";
import { type LayerName, LAYERS, layersOf, legend } from "@/lib/map";
import { CELL_OPACITY, mapFrameHeight, predictionBounds } from "@/lib/map-view";
import { fetchGrid, type Grid } from "@/lib/prediction";
import { compactLegend, RENTAL_LEGEND } from "@/lib/map-rental";

// MapLibre needs a browser.
const HexagonMap = dynamic(() => import("@/components/app/hexagon-map").then((file) => file.HexagonMap), {
  ssr: false,
});

function Legend({ cells, layer }: { cells: Grid["cells"]; layer: LayerName }) {
  const { label, unit, predicted } = LAYERS[layer];
  const hatched = predicted && cells.some((cell) => cell.uncertain);
  const entries = legend(cells, layer);
  return (
    <div aria-label="Map legend" role="region" className="max-w-2xl space-y-1 rounded-lg border bg-card p-3">
      <p>
        <span className="font-semibold text-foreground">{label}</span>, {unit}
      </p>
      {layer === "comparison" && (
        <p className="grid grid-cols-[1fr_1.2fr_1fr] gap-2 text-[12.5px] text-foreground">
          <span>Long-term wins</span>
          <span className="text-center">Middle: approximately equal</span>
          <span className="text-right">Airbnb wins</span>
        </p>
      )}
      <ul
        aria-label="Legend"
        className="grid gap-1 tabular-nums"
        style={{ gridTemplateColumns: `repeat(${Math.max(entries.length, 1)}, minmax(0, 1fr))` }}
      >
        {entries.map(({ colour, text }) => (
          <li key={colour} aria-label={text} className="min-w-0 space-y-1">
            <div aria-hidden="true" className="overflow-hidden rounded-sm border bg-[var(--map-land)]">
              <span
                className="block h-2.5"
                style={{
                  backgroundColor: `var(--map-${layer === "comparison" ? "rental-" : ""}${colour + 1})`,
                  opacity: CELL_OPACITY,
                }}
              />
            </div>
            <span className="block text-[12.5px] leading-tight break-words text-foreground">
              {layer === "comparison" ? RENTAL_LEGEND[colour].compact : compactLegend(text)}
            </span>
          </li>
        ))}
      </ul>
      {hatched && (
        <p className="flex items-start gap-2 leading-tight">
          <span
            aria-hidden="true"
            className="mt-0.5 h-3 w-5 shrink-0 rounded-sm border bg-[repeating-linear-gradient(-45deg,color-mix(in_srgb,var(--foreground)_25%,transparent)_0_1px,transparent_1px_9px)]"
          />
          Hatched: few real flats nearby, so the model is guessing more.
        </p>
      )}
    </div>
  );
}

/** How many real flats are behind the colours and the dots. The counts are real, also in the example. */
function Origin({ grid, layer }: { grid: Grid; layer: LayerName }) {
  const { tirana_flats, other_city_flats } = grid.learned_from;
  const learned = `from ${count(tirana_flats)} real listings in Tirana and ${count(other_city_flats)} in other cities.`;

  if (grid.example)
    return (
      <>
        <p>These colours and dots are made up. They are not predictions for your flat or real flats.</p>
        {LAYERS[layer].predicted && <p>Our models learn {learned}</p>}
      </>
    );
  return (
    <p className="flex flex-wrap items-center gap-2">
      <SourceLabel source="real" />
      {LAYERS[layer].predicted && `Predicted ${learned} `}
      The dots show {count(grid.flats.length)} real listings in Tirana, at rounded positions.
    </p>
  );
}

/** The buttons that colour the map. They wrap like the real ones, so that the map below stays in place. */
function LayersLoading() {
  return (
    <div className="flex flex-wrap gap-2">
      {Object.keys(LAYERS).map((name) => (
        <Placeholder key={name} className="h-9 w-31 rounded-lg" />
      ))}
    </div>
  );
}

/** Shown until the address of the page is read. */
export function IncomeMapLoading() {
  return (
    <div className="min-w-0 space-y-3">
      <p role="status" className="flex min-h-6 items-center text-sm">
        <LoadingText>Loading map…</LoadingText>
      </p>
      <LayersLoading />
      <Placeholder className="h-11 w-24" />
      <Placeholder className="h-[60svh] rounded-lg" />
    </div>
  );
}

export function IncomeMap() {
  const { flat, setPin } = useFlat();
  const { money } = useMoney();
  const mapMoney = useMemo(
    () => ({ yearlyCosts: money.yearlyCosts, ownerCosts: money.ownerCosts }),
    [money.yearlyCosts, money.ownerCosts],
  );
  const router = useRouter();
  const mobile = useIsMobile();
  const [selected, setSelected] = useState<string | null>(null);
  const [list, setList] = useState(false);
  const returnFocus = useRef<HTMLElement | null>(null);
  const select = (cell: string) => {
    returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setSelected(cell);
  };
  const close = () => {
    setSelected(null);
    requestAnimationFrame(() => returnFocus.current?.focus());
  };
  const [chosen, setChosen] = useState<LayerName>("income");
  const grid = useQuery({
    // Only the flat. Money never becomes part of a request.
    queryKey: ["predict-grid", flat],
    queryFn: ({ signal }) => afterPause(signal, (signal) => fetchGrid(flat, signal)),
  });
  // The old colours stay, dimmed, until the new ones arrive.
  const { shown, stateOf } = useNewest<{ grid: Grid }>(JSON.stringify(flat), { grid });
  const data = shown.grid?.data;
  const state = stateOf("grid");
  const retry = () => void grid.refetch();
  const frame = useRef<HTMLDivElement>(null);
  const area = useMemo(() => predictionBounds(data?.cells.map(({ cell }) => cell) ?? []), [data?.cells]);
  useEffect(() => {
    const element = frame.current;
    if (!element || list) return;
    let previousWidth = 0;
    const resize = () => {
      const width = element.clientWidth;
      if (width === previousWidth) return;
      previousWidth = width;
      element.style.height = `${mapFrameHeight(width, area)}px`;
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    return () => {
      observer.disconnect();
      element.style.removeProperty("height");
    };
  }, [area, list]);

  const available = data ? layersOf(data.cells, mapMoney) : [];
  // The rent disappears for large flats. The choice comes back with the rent.
  const layer =
    (!data || available.includes(chosen)) && !(chosen === "comparison" && mapMoney.yearlyCosts === null)
      ? chosen
      : "income";
  const selectedCell = data?.cells.find((cell) => cell.cell === selected);
  const testHere = () => {
    if (!selectedCell) return;
    const [lat, lng] = cellToLatLng(selectedCell.cell);
    const pin = pinSchema.parse({ lat, lng });
    setPin(pin);
    // Read the updated shared address, not linkTo's previous render snapshot.
    const place = queryToPlace(window.location.search);
    router.push(`/simulate?${placeToQuery({ ...place, pin })}`);
  };

  return (
    <section
      aria-labelledby="income-map"
      aria-busy={state === "loading" || state === "updating"}
      className="min-w-0 space-y-3"
    >
      <div className="flex min-h-6 flex-wrap items-center gap-2">
        <h2 id="income-map" className="text-sm font-semibold">
          {LAYERS[layer].label} by area
        </h2>
        {data?.example && <Badge variant="outline">Example data</Badge>}
        {state === "updating" && (
          <p role="status" className="text-sm">
            <LoadingText>Updating predictions…</LoadingText>
          </p>
        )}
      </div>
      {state === "loading" && <LayersLoading />}
      {data && (
        <ToggleGroup
          aria-label="Colour the map by"
          variant="outline"
          size="lg"
          className="flex-wrap"
          value={[layer]}
          onValueChange={([name]) => {
            // Pressing the active button again keeps it.
            if (name) setChosen(name as LayerName);
          }}
        >
          {available.map((name) => (
            <ToggleGroupItem
              key={name}
              value={name}
              disabled={name === "comparison" && mapMoney.yearlyCosts === null}
              className="aria-pressed:border-primary"
            >
              {LAYERS[name].label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      )}
      {available.includes("comparison") && mapMoney.yearlyCosts === null && (
        <p className="text-[12.5px] text-muted-foreground">
          Enter yearly Airbnb costs in Your money to enable the net-profit comparison. Zero costs can be
          entered explicitly.
        </p>
      )}
      {layer === "comparison" && (
        <p className="text-[12.5px] text-muted-foreground">
          Uses your yearly costs and each area&apos;s reference rent, not your entered monthly rent. Neutral:
          within ±€100 per year. Unfilled cells have no usable comparison. Ranges and hatching still express
          model uncertainty.
        </p>
      )}
      <Button variant="outline" className="min-h-11" onClick={() => setList(!list)}>
        {list ? "Show as map" : "Show as list"}
      </Button>
      {list && data?.example && (
        <p className="text-[12.5px] text-muted-foreground">
          Example data: all area values and listing counts below are made up.
        </p>
      )}
      {/* Always there, so that the first answer does not build the map again. */}
      <UpdatePanel state={data ? state : "current"} name="predictions" onRetry={retry}>
        <div className="space-y-3">
          <div
            className={cn(
              "grid min-w-0 gap-4",
              selectedCell && !mobile && "lg:grid-cols-[minmax(0,1fr)_20rem]",
            )}
          >
            <div
              ref={frame}
              className={cn(
                "relative min-w-0",
                list
                  ? "rounded-lg border"
                  : "h-[60svh] w-full self-start overflow-hidden rounded-lg border bg-muted",
              )}
            >
              {list ? (
                data ? (
                  <HexagonList
                    cells={data.cells}
                    selected={selected}
                    onSelect={select}
                    comparisonMoney={layer === "comparison" ? mapMoney : undefined}
                  />
                ) : (
                  <div className="h-64" />
                )
              ) : (
                <HexagonMap
                  grid={data}
                  layer={layer}
                  money={mapMoney}
                  selected={selectedCell?.cell ?? null}
                  onSelect={select}
                />
              )}
              {state === "loading" && (
                <>
                  {/* The streets stay visible and usable below the band of light. */}
                  <Placeholder className="pointer-events-none absolute inset-0 rounded-lg bg-transparent" />
                  <p
                    role="status"
                    className="absolute top-3 left-3 rounded-lg border bg-card px-3 py-2 text-sm"
                  >
                    <LoadingText>Loading predictions…</LoadingText>
                  </p>
                </>
              )}
              {state === "failed" && !data && (
                <div className="absolute inset-0 grid place-items-center p-4">
                  <div className="max-w-sm rounded-lg border bg-card p-6 text-sm text-card-foreground">
                    <div role="alert">
                      <TriangleAlert aria-hidden="true" className="mb-3 size-5 text-muted-foreground" />
                      <h3 className="font-semibold">Predictions unavailable</h3>
                      <p className="mt-2 text-muted-foreground">
                        Check that the local prediction service is running, then try again. Your flat details
                        are saved.
                      </p>
                    </div>
                    <Button variant="outline" className="mt-4 min-h-11" onClick={retry}>
                      <RotateCcw aria-hidden="true" />
                      Try again
                    </Button>
                  </div>
                </div>
              )}
            </div>
            {selectedCell && data && (
              <HexagonDetails
                cell={selectedCell}
                usualSummer={data.usual_summer}
                example={data.example}
                onClose={close}
                onTest={testHere}
                comparisonMoney={layer === "comparison" ? mapMoney : undefined}
              />
            )}
          </div>
          {data && (
            <div className="space-y-3 text-[12.5px] text-muted-foreground">
              <Legend cells={data.cells} layer={layer} />
              <p className="flex flex-wrap items-center gap-2">
                <SourceLabel
                  source={
                    layer === "comparison"
                      ? "calculated"
                      : LAYERS[layer].predicted
                        ? "predicted"
                        : "reference"
                  }
                />
                Colours: {LAYERS[layer].meaning}, if the flat you described stood in that hexagon.
              </p>
              <Origin grid={data} layer={layer} />
            </div>
          )}
        </div>
      </UpdatePanel>
    </section>
  );
}
