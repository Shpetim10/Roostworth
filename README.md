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

`.env.example` lists the settings. Nothing reads a `.env` file yet: the web app uses the default API address unless `ROOSTWORTH_API_URL` is set in the shell that runs `start.py`.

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
