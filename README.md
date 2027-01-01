# Roostworth

Roostworth tells an owner or buyer what one specific flat in Tirana could earn on Airbnb. It also shows whether a long-term tenant would pay more. The interface is Next.js, the models run in Python behind FastAPI, and everything runs on one laptop.

## Setup

You need Node 22.12 or newer (22, 24 or 26), Python 3.12 or 3.13, and Git.

macOS and Linux:

```bash
python3.12 -m venv .venv
.venv/bin/python -m pip install -r requirements-dev.txt
cd web && npm ci
```

Windows (PowerShell):

```powershell
py -3.12 -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
cd web
npm ci
```

Copy `.env.example` to `.env`, and put a Groq key into it for the summary in plain words. Without a key, the app shows our standard text. Only the summary reads `.env`: the web app uses the default API address unless `ROOSTWORTH_API_URL` is set in the shell that runs `start.py`.

## Start

From the root, `python start.py` (`python3 start.py` if your computer has no `python` command).
Then open http://127.0.0.1:3000. For the demo, add `--demo`.

## Checks

From the root, with the environment active (`source .venv/bin/activate`, or `.venv\Scripts\Activate.ps1` on Windows):

```bash
ruff check .
ruff format --check .
pytest
```

From `web/`:

```bash
npm run types
npm run lint
npm run typecheck
npm test
npm run build
```

## Data and method

AirROI's free download holds only a small sample of the flats in Tirana, too few to train on alone. So the models learn in two steps:

1. Learn price and nights booked from other European cities, without Tirana.
2. Adapt to Tirana with one half of our Tirana flats. The other half is kept for one final test.

The original files go into `downloads/`. `data/sources.json` lists them.

| Folder | Files |
| --- | --- |
| `downloads/kaggle/` | `listings.parquet` and `past_rates.parquet` from the [AirROI Europe dataset on Kaggle](https://www.kaggle.com/datasets/jasonairroi/airbnb-market-data-europe), licence CC BY-NC 4.0 |
| `downloads/airroi/tirana/`, `belgrade/`, `novi-sad/`, `sofia/`, `skopje/` | Listings Data and Past Calendar Rates (Parquet) of that city from the [AirROI data portal](https://www.airroi.com/data-portal/markets) |
| `downloads/osm/` | `albania-latest-free.gpkg.zip` from Geofabrik |

The originals contain host names. They are never committed: Git ignores `downloads/`.

## Folders

| Folder | What is in it |
| --- | --- |
| `notebook.ipynb`, `notebooks/` | The course notebook and four working notebooks |
| `downloads/` | Original files, ignored by Git |
| `data/` | Cleaned copies, model-ready tables, map data and reference tables |
| `models/` | Model files and `model_report.json` |
| `ml/` | Contract, features, split, pipelines, evaluation |
| `api/` | FastAPI service |
| `tests/` | Python tests |
| `docs/` | Decisions, plan, data dictionary, run book |
| `web/` | Next.js app |
| `.github/workflows/` | Automatic checks |

## Data credits

- AirROI, licence CC BY-NC 4.0
- OpenStreetMap contributors, licence ODbL
- Pragu.al through JavaNews.al

## Results

No results yet.
