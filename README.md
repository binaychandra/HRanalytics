# HR Analytics – All-in-One (LEinFlask)

A Flask web application for **HR Analytics** analysts to pull HR/talent datasets (Workforce and Badges), browse them in the browser, run **data-quality validation**, view summary **stats & charts**, and ask natural-language questions about the data through an **LLM-powered chat assistant** (OpenRouter + LangChain pandas agent) that can answer in text or render charts on the fly.

> **Status:** prototype / proof-of-concept. Several charts use hard-coded sample data and the Flask `secret_key` is hard-coded in source. See [Known issues & limitations](#known-issues--limitations) and [Security notes](#security-notes) before running or sharing this code.

---

## Table of contents

1. [Features](#features)
2. [Architecture and sequence diagrams](#architecture)
3. [Project structure](#project-structure)
4. [Prerequisites](#prerequisites)
5. [Installation](#installation)
6. [Configuration](#configuration)
7. [Running the app](#running-the-app)
8. [User workflow](#user-workflow)
9. [HTTP routes reference](#http-routes-reference)
10. [Module reference](#module-reference)
11. [LLM chat assistant – how it works](#llm-chat-assistant--how-it-works)
12. [Data validation](#data-validation)
13. [Local data store (SQLite)](#local-data-store-sqlite)
14. [Frontend](#frontend)
15. [Known issues & limitations](#known-issues--limitations)
16. [Security notes](#security-notes)
17. [Suggested next steps](#suggested-next-steps)

---

## Features

| Area | What it does |
|------|--------------|
| **Data selection (Home)** | Pick a date range, Service Line / Sub-Service Line and one or more tables. Selections are stored in the Flask session. |
| **Data explorer** | Shows each selected table from the local **SQLite** DB (`database.db`) as a searchable, scrollable [DataTables](https://datatables.net/) grid with a table switcher. |
| **Stats & validation** | Per-table dashboards (Workforce, Badges, Miscellaneous) with KPI cards and Chart.js visualisations (validation stacked bars, rank distribution, month-over-month counts, Pareto by city, badge pillars, etc.). |
| **Data-quality results** | Per-column percentages of nulls, pattern mismatches, dtype issues, unknown values, non-datetime values, negative values and missing columns, read from `temp/validation_sheet.xlsx`. |
| **Chat with your data** | A floating, semi-transparent chat window ("HRAnalyticsBot", opened from the round button at the bottom-right) on the Data and Validation pages. Questions are answered by a LangChain **pandas DataFrame agent** over the currently selected table. Replies are rendered as **formatted Markdown** (headings, lists, tables, code), and on validation pages the bot can also **return a chart** (bar / line / doughnut / scatter) instead of text. |
| **AI-generated insight** | A "Gender Analysis" card on the Workforce page (currently a static placeholder string; the LLM call is commented out). |
| **Performance dashboard** | Placeholder page (image) for an embedded Power BI report. |
| **Fake data generators** | [Faker](https://faker.readthedocs.io/)-based generators for Workforce and Badges datasets for local testing. |

---

## Architecture

```mermaid
flowchart LR
    U[Browser<br/>Bootstrap + jQuery + Chart.js + DataTables] -->|HTTP| F[Flask app<br/>app.py]

    F -->|read_sql| LITE[(SQLite<br/>database.db)]

    F -->|chat_with_df / generate_graphdata<br/>langhelper.py| LC[LangChain<br/>pandas DataFrame agent]
    LC -->|reads table| LITE
    LC -->|Chat Completions| OAI[OpenRouter<br/>model from .env]

    F -->|get_validation_json<br/>utilities/plotting.py| XL[temp/validation_sheet.xlsx<br/>dummy validation results]
```

**Request flow (happy path):**

1. User submits filters on **`/home`** (`/` redirects here) → selections saved in `session` → redirect to **`/workspace`**, which opens the first selected dataset.
2. **`/workspace/<dataset>`** reads the table from **SQLite** (`database.db`) and renders one page with three views, chosen from the right ribbon: **Data**, **Validate** and **Ask Bot**. The left ribbon switches dataset and keeps the chosen view.
3. Chat messages from Ask Bot call **`/get_val_llmresponse`** (text or chart JSON).

### Sequence diagrams

**1. From Home to a filled workspace**

```mermaid
sequenceDiagram
    autonumber
    actor B as Browser
    participant F as Flask app (app.py)
    participant DB as SQLite (database.db)
    participant X as validation_sheet.xlsx

    B->>F: POST /home (dates, datasets)
    F->>F: keep the choices in the session
    F-->>B: redirect to /workspace/first-dataset
    B->>F: GET /workspace/dataset-name
    F->>DB: read the table
    DB-->>F: rows
    F->>X: get_validation_json(dataset)
    X-->>F: % per column and category
    F-->>B: one page with Data, Validate and Ask Bot views
    Note over B: the right ribbon shows one view at a time
```

**2. Asking a question in Ask Bot**

```mermaid
sequenceDiagram
    autonumber
    actor B as Browser (chat_client.js)
    participant F as Flask app (app.py)
    participant L as langhelper.py
    participant AI as OpenRouter
    participant DB as SQLite (database.db)

    B->>F: GET /get_val_llmresponse?msg=...&table_selected=...
    F->>L: generate_graphdata(msg, table)
    L->>DB: read the table
    DB-->>L: rows (first 5 go to the planner)
    L->>AI: planner prompt + sample rows
    AI-->>L: JSON: steps, label, chart_type
    rect rgb(255, 248, 225)
        Note over L,DB: Executor: text -> chat_with_df, chart -> pandas agent
        L->>DB: load the full table
        L->>AI: agent asks for pandas code
        AI-->>L: pandas code
        L->>L: run it, dataframe_sanitizer(), gen_chartdata()
    end
    L-->>F: text or chart data
    F-->>B: JSON {success, chart_type, chart_json_data, text_to_display}
    Note over B: render Markdown or draw a Chart.js chart, offer Add to Validate
```

On a parser or agent error the reply is `success: false, chart_type: "text"` with a short message.

**3. Pinning an answer and downloading the report** (browser only, no server calls)

```mermaid
sequenceDiagram
    autonumber
    actor U as You
    participant C as chat_client.js
    participant P as pinboard.js
    participant S as localStorage
    participant R as report_export.js

    U->>C: Add to Validate
    C->>P: open the dialog
    U->>P: title, size, Save
    P->>S: store the pin (le_pins_dataset, sanitised)
    P-->>U: the card appears on Validate
    U->>R: Download report
    R->>R: copy the Validate panel, turn charts into images
    R-->>U: validation_report_dataset_date.html
```

---

## Project structure

```text
LEinFlask/
├── app.py                     # Main Flask application – all routes
├── requirements.txt           # Python dependencies
├── .env                       # Local env vars (OPENROUTER_API_KEY, …) – should not be committed
├── database.db                # SQLite data store used by the app
├── app.log                    # Debug log written by utilities/langhelper.py
│
├── utilities/
│   ├── __init__.py
│   ├── langhelper.py          # LLM helpers: chat_with_df, generate_graphdata, …
│   ├── plotting.py            # Data builders for dashboard charts (JSON for Chart.js)
│   ├── sqlite_connector.py    # get_db_connection(), push_to_sqlitedb()
│   └── fakedata_generator.py  # Faker generators for badges & workforce
│
├── static/
│   ├── templates/             # Jinja2 templates (Flask template_folder, see app.py)
│   │   ├── lay_side.html          # Base layout: navbar + left dataset ribbon + right view ribbon block
│   │   ├── home.html              # Filter / input page
│   │   ├── workspace.html         # Combined page: Data / Validate / Ask Bot in the middle
│   │   ├── partials/              # Views included by workspace.html
│   │   │   ├── data_panel.html
│   │   │   ├── chat_panel.html
│   │   │   ├── validate_workforce.html
│   │   │   ├── validate_badges.html
│   │   │   └── validate_miscellaneous.html
│   │   ├── dashboard.html         # Performance dashboard placeholder
│   │   ├── survey_display.html    # Pareto chart demo
│   │   └── tempfile.html          # Chart.js snippet scratch file
│   ├── css/                   # Page styles (home, data, validate, layout, chat)
│   ├── js/
│   │   ├── home_script.js     # Date-range picker (defaults to the last month) + dataset checkbox validation
│   │   ├── workspace.js       # Right ribbon: switches Data / Validate / Ask Bot views
│   │   ├── validate_script.js # All Chart.js charts
│   │   ├── chat_client.js     # Ask Bot panel: sends messages to /get_val_llmresponse, "Add to Validate" button
│   │   ├── chat_format.js     # Safe Markdown rendering (marked + DOMPurify) for chat replies
│   │   ├── pinboard.js        # "Add to Validate" dialog + pinned insight cards (localStorage)
│   │   └── report_export.js   # "Download report": Validate view -> self-contained HTML file
│   └── images/                # Icons, avatars, backgrounds
│
├── temp/                      # validation_sheet.xlsx (dummy validation results)
└── tests/                     # (empty)
```

---

## Prerequisites

| Requirement | Notes |
|-------------|-------|
| **Python 3.9** | Pinned `langchain==0.0.304` / `openai==0.27.8` are not compatible with newer LangChain releases. |
| **OpenRouter account** | API key for the chat assistant. |
| Internet access to CDNs | Bootstrap, jQuery, Chart.js, DataTables, Font Awesome, moment.js and daterangepicker are loaded from CDNs. |

---

## Installation

```powershell
# 1. Create and activate a Python 3.9 virtual environment
#    (Python 3.12+ fails: old pinned packages have no wheels and their builds need pkg_resources)
py -3.9 -m venv .venv
.\.venv\Scripts\Activate.ps1

# 2. Install dependencies (or: uv pip install --python .venv\Scripts\python.exe --native-tls -r requirements.txt)
pip install -r requirements.txt
```

---

## Configuration

### Environment variables (`.env`)

`utilities/langhelper.py` calls `load_dotenv(find_dotenv())`, so a `.env` file at the project root is loaded automatically.

| Variable | Required | Purpose |
|----------|----------|---------|
| `OPENROUTER_API_KEY` | Yes (for chat) | OpenRouter API key used by `get_llm()`. |
| `OPENROUTER_MODEL` | Optional | OpenRouter model ID. Defaults to `openai/gpt-4.1-mini`. Select a model that supports tool calling for the pandas agent. |
| `REQUESTS_CA_BUNDLE` | Behind a TLS-inspecting proxy (e.g. Zscaler) | Path to the corporate root CA `.crt` so `requests`/`openai` can verify TLS. |
| `LLMONITOR_APP_ID` | Optional | Used by `LLMonitorCallbackHandler` in `generate_graphdatav2()`. |

Example:

```dotenv
OPENROUTER_API_KEY=<your-openrouter-api-key>
OPENROUTER_MODEL=openai/gpt-4.1-mini
REQUESTS_CA_BUNDLE=C:\path\to\Zscaler Root CA.crt
LLMONITOR_APP_ID=<optional>
```

### Values currently hard-coded in source

| File | Setting |
|------|---------|
| `app.py` | `app.secret_key` (should come from an environment variable), Power BI report URL |
| `utilities/plotting.py` | `temp/validation_sheet.xlsx` (resolved from the project root) |

---

## Running with Docker

Build the image and start the app on port 5001.

```sh
docker build -t leinflask .
docker run --rm -p 127.0.0.1:5001:5001 --env-file .env leinflask
```

Open http://localhost:5001. The image includes the bundled SQLite database and validation workbook. Docker passes the OpenRouter settings from `.env` at startup. Omit `--env-file .env` to run the dashboard without configuring chat.

---

## Running the app

The app uses **relative paths** (`database.db`, `app.log`), so always run it **from the project root**.

```powershell
python app.py
```

or

```powershell
$env:FLASK_APP = "app.py"
flask run --debug
```

Then open <http://127.0.0.1:5000/home>.

> Importing `app.py` imports `utilities.langhelper`, which configures **DEBUG-level logging to `app.log`** for `requests`, `urllib3` and `openai`. This file grows quickly.

---

## User workflow

1. **Home (`/home`)**
   - Choose a **date range** (daterangepicker; submitted as `YYYY-MM-DD:YYYY-MM-DD`). It defaults to the last month (one month back through today).
   - Tick the **datasets** to load with checkboxes: Workforce and Badges (both ticked by default, at least one required).
   - Submit → values stored in `session['start_date']`, `session['end_date']`, `session['tbl_selected']`.
2. **Workspace (`/workspace/<dataset>`)** – one page with a **left ribbon** (datasets: Workforce, Badges, Misc – icon plus name) and a **right ribbon** (views). The selected view is shown in the middle:
   - **Data** – the table in a DataTables grid (search, sort, paging).
   - **Validate** – KPI cards (employee count from unique `GUI`, record count, feature count) and charts specific to the dataset (see [Data validation](#data-validation)). Misc is a cross-table page and only has this view. A toolbar has a **Download report** button, and answers pinned from Ask Bot appear at the bottom under **Pinned insights**.
   - **Ask Bot** – chat about the dataset; it answers in formatted text **or draws a chart**, e.g. *"show a bar chart of employee count by department"*. A **Try asking** strip above the input offers ready-made questions for the dataset: clicking one loads it into the message box (nothing is sent until you press send; the strip can be hidden). The suggestions are defined per dataset in `partials/chat_panel.html`. Each answer has an **Add to Validate** button: a dialog sets the card's title, an optional description, its size (half or full width) and whether to show your question. Cards can be edited, reordered and removed from the Validate view.
   - **Download report** – saves `validation_report_<dataset>_<YYYYMMDD>.html`: the KPIs, validation text, all charts (embedded as images, so the file works offline) and the pinned insights, with the date range from the Home page in the header.
   - The chosen view is kept in the URL (`?view=data|validate|chat`) and when switching datasets. On phones the ribbons become a strip under the navbar and a bottom tab bar.
3. **Performance Dashboard (`/dashboard`)** – placeholder image for a Power BI report.

---

## HTTP routes reference

All routes are defined in [`app.py`](app.py).

### Main application routes

| Route(s) | Methods | Handler | Template | Description |
|----------|---------|---------|----------|-------------|
| `/` | GET | `home` | – | Redirects to `/home`. |
| `/home`, `/home.html` | GET, POST | `hometest` | `home.html` | GET renders the date range + dataset checkboxes; POST keeps only `workforce`/`badges`, stores them in session and redirects to `/workspace` (back to `/home` if none selected). |
| `/workspace` | GET | `workspace_index` | – | Redirects to the first selected dataset (`?view=` is kept); to `/home` if none selected. |
| `/workspace/<dataset>` | GET | `workspace` | `workspace.html` | `dataset` is `workforce`, `badges` or `miscellaneous`; `?view=data\|validate\|chat`. Renders all views of the dataset and the right ribbon switches between them in the browser. 404 for other names; datasets not chosen on `/home` redirect to the first chosen one. |
| `/data`, `/data.html`, `/chat` | GET | `legacy_data` | – | Old addresses; redirect to `/workspace?view=data` (or `chat`). |
| `/stats.html`, `/validation` | GET | `legacy_stats` | – | Old addresses; redirect to `/workspace?view=validate`. |
| `/validate_<dataset>` | GET | `legacy_validate` | – | Old addresses; redirect to `/workspace/<dataset>?view=validate`. |
| `/dashboard`, `/dashboard.html` | GET, POST | `performance_dashboard` | `dashboard.html` | Performance dashboard placeholder (`iframe_url` passed to template). |
| `/survey` | GET, POST | `survey` | `survey_display.html` | Pareto chart demo. |

### AJAX / API routes

| Route | Method | Query params | Returns | Description |
|-------|--------|--------------|---------|-------------|
| `/get_llmresponse` | GET | `msg`, `table_selected` | `text/html` string | Runs `chat_with_df(msg, table_name=table_selected)` – a LangChain pandas agent over the SQLite table. Returns `"ERROR"` on failure. |
| `/get_val_llmresponse` | GET | `msg`, `table_selected` | JSON string | Runs `generate_graphdata(...)`. Response schema below. |

`/get_val_llmresponse` response:

```json
{
  "success": true,
  "chart_type": "bar | line | doughnut | scatter | text",
  "chart_label": "Label shown on the chart or null",
  "chart_json_data": "<stringified Chart.js data object or null>",
  "text_to_display": "Text answer / error message or null"
}
```

`chart_json_data` (when not `null`) is a JSON string in Chart.js `data` format:

```json
{
  "labels": ["Male", "Female"],
  "datasets": [{
    "label": "Gender distribution",
    "data": [560, 440],
    "type": "bar",
    "backgroundColor": ["..."],
    "hoverBackgroundColor": ["..."],
    "borderColor": ["..."]
  }]
}
```

---

## Module reference

### `utilities/sqlite_connector.py`

| Function | Description |
|----------|-------------|
| `get_db_connection()` | Opens `database.db` with `row_factory = sqlite3.Row`. |
| `push_to_sqlitedb(df, db_tblname)` | Writes a DataFrame to SQLite (`if_exists='replace'`). Raises on failure. |

### `utilities/fakedata_generator.py`

| Function | Description |
|----------|-------------|
| `generate_fakedata_badges(num_rows=1000)` | Fake badges data: GUI, BadgeID/Type/Status, Domain, dates, Rank, Service Line, Country/City, Badge Title, Pillar, BadgeEarnedDate. |
| `generate_fakedata_workforce(num_rows=1000)` | Fake workforce data with ~38 HR columns (rank, BU/OU/SMU, SL/SSL, location, dates, gender, age, GUI, …). |
| `upload_to_sqlitedb()` | Stub. |

Example – seed SQLite with fake data:

```python
from utilities.fakedata_generator import generate_fakedata_badges, generate_fakedata_workforce
from utilities.sqlite_connector import push_to_sqlitedb

push_to_sqlitedb(generate_fakedata_badges(), "badges_fake")
push_to_sqlitedb(generate_fakedata_workforce(), "workforce_fake")
```

### `utilities/langhelper.py`

| Function | Used by | Description |
|----------|---------|-------------|
| `chat_with_df(query, table_name=None)` | `/get_llmresponse`, `generate_graphdata` | Loads the SQLite table (or the public Titanic CSV if `table_name` is `None`) and runs a LangChain `create_pandas_dataframe_agent` (`tool-calling`, OpenRouter via `get_llm()`, temperature 0). |
| `generate_graphdata(query, table_name=None)` | `/get_val_llmresponse` | Two-stage "manager → coder" pipeline that returns text or Chart.js data (see below). |
| `gen_chartdata(df_out, label, chart_type)` | `generate_graphdata` | Converts a 2-column DataFrame to a Chart.js `data` JSON string; applies a colour palette for doughnuts. |
| `dataframe_sanitizer(raw_dataframe)` | `generate_graphdata` | Resets named index, orders columns as [non-numeric…, numeric…], casts the first column to `str`. |
| `summary_extractor_from_df(df)` | `/validate_workforce` | Returns a **static** gender-ratio summary (LLM call commented out). |
| `chat_response(text)` | – | Simple `get_llm(max_tokens=50).invoke(text).content` (OpenRouter). |
| `generate_graphdatav2`, `generate_graphdata_one` | – | Earlier experimental versions of `generate_graphdata`. |

### `utilities/plotting.py`

Builds JSON payloads consumed by Chart.js in `validate_script.js`.

| Function | Data source | Output |
|----------|-------------|--------|
| `get_validation_json(table_name)` | `temp/validation_sheet.xlsx` (sheet = `table_name`) | Records: `column, pct_column_notfound, pct_dtype_issue, pct_good_data, pct_neg_values, pct_null_values, pct_pattern_mismatch, pct_value_notdatetime, pct_value_unknown` |
| `badges_get_pillar_dougnutdata()` | SQLite `badges` | `Pillar, cnt_gui, pct_gui` |
| `badges_get_badgecompletion_monthwise()` | Hard-coded | `Month, cnt_gui_badgeinitiated, cnt_gui_badgeawarded` |
| `get_wfrankwise_countmom()` | Hard-coded | Month-wise counts per rank + Grand Total |
| `get_wfrankwise_count()` | Hard-coded | `Rank, count_rank` |
| `get_lst_topdepartment()` | Hard-coded | Top-10 department labels |
| `get_topfive_badgetitle()` | Hard-coded | Top-10 badge labels |

---

## LLM chat assistant – how it works

### Data page (`/get_llmresponse`)

```
User message ──► chat_with_df(msg, table)
                    │  SELECT * FROM <table>  (SQLite)
                    ▼
            LangChain pandas DataFrame agent (tool calling)
                    │  writes & executes pandas code
                    ▼
               Text answer ──► rendered in chat bubble
```

The table name is the dataset of the current workspace page. The workspace Ask Bot panel itself uses `/get_val_llmresponse` (below), so this text-only route is currently unused by the UI.

### Ask Bot (`/get_val_llmresponse`)

The table name is the dataset of the current workspace page (`/workspace/badges` → `badges`).

1. **Planner ("manager") step** – a few-shot `ChatPromptTemplate` (examples use the Titanic dataset) plus the first 5 rows of the table asks the configured OpenRouter model to return, via `StructuredOutputParser`:
   - `steps` – plain-English pandas data-processing steps (no plotting),
   - `label` – short chart label,
   - `chart_type` – one of `bar`, `line`, `doughnut`, `scatter`, `text`.
2. **Executor ("coder") step**
   - If `chart_type == "text"` → falls back to `chat_with_df()` for a textual answer.
   - Otherwise a pandas agent (with `return_intermediate_steps=True`) executes the steps; the last intermediate output is expected to be a DataFrame.
3. **Post-processing** – `dataframe_sanitizer()` → `gen_chartdata()` → JSON response.
4. **Frontend** – `chat_client.js` parses the response and either renders `text_to_display` as Markdown or creates a new `<canvas>` and a Chart.js chart inside the chat bubble.

Errors (parser or agent exceptions) are returned as `success: false, chart_type: "text"` with a truncated error message.

> ⚠️ The pandas agent executes LLM-generated Python code on the server. Only use with trusted users and data.

---

## Data validation

`get_validation_json()` reads pre-computed validation results from `temp/validation_sheet.xlsx` (sheets `workforce` and `badges`). Categories reported per column:

| Field | Meaning |
|-------|---------|
| `pct_good_data` | Values passing all checks |
| `pct_null_values` | Null / missing |
| `pct_pattern_mismatch` | Regex/pattern failures |
| `pct_dtype_issue` | Wrong data type |
| `pct_value_unknown` | Value not in allowed set |
| `pct_value_notdatetime` | Not parseable as datetime |
| `pct_neg_values` | Negative where not allowed |
| `pct_column_notfound` | Column missing from dataset |

In the UI these are drawn as a horizontal stacked bar ("Data Validation Stats"), with issue percentages shown as negative values and good data as positive.

---

## Local data store (SQLite)

`database.db` is the app's data source. Current contents:

| Table | Rows | Cols | Notes |
|-------|------|------|-------|
| `workforce` | 1029 | 35 | IBM-HR-attrition-style columns (Age, Attrition, Department, Gender, GUI, …) |
| `badges` | 1000 | 15 | GUI, BadgeID, BadgeType, BadgeStatus, Domain, Pillar, … |
| `learning`, `lat`, `mct`, `profqual` | 100 each | – | Legacy tables; no longer offered on `/home` and not used by the app |
| `badges_fake` | 1000 | 15 | Output of `generate_fakedata_badges` |
| `workforce_fake` | 1000 | 38 | Output of `generate_fakedata_workforce` |
| `users`, `tptable` | 3 / 2 | – | Test tables |

Pages expect a `GUI` column (unique employee identifier) to compute the "Employee Count" KPI.

---

## Frontend

- **Layout** – `static/templates/lay_side.html` is the base template: Bootstrap navbar (Home, Workspace, Performance Dashboard), a left dataset ribbon (Workforce, Badges, Misc, each with icon and name) and a `{% block ribbon %}` for the right ribbon. Child templates fill `{% block css %}`, `{% block content %}`, `{% block ribbon %}` and `{% block javascript %}`. Pass `show_sidebar=True` / `show_ribbon=True` to show the ribbons.
- **Workspace** – `workspace.html` includes the Data, Validate and Ask Bot panels from `partials/`; `workspace.js` shows the panel picked in the right ribbon, updates `?view=` and re-measures DataTables/charts when a panel becomes visible.
- **Ask Bot** – `partials/chat_panel.html` is a borderless, transparent full-height chat area in the middle portion (your questions in bubbles on the right, the bot's answers on the left); styles are in `static/css/chat_style.css`. `chat_client.js` handles sending (to `/get_val_llmresponse`) and `chat_format.js` turns Markdown replies into sanitised HTML. User text is always HTML-escaped. If the marked/DOMPurify CDN scripts fail to load, replies fall back to plain text with line breaks preserved.
- **Responsive layout** – `lay_side.html` uses a fixed navbar and a `.page-main` content area. On screens ≥768px the validation sidebar is a fixed 100px column; below that it becomes a horizontal strip under the navbar. KPI cards go 2×2 below 992px and chart/card pairs stack. The Home page is a centred card (stacked on phones). Layout variables (`--navbar-h`, `--sidebar-w`) live in `layout_style.css`.
- **Charts** – Chart.js (CDN). Server data is injected into templates as JSON (`json_data`, `json_empdist`, `json_rankwise_empdist`, `json_pillar_data`, `json_badgecompletion_data`, …) and drawn by `validate_script.js` on canvases such as `validationbar`, `doughnutChart`, `line_rankdistribution`, `pareto_citydistribution`, `barchart_badgecompletionpermonth`, `alltable_matchbar`.
- **Pinned insights** – `pinboard.js` stores pins per dataset in the browser's `localStorage` (key `le_pins_<dataset>`: title, description, size, text HTML or Chart.js data), so they survive reloads but are not shared between browsers or users. Stored HTML is sanitised again with DOMPurify before it is shown. Styles are in `static/css/pinboard_style.css`.
- **Report export** – `report_export.js` clones the Validate panel, swaps each `<canvas>` for a PNG `<img>`, drops anything marked `data-export-ignore` (toolbar, card buttons) and wraps it with an inline stylesheet.
- **Tables** – DataTables 1.13 with Bootstrap 5 styling (`scrollX: true`, 25 rows per page by default).
- **Date picker** – moment.js + daterangepicker (`home_script.js`).

---

## Known issues & limitations

- **`/workspace`** redirects to `/home` when the session has no selected tables.
- **Misc** (`/workspace/miscellaneous`) is a cross-table sample page and only has the Validate view.
- **`/home` date range** is saved to the session but not yet applied to any query.
- **Sample data:** many charts and lists use hard-coded values (`utilities/plotting.py`, the misc GUI match chart, gender summary).
- **SQL injection risk:** `/home` now whitelists the dataset names stored in the session, but table names from the `/get_llmresponse` and `/get_val_llmresponse` query params are still interpolated into `SELECT * from {table}`.
- **SQLite connections** are opened in several routes without being closed.
- **Logging:** `langhelper.py` sets global DEBUG logging to `app.log`, which can capture request details.
- **`tests/`** is empty – there is no automated test suite.
- Paths are Windows-style and relative to the project root; run from the root directory.

---

## Security notes

Recommended actions:

1. Keep the OpenRouter key only in `.env` (excluded by `.gitignore`) or Azure Key Vault.
2. Use a strong random `SECRET_KEY` from an environment variable (e.g. `os.getenv("FLASK_SECRET_KEY")`) and disable `debug=True` outside local development.
3. Whitelist table names before building SQL strings.
4. Restrict the LLM pandas agent to trusted users – it executes generated Python code.

---

## Suggested next steps

- Centralise configuration (secrets, URLs, paths) driven by environment variables.
- Apply the `/home` date range to the SQLite queries.
- Replace hard-coded chart data with real aggregations from SQLite.
- Add unit tests (`tests/`) for `plotting`, `dataframe_sanitizer` and `gen_chartdata`, with OpenAI calls mocked.
- Upgrade LangChain/OpenAI SDKs (the pinned `langchain==0.0.304` / `openai==0.27.8` APIs are deprecated).
