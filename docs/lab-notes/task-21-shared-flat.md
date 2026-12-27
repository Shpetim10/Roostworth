# Task 21: share one flat across all screens (27 December 2026)

`web/lib/flat.ts` holds the Zod schema, the address, the share link and the storage. `web/components/app/flat-provider.tsx` holds `useFlat()`, `useMoney()` and `FlatProvider`, which opens share links.

## Where things live

| What | Where |
| --- | --- |
| Flat and pin | After the `?`. An address without them is the default flat without a pin |
| Money | `localStorage`, key `roostworth-money`. If that is blocked or full, only until the page is reloaded |
| Share link | Both after the `#`. On opening, the flat moves behind the `?`, the money into the browser, and the `#` disappears |

## Choices

- **Each field is checked alone.** One broken value gets its default and the others stay. A broken pin is no pin. One unknown amenity makes the whole list the default list.
- **Every change is one step for Back.** Changes less than a second apart, such as a dragged slider, are one step together.
- **Values outside the limits change nothing,** in `setFlat`, `setPin` and `setMoney`.
- **`professional_management` is not in the address,** because the app always sends it empty (decision of 26 December, task 16).
- **Owner costs are empty until typed.** The default of 300 belongs to `finance.ts` (task 32).
- **A share link replaces the money already in the browser,** so that the card looks the same as for the sender.

## Other files that had to change

- `web/app/(app)/layout.tsx`: puts `FlatProvider` around all screens.
- `web/components/app/app-sidebar.tsx`: its links now carry the flat. Without that, every click on another screen would go back to the default flat.

## How it was checked

- Unit tests in `web/lib/flat.test.ts`. One compares the limits with `api/openapi.json`, so it fails if the contract changes and the schema does not.
- Reload, Back, Forward, share links, two tabs and blocked storage were tried in Chromium with a temporary page, on the development and the production server. No request, server log or console line contained the money. That page and its script are not in the repository.

## Good to know for later tasks

- **Every component that uses `useFlat()` needs a `<Suspense>` around it,** otherwise `npm run build` fails. The development server does not complain.
- Text fields need their own draft while typing. The address is updated slightly later, and refuses values outside the limits.
- A link to another screen: `linkTo("/simulate")` from `useFlat()`. With a new pin (task 35): `placeToQuery({ flat, pin })`.
- Copy link (task 69): `shareLink(window.location.origin + "/card", { flat, pin }, money)`.
- Never print money with `console.log`.
- The homepage has no flat. Going there and on to a screen starts with the default flat. The money stays.
- The installed Playwright has no matching browser yet. Task 22 needs `npx playwright install chromium`.
