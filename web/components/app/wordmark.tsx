import { LogoMark } from "@/components/app/logo";

export function Wordmark() {
  return (
    <span className="flex items-center gap-2">
      <LogoMark />
      <span className="font-display text-xl leading-none">Roostworth</span>
    </span>
  );
}
