# Eruditio Data Hub

Local MVP for the Eruditio spreadsheet processing workflow.

The interface uses the supplied Eruditio logo in `frontend/eruditio.png` and an
orange, green and yellow palette inspired by [eruditio.co.za](https://eruditio.co.za/). The logo is
stored locally so the application does not need to request it from the website at runtime. Typography follows the existing
Untitled UI-inspired Inter theme.

## Run locally

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
py run.py
```

Open http://127.0.0.1:8000. Upload `.xlsx` workbooks to run the background validation/import flow. Data is stored in `data/eruditio.db`, original uploads in `data/uploads/`, and duplicate records are ignored using `id_number + session_number`.

On first local launch, create the administrator account on the sign-in screen. In production,
copy the settings from `.env.example` into the hosting platform's secret/environment settings.
Production startup fails closed unless authentication, a 14+ character admin password, and an
explicit HTTPS origin are configured. Terminate TLS at a trusted reverse proxy and persist the
`data/` directory. Never commit `.env` or the SQLite database.

For the current Vercel, Supabase and GitHub readiness status, deployment blockers and migration
sequence, see [DEPLOYMENT.md](DEPLOYMENT.md). The current app still uses local SQLite and local
workbook storage; adding hosting credentials alone does not make it safe to deploy serverlessly.

## Datasets

Use the **Dataset** selector above the dashboard to switch between independent programmes.
Your selection is remembered in this browser. Existing data is migrated automatically to
**Financial Education Trainning** without changing record or import IDs.

1. Select **New import** and choose an existing dataset or **Create a new dataset**.
2. Select an `.xlsx` workbook. For a new dataset, enter its name.
3. Review the column mapping. Standard learner-template headers are recognised automatically;
   differently named columns can be mapped to learner, identity, date, province, session, and
   assessment fields. Learner name, ID number, session date, and province mappings are required.
   Extra columns are retained in record details; they do not become separate dashboard metrics.
   If two columns are suggested for the same learner field, the conflicting columns are
   highlighted. Choose the correct column and keep the other as an extra or map it elsewhere.
4. Select **Import workbook**. The app selects the destination dataset and processes the workbook.
   A progress window shows the percentage of rows checked, followed by a saving phase and the
   final result. You can continue in the background while processing finishes.

Switching datasets updates KPI counts, the session-date chart, imports, validation issues,
record browsing, exports, and the Power BI connection URL. **Clean records**, **Cancel active import**,
and **Reset local data** affect only the selected dataset. Reset clears its contents but keeps
the dataset available. A workbook can be imported into multiple datasets; duplicate checks are
local to each dataset. Re-uploading the same filename replaces that import only in its destination
dataset, so use different filenames when appending different workbooks to one dataset.

Dataset-aware API routes accept `dataset_id` as a query parameter. Omitting it selects the
original `default` dataset, never all datasets. `GET /api/datasets` lists datasets,
`POST /api/datasets` creates one with `{"name":"Programme name"}`, and
`POST /api/imports/preview` returns source columns, suggested mappings, and required fields.
Uploads accept a multipart `mapping_json` object mapping source header names to learner field names.
Map a source to an empty string to retain it only as an extra field.

This is dataset organisation within the local app, not authentication or user-access isolation.

### Splitting combined names

On import, map a combined name column (for example **Full name** or **Name & Surname**)
to **learner name**, or a facilitator's combined column to **facilitator name**.
When the corresponding surname is empty, the last word becomes the surname and all
preceding words remain in the name column: **Mary Jane Smith** becomes **Mary Jane**
and **Smith**. Separate, non-empty surnames are never overwritten. Blank or single-word
names are left unchanged. Original workbook values remain in the stored source data.

For existing datasets, select **Split names** in **Data quality**. Review the counts,
then select **Split names** in the dialog to update the selected dataset only.
This operates on all its records, not just the dashboard preview, and is safe to repeat.
Names are not changed automatically on server startup.
Compound surnames and surname-first names cannot be reliably inferred; review these
using **Edit record**. Names split by an older app version that already have a surname
are preserved and must be corrected manually if needed.

`GET /api/records/split-names?dataset_id=...` previews counts without writing;
`POST` to the same URL applies the split. Record details expose `learner_name`,
`learner_surname`, `facilitator_name`, and `facilitator_surname` separately.

The API surface is intentionally modular: `/api/imports`, `/api/records`, `/api/stats`, and downloadable `/api/imports/{id}/errors.csv` share the same frontend contract in local SQLite mode or when configured with `DATABASE_URL` for Postgres. Supabase Storage and durable import jobs still require separate setup; see [DEPLOYMENT.md](DEPLOYMENT.md).

Dashboard typography uses Untitled UI's Inter font for headings, metrics, tables, controls,
and dialogs, with shared font tokens in `frontend/typography.css`. Inter is loaded from
Google Fonts; system sans-serif fonts provide a fallback if the font service is unavailable.

Buttons provide in-app tooltips on hover and keyboard focus. Cleaning, resetting, and
discarding unsaved edits use in-page confirmation controls rather than native browser
alerts, prompts, or confirmation dialogs. Cancel or press Escape to leave data unchanged.

## Forms

The **Forms** link opens a window within the app for editable HTML versions of supplied original
forms. Close the window to return to the dashboard.
It is separate from the existing **Capture forms** feature. The Bubomi pre- and post-assessment
can be completed with blank answers and printed or saved as a PDF from the browser. Enter a typed
signature or upload a PNG, JPEG or WebP signature image (up to 5 MB). Images are processed locally
to remove light, plain backgrounds, including off-white paper; check the preview, as complex
backgrounds and shadows may remain. Remove the image
to return to the typed signature. Select a marked answer again to clear it. Course rating comments
wrap within the original boxes; shorten any comment flagged as too long before printing. Responses
are not stored in the application and are lost when
the app is refreshed or closed.

## Viewing and browsing records

Click any recent learner row to open its full record details. **View all** loads the complete
records list, including records beyond the dashboard's 5,000-record preview limit. Search any
field, browse 50 records per page, and click a row to inspect it. Use **Previous record** and
**Next record** to browse the current search results, or **Back to all records** to return to
the same search and page. Record rows also open with Enter or Space when focused.
Use **First**, **Last**, or **Go to record/page** to jump directly within the current
search results. Record positions start at 1 and are separate from workbook record numbers.
Invalid jump numbers show an inline message rather than a browser popup.
Select **Duplicate matches** in Data quality to inspect duplicate import rows and expand
their captured record details. Select **Sectors represented** to see all sector names and
record counts. Both views use only the selected dataset.

Record details and expanded duplicate matches share a two-column layout with labels above
white outlined value boxes, starting with learner name and surname in the editor's field order.
Additional workbook/source/system fields are retained below.
The record editor uses matching two-column labelled inputs. Both layouts stack into one
column on smaller screens.

The existing **Edit record** action remains available from the detail viewer.
Learner names and assessment values use neutral text colours. Assessment percentages are
displayed to two decimal places in the dashboard and record details without changing stored values.
The records API accepts `limit` (1–5,000) and `offset` (zero or greater) for pagination.
Stored, cleaned values take precedence over original workbook values in record responses.

Run the record browsing regression tests with `python -m unittest discover -s tests -v`.

## Recycle bin

Deleting an individual record from **View all records** or record details moves it
to the selected dataset's **Recycle bin** for 30 days. Open it from the sidebar or
the records browser, then select **Restore** to return the full record, including
its original ID, source fields and validation status. Deleted records are excluded
from active records, Performance and exports; restored records are included again.

The bin displays deletion and expiry times. Expired records cannot be restored and
are removed on bin access, server startup and hourly cleanup while the app runs.
If the learner/session or record ID already exists, restore reports a conflict and
keeps the deleted copy without overwriting the existing record. Each dataset has
its own bin. This applies to individual record deletions made after this feature
was added; earlier permanent deletions cannot be recovered through the bin.

Run retention and restore tests with `python -m unittest discover -s tests -p test_recycle_bin.py -v`.

## Performance

Open **Performance** to view the selected dataset. Students onboarded and loaded
are calculated from all its existing records, matching the Records tab. Regional
and sector counts come from those records, including retained validation issues.
Counts refresh every 15 seconds while Performance is visible.

In **Update plan**, only programme/sector targets, the fortnight start date and
optional region mappings are editable. Regions, sectors, onboarding and session
counts are read-only and populated automatically. Manual onboarding and pipeline
counts from older plans are ignored. The data has no target field, so targets
remain planning inputs. Progress and remaining counts compare records with targets.
Targets default to the corresponding onboarding counts until manually saved.
Saved target overrides are preserved.

Sessions are grouped by date, region, sector and session number. Upcoming sessions
use future session dates from records; their students are already in the loaded
count. No additional students or future sessions are inferred from manual plans.
Plain Gauteng cannot be automatically split into North and South.

Choose **Save fortnightly report** to preserve a cumulative, dated snapshot, then
**View report** to review it. Existing snapshots retain their original figures.
**Print / PDF** prints the current view. Each reporting period is 14 days, including
its start date; periods label snapshots and do not filter by training date.
Everything is stored separately per dataset. The local app has shared editing
access and does not enforce administrator/manager roles.

Run calculation tests with `python -m unittest discover -s tests -p test_performance.py -v`.

## Power BI

The dashboard's **Connect Power BI** option provides a refreshable JSON dataset at
`http://127.0.0.1:8000/api/powerbi/records?dataset_id=default` and a matching CSV download at
`http://127.0.0.1:8000/api/powerbi/records.csv?dataset_id=default`. Use **Connect Power BI** to
get the URL for the currently selected dataset. The dataset ID in a saved Power BI URL stays
fixed even if you switch datasets in the app. In Power BI Desktop, select **Get data → Web**,
enter the JSON URL, and select **Anonymous** if prompted. The dataset includes programme,
session, location, assessment, and validation fields, but omits learner/facilitator names,
identity numbers, contact details, and bank details.

Power BI Service cannot refresh a URL hosted only on your computer without an on-premises data
gateway configured to reach this app. Keep the local API private; do not expose it directly to the
internet. Review your organisation's data policies before publishing reports.

## OpenAI assistant

The AI Assistant answers questions and generates downloadable or printable reports from the
currently selected dataset. It sends aggregate metrics only; learner-level records and direct
identifiers are not included in the dataset context. Avoid entering personal information into
prompts. Chats and edited report prompts are saved locally in this browser.
The prompt bar has no glow, including while focused, and stays below conversation
responses in normal document flow rather than floating over HTML report previews.
Chats appear in Recents immediately when the first prompt is submitted, and the
same entry updates when a response arrives or the conversation continues.
Use the trash icon beside a recent chat to delete it, beside a chat message to delete
that prompt or response, or beside a report template to remove that saved prompt.
Select the small **Restore** control beneath the report list to restore all deleted
report templates with their default prompts in this browser. Custom prompts on
templates that were not deleted are preserved. Dataset-specific templates still
appear only when the selected dataset has the relevant fields.
Deletions persist after refresh in this browser; removing a chat also clears it if
it is currently open. Message and chat deletion wait until generation finishes.
The first page of generated Milestone Reports uses the supplied
`frontend/Eruditio Empowerment Logo.png` in both editable HTML and PDF output.
The HTML embeds the original PNG so downloaded reports retain the logo.
Generated HTML and PDF share a programme-focused narrative aligned with the supplied
Milestone 1 sample: Executive Summary, Programme Overview, reach and demographic
insights, Reaction, Cognitive Gain, Return on Expectations, Conclusion and gallery.
Figures, dates and comparisons are derived from the selected dataset. Sample targets,
contract dates, audit approval, testimonials and claims of impact are not reused as
facts. Missing evidence is identified, and declining assessment scores are described
as a decrease rather than an improvement.
Reopening a saved Milestone Report chat loads the current editable report template
and dataset figures, including the Executive Summary identifying Absa as client
and Eruditio as service provider. Use **Restore draft** inside the report to recover
locally saved edits for the same dataset snapshot.
In the assistant input, use Up and Down to recall the last ten typed prompts; the current
draft is restored when moving past the newest prompt. History is kept in memory and cleared
when the conversation is cleared, the dataset changes, or the page is reloaded.
Generated reports include colorful, dataset-specific charts for the available validation,
geography, sessions, learner demographics, and assessment aggregates. Use **Download visual
report** for a standalone HTML copy with its charts; the Markdown download remains available.
General requests for a data or dataset summary also show a table of aggregate figures and
charts alongside the assistant's explanation. Focused questions do not automatically add
the general summary. Report templates are generated independently of earlier conversation;
typed follow-up questions can still use the conversation. Programme and executive reports
include the summary table in their visual download and print view.
Assistant responses can render line, area, scatter, stacked bar, donut, histogram, bar and pie
charts, using available aggregate data. Scatter plots, histogram bins and stacked categories
require suitable paired or grouped aggregates; unavailable values are not invented. Supported
Mermaid pie, bar and line diagrams also render. Unsupported or invalid chart blocks show their
source and a warning instead.
Markdown tables in assistant responses are displayed as tables and included in visual report
downloads and printouts.

To enable OpenAI, set `OPENAI_API_KEY` in the PowerShell session before starting the backend,
then restart the app:

```powershell
$env:OPENAI_API_KEY = "your_api_key"
py run.py
```

The key remains on the backend and is never sent to the browser. The default model is
`gpt-6-luna`; `OPENAI_MODEL` can set a default model, or choose among the available models in
the assistant. OpenAI API access and usage are subject to the account's model access and billing.
