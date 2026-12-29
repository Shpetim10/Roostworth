import type { Map as MapLibre } from "maplibre-gl";

/** Browsers encode precision-trackpad pinch as Ctrl+wheel; plain two-axis wheel means pan. */
export function wheelDelta(
  event: Pick<WheelEvent, "deltaMode" | "deltaX" | "deltaY" | "ctrlKey">,
  height: number,
) {
  const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? height : 1;
  return { x: event.deltaX * unit, y: event.deltaY * unit, zoom: event.ctrlKey };
}

/** One camera update per animation frame, without taking over scrolling outside the map. */
export function bindMapWheel(map: MapLibre) {
  const element = map.getContainer().parentElement!;
  let frame = 0;
  let pending: { x: number; y: number; zoom: boolean; clientX: number; clientY: number } | undefined;
  const flush = () => {
    frame = 0;
    const value = pending;
    pending = undefined;
    if (!value) return;
    map.stop();
    if (value.zoom) {
      const rect = map.getCanvas().getBoundingClientRect();
      const around = map.unproject([value.clientX - rect.left, value.clientY - rect.top]);
      map.zoomTo(Math.max(map.getMinZoom(), Math.min(map.getMaxZoom(), map.getZoom() - value.y * 0.008)), {
        around,
        duration: 0,
      });
    } else map.panBy([value.x, value.y], { duration: 0 });
  };
  const wheel = (event: WheelEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const value = wheelDelta(event, map.getCanvas().clientHeight);
    // A modifier change starts a different gesture; never reinterpret accumulated pan as zoom.
    if (pending && pending.zoom !== value.zoom) flush();
    pending = {
      ...value,
      x: (pending?.x ?? 0) + value.x,
      y: (pending?.y ?? 0) + value.y,
      clientX: event.clientX,
      clientY: event.clientY,
    };
    if (!frame) frame = requestAnimationFrame(flush);
  };
  element.addEventListener("wheel", wheel, { passive: false, capture: true });
  return () => {
    element.removeEventListener("wheel", wheel, { capture: true });
    cancelAnimationFrame(frame);
    pending = undefined;
  };
}
