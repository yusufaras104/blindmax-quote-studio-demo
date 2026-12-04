# Publishing and repository boundaries

This repository has two related parts:

- `app/` is the real BlindMax Quote Studio application source: Python server, production UI, storage layer, LaTeX workflow, tests and SQL schema.
- The repository-root `index.html`, `demo.js`, `i18n.js`, `demo.css` and images are a separate, static GitHub Pages presentation. The TR/EN switch changes its interface. It is safe for public visitors and cannot access the production database.

GitHub Pages is configured to publish `main` → `/(root)`. The repository source remains browsable on GitHub while Pages loads only the root `index.html`. The production app runs in its own environment; Pages does not deploy it.

## Keep out of Git

Do not commit `.env` files, `data/`, `backups/`, local SQLite databases, session records, render output, API tokens, Vercel metadata or provider usage reports. The root and `app/` `.gitignore` files cover these paths. Review `git status` and a secret scan before each public push. Use synthetic fixtures and demo content only.

## Before sharing

1. Open the live Pages URL and test both TR and EN, the quote editor, archive and responsive layout.
2. Check that the README links to `app/` and explains the demo boundary.
3. Run the application tests and JS syntax checks from `app/`.
4. Review screenshots and cover captions: screenshots are development captures with demo content; the showroom image is AI-generated.
5. Use the bilingual drafts in `LINKEDIN_POSTS.md` as editable post copy.
