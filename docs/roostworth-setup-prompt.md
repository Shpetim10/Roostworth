# Set up the Roostworth repository

You are setting up the empty shell of a two-person machine learning project. Build structure, configuration, brand and page shells. Do not build features, train models or download data.

**Roostworth** tells an owner or buyer what one specific flat in Tirana could earn on Airbnb, and whether a long-term tenant would pay more. The interface is Next.js. The models run in Python behind FastAPI. Everything runs on one laptop, with no deployment, accounts or database.

## Rules for this session

- Work only inside the current folder. Keep every file that is already here.
- If a file's content is given below, use it exactly, unless a check fails because of it. Then make the smallest fix and tell me.
- Do not invent numbers. Empty screens say what will be there and in which phase.
- Do not install anything globally. Do not create a remote repository, push or deploy.
- If a command asks a question, take the default. If a pinned version does not install, use the nearest version that works and tell me.
- If a step fails twice for the same reason, stop and explain the problem instead of working around it.

## Step 1. Check the tools

You need Node 22.12 or newer (22, 24 or 26), Python 3.12 or 3.13, and Git. If one is missing, stop and tell me how to install it on this computer.

Run `git init -b main` if this is not a repository yet.

## Step 2. Folders and root files

```text
.
  CLAUDE.md  README.md  .gitignore  .env.example  .gitattributes
  requirements.txt  requirements-dev.txt  pyproject.toml
  start.py                 starts both services
  train.py  tune.py        stubs
  notebook.ipynb           the notebook for the course
  notebooks/               four working notebooks
  downloads/               original files, ignored by Git
  data/raw/                cleaned copies, no personal columns
  data/processed/          model-ready tables
  data/map/                Tirana streets, water, parks, places
  data/reference/          rent_zones.csv, rent_adjustments.json
  models/                  model files and model_report.json
  ml/                      contract, features, split, pipelines, evaluation
  api/                     FastAPI service
  tests/                   Python tests
  docs/                    decisions, plan, data dictionary, run book
  web/                     Next.js app
  .github/workflows/       automatic checks
```

- Give each empty folder inside `data/` and `models/` a two-line `README.md` that says what belongs there. Create `downloads/` too, but it stays out of Git.
- If `rent_zones.csv` is in the current folder, move it to `data/reference/`. If it is missing, continue and tell me at the end. Move any blueprint PDF and this prompt to `docs/`.
- `.gitattributes`: `* text=auto eol=lf`, and mark `*.parquet`, `*.joblib` and `*.pdf` as binary.
- `.env.example`: `ROOSTWORTH_API_URL=http://127.0.0.1:8000`, `LLM_MODEL=` and `LLM_API_KEY=`, with one comment line each.
- `train.py` and `tune.py`: a docstring and a `main()` that exits with "Not built yet. See phase 3 in docs/plan.md."

**`.gitignore`**

```gitignore
# secrets
.env
.env.*
!.env.example

# original downloads contain host names
downloads/

# python
.venv/
__pycache__/
.pytest_cache/
.ruff_cache/
.ipynb_checkpoints/

# web
node_modules/
.next/
next-env.d.ts
*.tsbuildinfo
playwright-report/
test-results/

.DS_Store
```

**`requirements.txt`**

```text
# Models and data
pandas==3.1.2
pyarrow==27.0.0
scikit-learn==1.10.0
shap==0.54.1
joblib==1.6.0
pandera[pandas]==0.37.1
geopandas==1.2.1
h3==4.5.1
matplotlib==3.11.2
# API
fastapi==0.168.4
uvicorn==0.58.0
pydantic==2.14.4
httpx==0.29.0
```

**`requirements-dev.txt`**

```text
-r requirements.txt
jupyterlab==4.7.0
nbformat==5.11.1
pytest==9.2.0
ruff==0.17.8
```

**`pyproject.toml`**

```toml
[tool.ruff]
line-length = 110
target-version = "py312"
extend-exclude = ["web"]

[tool.ruff.lint]
select = ["E", "F", "I", "UP", "B"]

[tool.pytest.ini_options]
pythonpath = ["."]
testpaths = ["tests"]
```

**`data/reference/rent_adjustments.json`**

```json
{
  "type_factor": { "studio": 0.61, "1+1": 0.87, "2+1": 1.14, "3+1": 1.52 },
  "typical_m2": { "studio": 30, "1+1": 55, "2+1": 80, "3+1": 110 },
  "size": { "rule": "square root of (m2 / typical_m2)", "min": 0.85, "max": 1.15 },
  "features": {
    "unfurnished": 0.87,
    "newly_renovated": 1.10,
    "needs_work": 0.88,
    "extra_bathroom": 1.06,
    "one_bathroom_fewer": 0.94,
    "under_5_years_old": 1.03,
    "built_before_1990s": 0.94,
    "no_elevator_floor_3_4": 0.95,
    "no_elevator_floor_5_up": 0.90,
    "own_parking": 1.08,
    "no_air_conditioning": 0.96,
    "large_terrace": 1.04,
    "good_view": 1.07,
    "sunny_most_of_day": 1.03,
    "hardly_any_sun": 0.96
  },
  "features_combined": { "rule": "multiply", "min": 0.70, "max": 1.25 },
  "range": { "studio": 0.15, "1+1": 0.15, "2+1": 0.20, "3+1": 0.20 },
  "status": "Starting values from published studies. Not learned from our data."
}
```

Create the environment in `.venv` and install `requirements-dev.txt`.

## Step 3. Documents

**`CLAUDE.md`**

```markdown
# Roostworth

Roostworth predicts what one specific flat in Tirana could earn on Airbnb and compares it with a long-term tenant.
Read `docs/decisions.md` and `docs/plan.md` before proposing anything new. Before writing Next.js code, read `web/AGENTS.md`.

## Rules

- Do not add features, packages, endpoints or pages that the task does not name.
- `api/schemas.py` is the contract. After changing it, run `npm run types` in `web/`. Never edit `web/lib/api-types.ts` by hand.
- Inputs the models may never see: reviews, ratings, superhost, guest favourite, last-90-day figures, revenue, host response, any text.
- Never open the test set. Only the final test script may.
- Money is calculated only in `web/lib/finance.ts`. Rent estimates come only from the API.
- Every number on screen has a unit, a range if it is predicted, and one source label: You entered, Model predicted, App calculated, Reference estimate.
- Use shadcn/ui as installed. Use theme variables in components, never hex colours.
- Everything except the LLM summary must work with the wifi off. No fonts, scripts or map tiles from the internet.
- Never write "guaranteed", "you will earn" or an invented figure in the interface.
- Files in `downloads/` contain host names. Never commit them or copy personal columns out of them.
- Run the checks before saying a task is done. If one fails, say so.

## Commands

- Start both services: `python start.py`. For the demo: `python start.py --demo`
- Python checks, from the root: `ruff check .`, `ruff format --check .`, `pytest`
- Web checks, from `web/`: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`
```

**`docs/decisions.md`**

```markdown
# Decisions

| Date | Decision | Reason |
| --- | --- | --- |
| 23 Dec 2026 | The project is called Roostworth | "Roost", a place to settle, plus "worth" |
| 23 Dec 2026 | Next.js for the whole interface, FastAPI for the models | Approved by the instructor. No Streamlit |
| 23 Dec 2026 | No deployment, accounts or database for now | Not needed for the course. The app runs on one laptop |
| 23 Dec 2026 | Homepage, dark theme and long-term rent estimator are all in | The agents carry the extra work |
| 23 Dec 2026 | AirROI snapshot of 30 November 2026 | The current one. Licence CC BY-NC 4.0 |
| 23 Dec 2026 | No models that read text. A small LLM only words finished numbers | Scope |
| 23 Dec 2026 | Test set: 20% of flats, whole H3 resolution 8 hexagons | Flats in one building stay on the same side |
| 23 Dec 2026 | Baseline: median price for the same bedrooms in the hexagon, then in the ring around it, then in the city | A test flat's own hexagon has no training listings |
| 23 Dec 2026 | The nights model is tested with the price ratio set to 1 | A new flat has no real price yet |
```

**`docs/plan.md`**

```markdown
# Plan to 5 January 2027

| Phase | What | Who | Dates |
| --- | --- | --- | --- |
| 0 | Repository, rules, checks | Both | 24 Dec |
| 1 | Data: download, loader, contract | A | 24 to 25 Dec |
| 2 | Brand system and app shell | B | 24 to 25 Dec |
| 3 | Price and nights models | A | 26 to 29 Dec |
| 4 | API. Contract frozen on 27 Dec | A, contract with B | 27 to 29 Dec |
| 5 | Map and Simulator | B | 26 to 30 Dec |
| 6 | Season, rhythms, segments | A | 30 to 31 Dec |
| 7 | Guess, Accuracy, Decision Card, summary | B, summary by A | 31 Dec to 2 Jan |
| 8 | Long-term rent | Both | 1 to 2 Jan |
| 9 | Final test, homepage, demo | Both | 2 to 5 Jan |
```

- `docs/data.md`: a table with the headers Column, Source, Meaning, Unit, Allowed as model input. Leave it empty. Below it, credit the sources: AirROI (CC BY-NC 4.0), OpenStreetMap contributors (ODbL), Pragu.al through JavaNews.al.
- `docs/runbook.md`: headings for "The app does not start", "The API does not answer", "The summary is missing" and "Demo day", each with one line saying "To write in phase 9".
- `README.md`: what Roostworth does in three sentences, setup for macOS/Linux and for Windows, how to start it, how to run the checks, the folder overview, the data credits, and a "Results" heading that says "No results yet".

## Step 4. Python shell

`ml/` contains one file per job: `load.py`, `contract.py`, `features.py`, `split.py`, `baseline.py`, `pipelines.py`, `ranges.py`, `income.py`, `reasons.py`, `season.py`, `clusters.py` and `evaluate.py`. Each has only a docstring: what it will do, its input and its output. Use `docs/decisions.md` for the baseline, the split and the nights model. Add `ml/__init__.py` and `api/__init__.py`.

**`api/schemas.py`**

```python
from pydantic import BaseModel


class Health(BaseModel):
    status: str
    model_version: str | None
    data_date: str | None


class ApiError(BaseModel):
    code: str
    message: str
    field: str | None
```

**`api/main.py`**

```python
"""Prediction service. Loads saved models at start-up and never trains."""

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from api.schemas import ApiError, Health

app = FastAPI(title="Roostworth API", version="0.1.0")

STUBS = {
    "/predict": 4,
    "/predict-grid": 4,
    "/season": 6,
    "/segment": 6,
    "/similar": 4,
    "/rent-estimate": 8,
    "/explain": 7,
}


@app.get("/health")
def health() -> Health:
    return Health(status="ok", model_version=None, data_date=None)


def _not_built(path: str, phase: int):
    async def endpoint(_: Request) -> JSONResponse:
        error = ApiError(code="not_built", message=f"{path} arrives in phase {phase}.", field=None)
        return JSONResponse(error.model_dump(), status_code=501)

    return endpoint


for _path, _phase in STUBS.items():
    app.add_api_route(
        _path, _not_built(_path, _phase), methods=["POST"], responses={501: {"model": ApiError}}
    )
app.add_api_route("/quiz", _not_built("/quiz", 7), methods=["GET"], responses={501: {"model": ApiError}})
```

**`tests/test_api.py`**

```python
from fastapi.testclient import TestClient

from api.main import app

client = TestClient(app)


def test_health():
    assert client.get("/health").json()["status"] == "ok"


def test_stub_says_it_is_not_built():
    response = client.post("/predict", json={})
    assert response.status_code == 501
    assert response.json()["code"] == "not_built"
```

**`tests/test_reference.py`**

```python
"""The hand-made rent table must stay complete."""

import csv
from pathlib import Path

import pytest

PATH = Path("data/reference/rent_zones.csv")


@pytest.mark.skipif(not PATH.exists(), reason="rent_zones.csv is not here yet")
def test_rent_zones_are_complete():
    with PATH.open(encoding="utf-8-sig", newline="") as file:
        rows = list(csv.DictReader(file))
    assert len(rows) == 54
    assert {row["cluster"] for row in rows} == set("ABCDE")
    assert all(300 <= int(row["median_rent_eur"]) <= 1000 for row in rows)
```

**`start.py`**

```python
"""Start the prediction service and the web app together.

python start.py          development, reloads on change
python start.py --demo   builds first, then runs the fast production version
"""

import os
import shutil
import signal
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent
WEB = ROOT / "web"
WINDOWS = os.name == "nt"
PYTHON = ROOT / ".venv" / ("Scripts/python.exe" if WINDOWS else "bin/python")
NPM = shutil.which("npm")


def stop(process: subprocess.Popen) -> None:
    if process.poll() is not None:
        return
    if WINDOWS:
        subprocess.run(["taskkill", "/F", "/T", "/PID", str(process.pid)], capture_output=True)
    else:
        os.killpg(process.pid, signal.SIGTERM)


def main() -> int:
    if not PYTHON.exists():
        sys.exit("No .venv found. Follow the setup steps in README.md first.")
    if NPM is None or not (WEB / "node_modules").exists():
        sys.exit("Web packages are missing. Run: cd web && npm install")

    demo = "--demo" in sys.argv
    if demo:
        subprocess.run([NPM, "run", "build"], cwd=WEB, check=True)

    api = [str(PYTHON), "-m", "uvicorn", "api.main:app", "--host", "127.0.0.1", "--port", "8000"]
    web = [NPM, "run", "start" if demo else "dev", "--", "--hostname", "127.0.0.1", "--port", "3000"]
    options = {} if WINDOWS else {"start_new_session": True}
    processes = [
        subprocess.Popen(api if demo else [*api, "--reload"], cwd=ROOT, **options),
        subprocess.Popen(web, cwd=WEB, **options),
    ]
    print("\nRoostworth is starting on http://127.0.0.1:3000  (Ctrl+C stops both)\n")
    try:
        while all(process.poll() is None for process in processes):
            time.sleep(0.5)
        return 1
    except KeyboardInterrupt:
        return 0
    finally:
        for process in processes:
            stop(process)


if __name__ == "__main__":
    sys.exit(main())
```

## Step 5. Notebooks

Create them with `nbformat`, not by hand. Each starts with a title, one line on its goal, and a setup cell with the imports, the project root and a fixed seed of 42. After that, use a markdown heading and one empty code cell per section. No outputs, and no code that pretends to have results.

| File | Sections |
| --- | --- |
| `notebook.ipynb` | Question and user, Data and licence, Data contract, First look, Baseline, Models, Final test with ranges, Where it fails, Limits, Conclusion |
| `notebooks/01_data_check.ipynb` | Row counts, Units and currency, Missing values, Twenty listings by eye, Suspicious calendars |
| `notebooks/02_features.ipynb` | Hexagons, Distance to Skanderbeg Square, Nearby places, Allowed and banned inputs |
| `notebooks/03_price_and_nights.ipynb` | Split, Baseline, Three models, Nights model, Ranges, Income, Reasons, Leak check |
| `notebooks/04_season_rhythms_segments.ipynb` | Months, Rhythms, Segments, Are the groups stable |

## Step 6. Web app

From the project root:

```bash
npx create-next-app@16.5.3 web --ts --tailwind --eslint --app --no-src-dir --import-alias "@/*" --use-npm --disable-git --no-agent-feedback --yes
cd web
npm install maplibre-gl@6.23.1 h3-js@4.5.0 recharts@3.11.3 zod@4.6.7 @tanstack/react-query@5.108.9 next-themes@0.4.6 geist@1.10.0 @fontsource/dm-serif-display@5.3.1
npm install -D @types/node@22 vitest@5.1.2 openapi-typescript@7.13.0 @playwright/test@1.66.1 prettier@3.10.3 prettier-plugin-tailwindcss@0.8.1
npx shadcn@4.24.1 init --defaults
npx shadcn@4.24.1 add button card badge input label field select checkbox slider toggle-group tabs table chart sidebar sheet skeleton empty alert accordion tooltip separator dropdown-menu --yes
```

- Keep TypeScript on version 5. `openapi-typescript` does not support 6 or 7 yet.
- `@types/node@22` must be installed together with Vitest, or npm reports a conflict.
- Keep `web/AGENTS.md`. Read it before writing Next.js code.
- Do not edit files in `web/components/ui`.
- Add these scripts to `web/package.json`: `"typecheck": "next typegen && tsc --noEmit"`, `"test": "vitest run"`, `"format": "prettier --write ."`, and `"types"`, which exports the API description to `api/openapi.json` with the project's Python and then runs `openapi-typescript` to write `web/lib/api-types.ts`. Make `types` work on Windows too, for example with a small Node script.

## Step 7. Brand

Roostworth looks like a careful property investment firm: calm, exact, lots of white space. Burgundy leads. Champagne is only a thin accent.

After `shadcn init`, open `web/app/globals.css`. Replace the values inside `:root` and `.dark` with the ones below, and keep every other line that shadcn generated.

```css
:root {
  --radius: 0.625rem;
  --background: #FFFFFF;
  --foreground: #24161A;
  --card: #FFFFFF;
  --card-foreground: #24161A;
  --popover: #FFFFFF;
  --popover-foreground: #24161A;
  --primary: #681F35;
  --primary-foreground: #FFFFFF;
  --secondary: #F8F6F3;
  --secondary-foreground: #401522;
  --muted: #F8F6F3;
  --muted-foreground: #6F645C;
  --accent: #F3ECE6;
  --accent-foreground: #401522;
  --destructive: #B83A1C;
  --border: #E9E2DC;
  --input: #DDD3CB;
  --ring: #A0566B;
  --chart-1: #93304C;
  --chart-2: #B98A46;
  --chart-3: #A69A91;
  --chart-4: #718B78;
  --chart-5: #401522;
  --sidebar: #F8F6F3;
  --sidebar-foreground: #24161A;
  --sidebar-primary: #681F35;
  --sidebar-primary-foreground: #FFFFFF;
  --sidebar-accent: #EFE6DF;
  --sidebar-accent-foreground: #401522;
  --sidebar-border: #E9E2DC;
  --sidebar-ring: #A0566B;
  --positive: #4C6853;
  --positive-foreground: #FFFFFF;
  --highlight: #C6A477;
  --highlight-foreground: #7E5F33;
}
```

```css
.dark {
  --background: #220E16;
  --foreground: #F6EFEA;
  --card: #2F1620;
  --card-foreground: #F6EFEA;
  --popover: #3C1F2A;
  --popover-foreground: #F6EFEA;
  --primary: #B9546F;
  --primary-foreground: #FFFFFF;
  --secondary: #3C1F2A;
  --secondary-foreground: #F6EFEA;
  --muted: #3C1F2A;
  --muted-foreground: #BCADA6;
  --accent: #4B2634;
  --accent-foreground: #F6EFEA;
  --destructive: #F0957A;
  --border: rgba(255,255,255,.10);
  --input: rgba(255,255,255,.16);
  --ring: #C6A477;
  --chart-1: #BF5673;
  --chart-2: #B98A46;
  --chart-3: #8F817A;
  --chart-4: #9DB8A4;
  --chart-5: #E3A3B2;
  --sidebar: #2A121B;
  --sidebar-foreground: #F6EFEA;
  --sidebar-primary: #B9546F;
  --sidebar-primary-foreground: #FFFFFF;
  --sidebar-accent: #44212E;
  --sidebar-accent-foreground: #F6EFEA;
  --sidebar-border: rgba(255,255,255,.10);
  --sidebar-ring: #C6A477;
  --positive: #9DB8A4;
  --positive-foreground: #220E16;
  --highlight: #C6A477;
  --highlight-foreground: #D9BD94;
}
```

Add these lines inside the existing `@theme inline` block. Replace existing lines with the same name:

```css
  --font-sans: var(--font-geist-sans);
  --font-mono: var(--font-geist-mono);
  --font-display: "DM Serif Display", Georgia, serif;
  --color-positive: var(--positive);
  --color-positive-foreground: var(--positive-foreground);
  --color-highlight: var(--highlight);
  --color-highlight-foreground: var(--highlight-foreground);
```

**Fonts must work without internet.** Remove every import from `next/font/google`. If shadcn added its own font lines to the layout, replace them with the ones here. Keep other providers that shadcn needs, such as the tooltip provider.

**`web/app/layout.tsx`**

```tsx
import type { Metadata } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import { ThemeProvider } from "next-themes";
import "@fontsource/dm-serif-display/400.css";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Roostworth", template: "%s | Roostworth" },
  description: "What one flat in Tirana could earn on Airbnb, and whether a long-term tenant would pay more.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${GeistSans.variable} ${GeistMono.variable} h-full antialiased`}>
      <body className="min-h-full">
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
```

**`web/components/app/logo.tsx`**

```tsx
export function LogoMark({ className = "size-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true" className={className}>
      <polygon points="34.7,11.5 34.7,28.5 20.0,37.0 5.3,28.5 5.3,11.5 20.0,3.0" fill="none" strokeWidth="2.6" className="stroke-primary dark:stroke-foreground" />
      <polygon points="27.4,21.2 27.4,29.8 20.0,34.1 12.6,29.8 12.6,21.2 20.0,16.9" className="fill-highlight" />
    </svg>
  );
}
```

**`web/app/icon.svg`**

```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40">
  <polygon points="34.7,11.5 34.7,28.5 20.0,37.0 5.3,28.5 5.3,11.5 20.0,3.0" fill="none" stroke="#681F35" stroke-width="3"/>
  <polygon points="27.4,21.2 27.4,29.8 20.0,34.1 12.6,29.8 12.6,21.2 20.0,16.9" fill="#C6A477"/>
</svg>
```

Delete the template's `favicon.ico` and the unused images in `web/public`.

Type rules: `font-display` only for page titles and the wordmark. Everything else uses the sans font. Money and percentages use `tabular-nums`.

## Step 8. Page shells

Use two route groups that share the root layout: `app/(site)` for the homepage and `app/(app)` for the screens.

Build these shared pieces in `web/components/app`:

- `wordmark.tsx`: the logo mark and "Roostworth" in the display font.
- `theme-switch.tsx`: a dropdown with Light, Dark and System. It must not cause a hydration warning.
- `app-sidebar.tsx`: the shadcn sidebar with Map, Simulator, Guess the price, Decision Card and Accuracy, in this order. It turns into a sheet on phones.
- `source-label.tsx`: a badge with an icon and one of four texts: You entered, Model predicted, App calculated, Reference estimate.
- `number-card.tsx`: title, value, unit, optional range and a source label. Without a value it shows a skeleton. Do not use it on a page yet.

| Address | Title | Empty state text | Phase |
| --- | --- | --- | --- |
| `/` | What would this flat earn in Tirana? | No empty state, see below | 9 |
| `/map` | Where would this flat earn most? | The map of Tirana arrives here | 5 |
| `/simulate` | What would this flat earn? | Price, nights and profit arrive here | 5 |
| `/guess` | Guess the price | A real flat to guess arrives here | 7 |
| `/card` | Decision Card | One page to share arrives here | 7 |
| `/model` | How accurate is it? | Test results arrive here | 7 |

The homepage has a header (wordmark, Map, Simulator, Guess the price, How accurate is it?, theme switch, a "Test your flat" button to `/simulate`), the title, one sentence, the same button, and a footer with the data credits and "Estimates, not financial advice". No figures, quotes or customer logos.

Give every page a title through `metadata`. Every screen needs a visible keyboard focus and must work at 375 pixels wide.

**`web/app/api/[...path]/route.ts`**

```ts
const API_URL = process.env.ROOSTWORTH_API_URL ?? "http://127.0.0.1:8000";

async function forward(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  try {
    const response = await fetch(`${API_URL}/${path.map(encodeURIComponent).join("/")}`, {
      method: request.method,
      headers: { "content-type": "application/json" },
      body: request.method === "GET" ? undefined : await request.text(),
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
    return new Response(await response.text(), {
      status: response.status,
      headers: { "content-type": "application/json" },
    });
  } catch {
    return Response.json(
      { code: "service_unavailable", message: "The prediction service is not running.", field: null },
      { status: 503 },
    );
  }
}

export { forward as GET, forward as POST };
```

**`web/lib/finance.cases.json`**

```json
{
  "note": "Worked examples. Tests must match to the cent. Shares run from 0 to 1.",
  "defaults": { "tax": 0.15, "emptyWeeks": 0.05, "ownerCosts": 300 },
  "airbnbProfit": [
    { "rate": 55, "nights": 0.52, "costs": 3200, "expected": 5673.15 },
    { "rate": 49.5, "nights": 0.416, "costs": 3680, "expected": 2708.67 }
  ],
  "rentProfit": [
    { "monthlyRent": 830, "expected": 7742.70 },
    { "monthlyRent": 900, "expected": 8421.00 },
    { "monthlyRent": 1050, "expected": 9874.50 }
  ],
  "breakEvenNights": [
    { "monthlyRent": 830, "rate": 55, "costs": 3200, "expected": 0.6413 },
    { "monthlyRent": 900, "rate": 55, "costs": 3200, "expected": 0.6810 },
    { "monthlyRent": 1050, "rate": 55, "costs": 3200, "expected": 0.7662 }
  ],
  "paybackYears": [
    { "purchasePrice": 180000, "profit": 5673.15, "expected": 31.73 },
    { "purchasePrice": 180000, "profit": 7742.70, "expected": 23.25 }
  ],
  "emptyMonths": [{ "from": 900, "to": 1050, "expected": 1.7143 }]
}
```

- `web/lib/finance.ts`: only a comment that names the functions to come: `airbnbProfit`, `rentProfit`, `breakEvenNights`, `paybackYears`, `emptyMonths`. The formulas are phase 5 work and need a person's review.
- `web/lib/finance.test.ts`: one `test.todo` for each group in `finance.cases.json`.
- `web/lib/format.ts`: `euro`, `percent` and `range`, for English and Albanian, with tests. These are real functions.

## Step 9. Automatic checks

`.github/workflows/checks.yml` runs on pull requests and on pushes to `main`, with three jobs: Python (install, `ruff check`, `ruff format --check`, `pytest`), web (`npm ci`, lint, typecheck, test, build) and a secret scan. Look up the current major version of each action before you write it. Start with:

```yaml
name: checks
on:
  pull_request:
  push:
    branches: [main]
```

## Step 10. Prove that it works

Run all of these and fix what fails:

1. `ruff check .`, `ruff format --check .` and `pytest` from the root.
2. `npm run types`, `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` in `web/`.
3. Start `python start.py`. All six pages answer with status 200. `/api/health` returns `"status":"ok"`. A POST to `/api/predict` returns 501 with the code `not_built`.
4. If you can take screenshots, look at the homepage and `/simulate` in light and dark, at 1280 and at 375 pixels wide.
5. Stop `start.py` with Ctrl+C and confirm that ports 3000 and 8000 are free.
6. Repeat step 3 with `python start.py --demo`.
7. Search `web/app` and `web/components/app`: no `next/font/google`, and no hex colours outside `globals.css` and `icon.svg`.
8. `git status` lists nothing from `.env`, `.venv`, `downloads` or `node_modules`.

Then make one local commit: `Set up the Roostworth repository`.

## Step 11. Report

Tell me briefly:

- which checks passed and which did not
- where you departed from this prompt, and why
- what you need from me
- the exact command to start the app on this computer
