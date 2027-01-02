"use client";

import { Check, Link2, Printer } from "lucide-react";
import { useState } from "react";

import { useFlat, useMoney } from "@/components/app/flat-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { listWords } from "@/lib/card";
import { shareLink } from "@/lib/flat";

/** Takes the card out of the app, on paper or as a link. Stays off the paper itself. */
export function CardActions({ ready }: { ready: boolean }) {
  const { flat, pin } = useFlat();
  const { money, rentSource, rentRange } = useMoney();
  // Without the address of the page, because the server does not know it.
  const contents = shareLink("", { flat, pin }, money, { source: rentSource, range: rentRange });
  const [last, setLast] = useState<{ contents: string; link: string; copied: boolean }>();
  // After a change, the copied link no longer shows this card.
  const result = last?.contents === contents ? last : undefined;
  const amounts = [
    money.purchasePrice !== null && "the purchase price",
    (money.yearlyCosts !== null || money.ownerCosts !== null) && "the yearly costs",
    money.ownRent !== null && "the monthly rent",
  ].filter((name) => name !== false);

  const copy = async () => {
    const link = window.location.origin + window.location.pathname + contents;
    let copied = true;
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      copied = false; // Browsers allow it only on https and on this computer.
    }
    setLast({ contents, link, copied });
  };

  return (
    <section aria-label="Print or share" className="mx-auto w-full max-w-3xl space-y-2 text-sm print:hidden">
      <div className="flex flex-wrap gap-3">
        <Button className="min-h-11" disabled={!ready} onClick={() => window.print()}>
          <Printer aria-hidden="true" />
          Save as PDF
        </Button>
        <Button variant="outline" className="min-h-11" aria-describedby="link-contents" onClick={copy}>
          {result?.copied ? <Check aria-hidden="true" /> : <Link2 aria-hidden="true" />}
          Copy link
        </Button>
      </div>
      <p id="link-contents" className="text-muted-foreground">
        {amounts.length > 0
          ? `The link contains ${listWords(amounts)}. Everyone who has the link can see ${amounts.length > 1 ? "them" : "it"}.`
          : "The link contains this flat and its location, and no amounts of money."}
      </p>
      <p role="status" className={result ? "font-medium" : "sr-only"}>
        {result && (result.copied ? "Link copied." : "The browser did not allow copying. Copy it from here:")}
      </p>
      {result && !result.copied && (
        <Input
          readOnly
          aria-label="Link to this card"
          className="h-11"
          value={result.link}
          onFocus={(event) => event.target.select()}
        />
      )}
    </section>
  );
}
