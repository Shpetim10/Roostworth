import type { Metadata } from "next";
import Link from "next/link";

import { ThemeSwitch } from "@/components/app/theme-switch";
import { Wordmark } from "@/components/app/wordmark";
import { buttonVariants } from "@/components/ui/button";

const TITLE = "What would this flat earn in Tirana?";

export const metadata: Metadata = { title: TITLE };

const LINKS = [
  { href: "/map", label: "Map" },
  { href: "/simulate", label: "Simulator" },
  { href: "/guess", label: "Guess the price" },
  { href: "/model", label: "How accurate is it?" },
];

const FOCUS = "rounded-md outline-ring focus-visible:outline-2 focus-visible:outline-offset-2";

function TestYourFlat({ size }: { size?: "lg" }) {
  return (
    <Link href="/simulate" className={buttonVariants({ size })}>
      Test your flat
    </Link>
  );
}

export default function HomePage() {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col px-4 md:px-8">
      <header className="flex flex-wrap items-center gap-x-6 gap-y-3 border-b py-4">
        <Link href="/" className={FOCUS}>
          <Wordmark />
        </Link>
        <nav aria-label="Main" className="order-last w-full lg:order-none lg:w-auto">
          <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
            {LINKS.map(({ href, label }) => (
              <li key={href}>
                <Link href={href} className={`${FOCUS} text-muted-foreground hover:text-foreground`}>
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <ThemeSwitch />
          <TestYourFlat />
        </div>
      </header>

      <main className="flex flex-1 flex-col items-start justify-center gap-6 py-16 md:py-24">
        <h1 className="font-display max-w-2xl text-4xl text-balance md:text-6xl">{TITLE}</h1>
        <p className="max-w-xl text-lg text-muted-foreground">
          See what one flat could earn on Airbnb, and whether a long-term tenant would pay more.
        </p>
        <TestYourFlat size="lg" />
      </main>

      <footer className="flex flex-col gap-2 border-t py-6 text-sm text-muted-foreground">
        <p>
          Data: AirROI (CC BY-NC 4.0), OpenStreetMap contributors (ODbL), Pragu.al through JavaNews.al.
        </p>
        <p>Estimates, not financial advice</p>
      </footer>
    </div>
  );
}
