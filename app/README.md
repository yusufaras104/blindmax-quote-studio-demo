# BlindMax Quote Studio application source

This folder is the actual application code, copied from the working project for portfolio review. The static GitHub Pages demo is one level above.

## Local start

```bash
python3 -m pip install -r requirements.txt
python3 server.py
```

The first run prompts for a new admin password. The local server binds to `127.0.0.1:8765` and stores development documents under `data/` (gitignored). Install Tectonic for PDF compilation and Poppler for PDF image preview. The app can still be inspected without configured AI providers.

## Optional environment variables

| Name | Purpose |
| --- | --- |
| `STUDIO_ADMIN_PASSWORD` | First-run admin password instead of terminal prompt |
| `STUDIO_DB` | Explicit SQLite database path for local development |
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_SECRET_KEY` | Server-side Supabase credential; never expose in browser code |
| `STUDIO_CSRF_SECRET` | Required on Vercel for request checks |
| `NVIDIA_API_KEY`, `EVREN_API_KEY`, `GROQ_API_KEY` | Optional AI provider credentials |
| `GROQ_FREE_TIER_CONFIRMED` | Enables Groq only after free-plan confirmation |
| `TECTONIC_BIN` | Optional explicit Tectonic executable path |

The local Supabase file path `data/studio.env` and model settings file `~/.config/blindmax/llm.env` are also supported. Do not commit either. The SQL schema is under `supabase/`. The Vercel entry point is `api/index.py`; deployment requires separately configured secrets and a compatible PDF compiler binary. No live environment is provisioned from this public repository.

## Source map

- `server.py`: HTTP routes, PDF rendering, AI extraction.
- `domain.py`: quote schema, validation, financial calculation and LaTeX generation.
- `accounts.py`: password hashing, sessions and role enforcement.
- `collaboration_api.py`: quote archive, revisions and activity.
- `feature_api.py`: dashboards, tasks, chat retention and profile approvals.
- `studio_ai.py`: bounded provider calls and proposal workflow.
- `workspace_store.py`: local SQLite / server-side Supabase document repository.
- `static/`: production interface.
- `tests/`: synthetic unit tests and fixtures.

Run tests with `python3 -m unittest discover -s tests -v`.
