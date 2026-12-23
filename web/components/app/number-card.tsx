import { type Source, SourceLabel } from "@/components/app/source-label";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

type NumberCardProps = {
  title: string;
  /** Already formatted with lib/format.ts. Leave out while there is no number. */
  value?: string;
  unit: string;
  range?: string;
  source: Source;
};

export function NumberCard({ title, value, unit, range, source }: NumberCardProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>
        {value === undefined ? (
          <Skeleton className="h-9 w-32" />
        ) : (
          <>
            <p className="flex flex-wrap items-baseline gap-x-2">
              <span className="text-3xl font-semibold tabular-nums">{value}</span>
              <span className="text-muted-foreground">{unit}</span>
            </p>
            {range && <p className="text-muted-foreground tabular-nums">{range}</p>}
          </>
        )}
      </CardContent>
      <CardFooter>
        <SourceLabel source={source} />
      </CardFooter>
    </Card>
  );
}
