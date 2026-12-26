import { BookOpen, Calculator, House, PencilLine, Sparkles } from "lucide-react";

import { Badge } from "@/components/ui/badge";

const SOURCES = {
  entered: { text: "You entered", icon: PencilLine },
  predicted: { text: "Model predicted", icon: Sparkles },
  calculated: { text: "App calculated", icon: Calculator },
  reference: { text: "Reference estimate", icon: BookOpen },
  real: { text: "Real listings", icon: House },
} as const;

export type Source = keyof typeof SOURCES;

export function SourceLabel({ source }: { source: Source }) {
  const { text, icon: Icon } = SOURCES[source];

  return (
    <Badge variant="outline">
      <Icon aria-hidden="true" />
      {text}
    </Badge>
  );
}
