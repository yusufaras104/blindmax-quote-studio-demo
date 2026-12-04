# Case study · Building BlindMax Quote Studio

**Application source:** [`app/`](app/) · **Safe public experience:** [GitHub Pages demo](https://yusufaras104.github.io/blindmax-quote-studio-demo/)

## Context

BlindMax prepares custom window-covering and fly-screen quotations. A request may start as a message, a photograph of measurements, or a spreadsheet. Products vary by size, colour, quantity and installation terms. A useful quote therefore needs both a fast starting point and a clear place for human review.

## My role

I designed and built the Python application, quotation editor, LaTeX document workflow, team functions and public UI demonstration. The application source is published in this repository under `app/`; the static demo at the root is a safe, fictional experience for visitors. AI suggestions do not independently validate measurements or prices.

## The workflow

1. **Capture:** enter a written request or attach measurement imagery in the internal app.
2. **Draft:** use an AI-assisted suggestion where available, then inspect missing information. Prices remain under user control.
3. **Edit:** update customer details, products, dimensions, quantity, colour, price, discounts, tax, terms and visual settings.
4. **Review:** compare the structured fields with a live document preview. The internal version compiles LaTeX to PDF; a per-quote LaTeX editor handles exceptional layouts.
5. **Revise:** save the quote, find it later by customer or reference, and create another revision without losing the earlier one.
6. **Coordinate:** managers and team members see relevant tasks, progress and activity.

## Design decisions

- **Three visible work modes:** request/assistant, editable facts, and resulting document. Each panel can be focused to reduce crowding.
- **Approval before AI changes:** suggested edits are shown for review and can be undone. The AI is an assistant to the editor, not an automatic pricing authority.
- **Document fidelity:** the internal preview is generated from the same LaTeX source as the downloadable PDF.
- **Bilingual structure:** English and Turkish templates and multiple currency displays serve different customer contexts. Custom terms are not silently translated.
- **Revision history:** changes to a quote are preserved as versions; concurrent saves are checked instead of silently overwriting each other.
- **Team visibility:** the dashboard surfaces quotes, tasks and activity without forcing staff into a separate admin tool for everyday work.

## Representative journeys

### A custom blind quotation

An agent enters five blinds, dimensions and profile colour. The product card exposes quantity and unit price. The preview shows each line and recalculates totals as the agent changes the discount. The agent checks delivery terms, then saves and exports the PDF in the internal product.

### A customer revision

A colleague searches the archive by reference, opens the saved quote, changes an item, and saves a new revision. The earlier version remains available for comparison.

### A team follow-up

A manager assigns a measurement confirmation task. The assignee accepts it, completes the work, and both sides acknowledge completion before the task is archived.

## Implementation boundaries

The application in [`app/`](app/) has a Python server, local SQLite or server-side Supabase document storage, authentication and access checks, LaTeX compilation, and provider-gated AI integration. The **GitHub Pages demo** has none of these services. It shows fictional content and browser-side calculations only. Its print view is a visual sample, not a server-generated LaTeX PDF.

## What I validated

- The application test suite covers calculations, document output, sessions, revisions, tasks, chat retention and profile approval; the commands are in the README.
- The public demo was checked for navigation, edit-to-preview calculation, archive search and panel focus.

These checks support the described flows; they are not a claim that every production scenario has been independently audited.
