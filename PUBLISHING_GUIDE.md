# Publish the static portfolio demo

This folder is the public deliverable. It contains no Python code or backend configuration.

## GitHub

1. Create a new, **separate** repository, for example `blindmax-quote-studio-demo`.
2. Upload only the contents of `portfolio-public/` so this README is at the repository root.
3. Set GitHub Pages to **Deploy from a branch → main → /(root)**. The `index.html` file is the demo entry point.
4. Open the Pages URL and test Dashboard, Quote, Archive and Team views on desktop and phone.
5. Add the Pages URL to the repository About section and replace the placeholders in `LINKEDIN_POSTS.md`.

Do **not** push the parent internal app folder as part of this public demo. That folder contains local environment/configuration files and backend code. This public package was built to keep the demonstration separate from them.

## Alternative static hosting

Upload the repository root as the published directory on Vercel, Netlify, Cloudflare Pages, or any ordinary static host. No build command, environment variable, serverless function or database is needed.

## Verification before publishing

- Confirm the repository contains only the portfolio Markdown files, the static HTML/CSS/JavaScript files, two brand/showcase images and two screenshots.
- Confirm all records shown on the website have `BM-DEMO` references or fictional names.
- Confirm your published URL has no `/api/` endpoint and no login screen.
- Remember that changes in the static editor reset on refresh; it does not save quotes.
