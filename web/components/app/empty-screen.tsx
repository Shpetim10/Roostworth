import type { LucideIcon } from "lucide-react";

import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";

type EmptyScreenProps = { title: string; text: string; phase: number; icon: LucideIcon };

export function EmptyScreen({ title, text, phase, icon: Icon }: EmptyScreenProps) {
  return (
    <>
      <h1 className="font-display text-3xl text-balance">{title}</h1>
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Icon aria-hidden="true" />
          </EmptyMedia>
          <EmptyTitle>{text}</EmptyTitle>
          <EmptyDescription>Planned for phase {phase}.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    </>
  );
}
