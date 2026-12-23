import { Calculator as Icon } from "lucide-react";
import type { Metadata } from "next";

import { EmptyScreen } from "@/components/app/empty-screen";

const TITLE = "What would this flat earn?";

export const metadata: Metadata = { title: TITLE };

export default function SimulatePage() {
  return <EmptyScreen title={TITLE} text="Price, nights and profit arrive here" phase={5} icon={Icon} />;
}
