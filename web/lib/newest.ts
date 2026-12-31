// Which answer each panel shows while the flat changes. Only the answers to the newest flat ever replace what is
// on the screen, and all panels change together, so two of them never show different flats as if both were new.

/** The last good answer of a panel, and the input it belongs to. */
export type Shown<T> = { key: string; data: T };
/** What is known about the newest input. */
export type Asked<T> = { data: T | undefined; isFetching: boolean };
/** loading: nothing to show yet. updating: an older answer is shown. failed: the newest input got no answer. */
export type UpdateState = "loading" | "updating" | "current" | "failed";

type AllShown<Panels> = { [Name in keyof Panels]?: Shown<Panels[Name]> };
type AllAsked<Panels> = { [Name in keyof Panels]: Asked<Panels[Name]> };

const names = <Panels>(asked: AllAsked<Panels>) => Object.keys(asked) as (keyof Panels)[];
const isSettled = <Panels>(asked: AllAsked<Panels>) => names(asked).every((name) => !asked[name].isFetching);

/** What to show now. Returns the same object if nothing changes. */
export function newestShown<Panels>(
  key: string,
  shown: AllShown<Panels>,
  asked: AllAsked<Panels>,
): AllShown<Panels> {
  // At the first flat there is nothing old to mix with, so each panel may appear as soon as it can.
  const nothingOld = names(asked).every((name) => (shown[name]?.key ?? key) === key);
  if (!isSettled(asked) && !nothingOld) return shown;
  let next = shown;
  for (const name of names(asked)) {
    const { data } = asked[name];
    if (data !== undefined && shown[name]?.key !== key) next = { ...next, [name]: { key, data } };
  }
  return next;
}

export function updateState<Panels>(
  key: string,
  shown: AllShown<Panels>,
  asked: AllAsked<Panels>,
  name: keyof Panels,
): UpdateState {
  if (shown[name]?.key === key) return "current";
  if (isSettled(asked)) return "failed";
  return shown[name] ? "updating" : "loading";
}
