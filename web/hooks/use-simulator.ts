import { useQuery } from "@tanstack/react-query";

import { afterPause, useNewest } from "@/hooks/use-newest";
import type { Flat, Pin } from "@/lib/flat";
import { fetchPrediction, fetchSeason, fetchSimilar } from "@/lib/prediction";

/** Every answer the Simulator shows for one flat. They are asked for at the same time and change together. */
export function useSimulator(flat: Flat, pin: Pin | null) {
  // An answer keeps the flat it belongs to, because the form may already hold another one.
  const question = <T>(name: string, ask: (pin: Pin, signal: AbortSignal) => Promise<T>) => ({
    // Only the flat and its pin. Money never becomes part of a request.
    queryKey: [name, flat, pin],
    queryFn: ({ signal }: { signal: AbortSignal }) =>
      afterPause(signal, async (signal) => ({ flat, pin: pin!, answer: await ask(pin!, signal) })),
    enabled: pin !== null,
  });
  const prediction = useQuery(
    question("predict", (pin, signal) => fetchPrediction(JSON.stringify({ flat, pin }), signal)),
  );
  const season = useQuery(question("season", (pin, signal) => fetchSeason(flat, pin, signal)));
  const similar = useQuery(question("similar", (pin, signal) => fetchSimilar(flat, pin, signal)));

  const { shown, stateOf } = useNewest(JSON.stringify([flat, pin]), {
    prediction,
    // The months divide the yearly income, so they never belong to another flat than the prediction.
    season: { data: prediction.data && season.data, isFetching: season.isFetching },
    similar,
  });
  return {
    prediction: { ...shown.prediction, state: stateOf("prediction") },
    season: { ...shown.season, state: stateOf("season") },
    similar: { ...shown.similar, state: stateOf("similar") },
    /** Asks again for everything that failed. */
    retry: () => {
      for (const query of [prediction, season, similar]) if (query.isError) void query.refetch();
    },
  };
}
