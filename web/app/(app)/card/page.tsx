import { FileText as Icon } from "lucide-react";
import type { Metadata } from "next";

import { EmptyScreen } from "@/components/app/empty-screen";

const TITLE = "Decision Card";

export const metadata: Metadata = { title: TITLE };

export default function CardPage() {
  return <EmptyScreen title={TITLE} text="One page to share arrives here" phase={7} icon={Icon} />;
}
