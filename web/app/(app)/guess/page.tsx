import { CircleHelp as Icon } from "lucide-react";
import type { Metadata } from "next";

import { EmptyScreen } from "@/components/app/empty-screen";

const TITLE = "Guess the price";

export const metadata: Metadata = { title: TITLE };

export default function GuessPage() {
  return <EmptyScreen title={TITLE} text="A real flat to guess arrives here" phase={7} icon={Icon} />;
}
