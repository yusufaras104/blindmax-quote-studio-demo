# BlindMax Quote Studio

![BlindMax Quote Studio showroom cover](showcase-photo.png)

**A quotation workspace for made-to-measure blinds and fly screens.** This repository is a public, front-end-only portfolio edition of a working internal product. It shows the interaction design with fictional data and deliberately contains no account system, API keys, database connection, AI calls, or PDF compilation service.

[Explore the UI demo](index.html) · [Read the case study](CASE_STUDY.md) · [LinkedIn copy](LINKEDIN_POSTS.md)

> **Publishing tip:** Host the contents of this folder as a separate GitHub repository. In GitHub Pages, select **Deploy from a branch → main → /(root)**. The demo then runs as a static site. Do not upload the private application folder or its `data/`, `.env.local`, `.vercel/`, backups, or production configuration.

## The product at a glance

| Challenge | Product response |
| --- | --- |
| Measurements and requests arrive as text or photos. | A guided input area feeds a reviewable quotation draft in the full product. |
| Every order has custom dimensions, quantity, colour, pricing and terms. | A structured editor keeps those fields visible and editable. |
| Sales staff need a document they can check before sending. | A live quotation preview follows form changes; the full product renders a LaTeX PDF. |
| Teams revise offers over time. | The full product stores versions, allows archive search and assigns tasks. |
| Turkish and UK customers need different quote language and currency. | Both language templates and GBP/TRY/EUR views are supported. |

## Explore the demo

Open [`index.html`](index.html) in a browser, or serve this folder with any static file host. The navigation at the bottom switches between four views:

1. **Dashboard:** sample KPIs, offer activity, tasks and recent changes.
2. **Quote workspace:** switch between AI, editor and document focus; edit an example customer's products, dimensions, quantity and price. Totals update locally.
3. **Quote archive:** search fictional entries by name, date or reference and open one in the editor.
4. **Team:** a sample task board and team summary.

The “AI” button explains the intended approval flow without calling a model. The code button shows an illustrative LaTeX snippet. The print control uses the browser's print dialog. Currency selection changes display symbols for the demo; **it is not an exchange-rate converter**. Refreshing resets the example.

## Screenshots

| Product experience | View |
| --- | --- |
| Branded sign-in screen | ![BlindMax Quote Studio sign-in screen](01-sign-in.png) |
| Three-part quotation workspace with a sample customer | ![Quote editor and document preview](02-quote-workspace.jpg) |

The showroom image is AI-generated portfolio artwork. The screenshots above are captures from the development build using demo content; they are not customer records. The interactive static demo is the safest public view.

## Full application architecture

```mermaid
flowchart LR
  Browser[Browser UI] --> Server[Python application server]
  Server --> Store[(Supabase document store)]
  Server --> PDF[Tectonic LaTeX compiler]
  Server --> AI[Opt-in AI providers]
  PDF --> Browser
```

The full internal application uses Python, vanilla JavaScript and CSS, Supabase REST storage, Tectonic for PDF rendering, and Vercel for deployment. Access control, quote revisions, audit events and team chat live on the server. This public edition is intentionally only HTML, CSS, JavaScript and image assets.

## Use cases

- A sales consultant receives measurements, creates a draft, checks price and wording, then exports a quotation.
- A colleague opens a saved quote by customer name or reference, revises the price, and preserves the earlier version.
- A manager assigns an order follow-up task and sees progress in the team dashboard.
- A bilingual team switches quote language while retaining control over custom notes and prices.

## Run locally

```bash
cd docs
python3 -m http.server 8766
```

Visit `http://127.0.0.1:8766/`. No installation or environment variables are required.

## Türkçe özet

BlindMax Quote Studio, ölçüye özel perde ve sineklik tekliflerini hazırlamak için geliştirdiğim bir çalışma alanı. Bu açık portfolyo sürümü yalnızca **arayüz demosudur**. İçindeki müşteri, teklif ve fiyatlar kurgusaldır; gerçek sisteme veya veritabanına bağlanmaz. Teklif düzenleme, önizleme, arşiv araması ve ekip panelinin kullanım akışını deneyebilirsiniz.

## Project status

The internal product is in use. The public demo is a presentation of its design and workflow, not a replacement for its authenticated service. Brand assets © BlindMax. AI-generated cover artwork is labelled as such.
