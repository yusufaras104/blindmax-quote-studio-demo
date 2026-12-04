# BlindMax Quote Studio

![BlindMax Quote Studio portfolio cover](showcase-photo.png)

**A working quotation platform for made-to-measure blinds and fly screens.** I built the application around the sales workflow: capture measurements, review an AI-assisted draft, edit every commercial detail, compile a LaTeX quotation, then save and revise it with a team.

**[Explore the bilingual UI demo](https://yusufaras104.github.io/blindmax-quote-studio-demo/)** · **[Browse the application source](app/)** · **[Read the case study](CASE_STUDY.md)**

> This repository includes the application source in `app/` and a separate static GitHub Pages demo at the repository root. The Pages demo uses fictional data and does not connect to the production backend. Secrets, customer records, local databases and deployment credentials are excluded.

## What the real application does

| Area | Implementation |
| --- | --- |
| Quote creation | Text and image input, structured line items, dimensions, quantities, colours, pricing modes and terms |
| Human control | AI proposals are reviewed before applying and can be undone; prices remain editable |
| Documents | English and Turkish LaTeX quotation templates, live PDF preview, PDF and `.tex` export, per-quote source editing |
| Sales history | Searchable quote archive, revisions, JSON import/export, optimistic concurrency checks |
| Team workflow | User roles, manager approvals, tasks, announcements, expiring team chat and readable activity history |
| Reporting | User and manager dashboards for quotes, tasks and activity |
| Storage | Local SQLite for development; server-side Supabase REST in deployed environments |

## Architecture

```mermaid
flowchart LR
  UI[Browser / vanilla JS] --> API[Python HTTP application]
  API --> Auth[Accounts and role checks]
  API --> Domain[Quote calculation and LaTeX]
  API --> Store[(SQLite or Supabase)]
  API --> PDF[Tectonic PDF compiler]
  API --> AI[Opt-in AI providers]
  PDF --> UI
```

- [`app/server.py`](app/server.py) handles HTTP routes, document rendering and provider integration.
- [`app/domain.py`](app/domain.py) normalises quote data, calculates totals and produces LaTeX.
- [`app/accounts.py`](app/accounts.py), [`app/collaboration_api.py`](app/collaboration_api.py) and [`app/feature_api.py`](app/feature_api.py) implement roles, revisions, activity, tasks and approvals.
- [`app/workspace_store.py`](app/workspace_store.py) selects local SQLite or server-side Supabase storage.
- [`app/static/`](app/static/) contains the actual authenticated application UI; [`index.html`](index.html), [`demo.js`](demo.js), [`i18n.js`](i18n.js) and [`demo.css`](demo.css) are the independent Pages demo.
- [`app/tests/`](app/tests/) contains synthetic tests for pricing, document output, sessions, revisions, task completion and chat retention.

## Screenshots and journeys

| Sign in | Quote workspace |
| --- | --- |
| ![Branded sign-in screen](01-sign-in.png) | ![Three-panel quote editor and document preview](02-quote-workspace.jpg) |

1. **From measurement to quote:** enter a request, inspect the proposed fields, adjust products and prices, then review the compiled document.
2. **Revision without losing history:** search by customer or quote number, reopen a saved quote and preserve the earlier revision.
3. **Team follow-up:** a manager assigns a task, the assignee accepts it, and both sides confirm completion.
4. **Bilingual delivery:** choose English or Turkish for the customer-facing document. The public demo also has a TR/EN interface switch.

See [the full case study](CASE_STUDY.md) for the product decisions and implementation boundaries.

## Run the application locally

```bash
cd app
python3 -m pip install -r requirements.txt
python3 server.py
```

On first start, enter a new admin password in the terminal. Open `http://127.0.0.1:8765/`. Local development uses SQLite by default. Install [Tectonic](https://tectonic-typesetting.github.io/) for PDF compilation and Poppler for PDF preview conversion. AI features require your own provider credentials and explicit user consent in the app. The environment variable names used by the server are documented in [`app/README.md`](app/README.md); **never commit secret values**.

Run the synthetic tests:

```bash
cd app
python3 -m unittest discover -s tests -v
node --check static/app.js
node --check static/team.js
```

## Explore the safe public demo

The [GitHub Pages version](https://yusufaras104.github.io/blindmax-quote-studio-demo/) has Dashboard, Quote Workspace, Archive and Team views. Switch **TR / EN** in the header. Its sample quote can be edited in the browser, with a live visual preview and browser print output. It has no account system, persistence, database, AI calls or server-side PDF generation. The sample customer names and figures are fictional.

## Türkçe

**BlindMax Quote Studio gerçek uygulamasının kaynak kodu bu depodaki [`app/`](app/) klasöründedir.** Ölçüye özel perde ve sineklik teklifleri hazırlamak, LaTeX/PDF çıktısı almak, teklifleri arşivleyip revize etmek ve ekip görevlerini yönetmek için geliştirdim. GitHub Pages sayfası, güvenli şekilde deneyimlenebilen ayrı bir arayüz demosudur. Sayfanın üst kısmından Türkçe veya İngilizce seçebilirsiniz. Gerçek müşteri verileri ve servis anahtarları depoya eklenmemiştir.

## Portfolio notes

The showroom cover is AI-generated concept artwork. Screenshots show a development build with demonstration content. Brand assets © BlindMax. This is a portfolio presentation of an evolving internal product; the public demo should not be used to prepare real customer quotations.
