"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";

/** Keeps the answers of the prediction service while the user moves between screens. */
export function QueryProvider({ children }: { children: React.ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // The service runs on this laptop. The default would wait for the wifi to come back.
            networkMode: "always",
            // The same flat gets the same answer, so nothing is asked twice.
            staleTime: Infinity,
            retry: false,
          },
        },
      }),
  );
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
