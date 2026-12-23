import { Map as Icon } from "lucide-react";
import type { Metadata } from "next";

import { EmptyScreen } from "@/components/app/empty-screen";

const TITLE = "Where would this flat earn most?";

export const metadata: Metadata = { title: TITLE };

export default function MapPage() {
  return <EmptyScreen title={TITLE} text="The map of Tirana arrives here" phase={5} icon={Icon} />;
}
