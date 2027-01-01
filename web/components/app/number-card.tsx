import type { ReactNode } from "react";

import { Placeholder } from "@/components/app/loading";
import { type Source, SourceLabel } from "@/components/app/source-label";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";

type NumberCardProps = {
  title: string;
  /** Already formatted with lib/format.ts. Leave out while there is no number. */
  value?: string;
  unit: string;
  range?: string;
  source: Source;
  /** A known missing value, rather than a prediction still loading. */
  empty?: ReactNode;
  children?: ReactNode;
};

export function NumberCard({ title, value, unit, range, source, empty, children }: NumberCardProps) {
  return (
    <Card role="region" aria-label={title} className="min-w-0">
      <CardHeader>
        <CardTitle className="text-sm font-semibold">
          <h3>{title}</h3>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {empty ? (
          <div className="text-sm text-muted-foreground">{empty}</div>
        ) : value === undefined ? (
          // As high as the number, and the range that only real listings do not have.
          <>
            <Placeholder className="my-[7px] h-7 w-32" />
            {source !== "real" && <Placeholder className="my-[3px] h-3 w-24" />}
          </>
        ) : (
          <>
            <p className="flex flex-wrap items-baseline gap-x-2">
              <span className="text-[28px] font-semibold tabular-nums">{value}</span>
              <span className="text-muted-foreground">{unit}</span>
            </p>
            {range && <p className="text-[12.5px] text-muted-foreground tabular-nums">{range}</p>}
          </>
        )}
        {children && <div className="mt-3 space-y-2 text-[12.5px] text-muted-foreground">{children}</div>}
      </CardContent>
      <CardFooter>
        <SourceLabel source={source} />
      </CardFooter>
    </Card>
  );
}
