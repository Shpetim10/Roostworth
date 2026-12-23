import { Target as Icon } from "lucide-react";
import type { Metadata } from "next";

import { EmptyScreen } from "@/components/app/empty-screen";

const TITLE = "How accurate is it?";

export const metadata: Metadata = { title: TITLE };

export default function ModelPage() {
  return <EmptyScreen title={TITLE} text="Test results arrive here" phase={7} icon={Icon} />;
}
