export function LogoMark({ className = "size-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true" className={className}>
      <polygon points="34.7,11.5 34.7,28.5 20.0,37.0 5.3,28.5 5.3,11.5 20.0,3.0" fill="none" strokeWidth="2.6" className="stroke-primary dark:stroke-foreground" />
      <polygon points="27.4,21.2 27.4,29.8 20.0,34.1 12.6,29.8 12.6,21.2 20.0,16.9" className="fill-highlight" />
    </svg>
  );
}
