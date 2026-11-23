# Course Correction

A browser-based university course scheduler built on constraint satisfaction
(CSP) — no machine learning, no server, no stored data.
Load a spreadsheet, set priorities, click **Solve**, and compare several
alternative schedules, each with a report explaining every decision.

See [docs/PLAN.md](docs/PLAN.md) for the design and [ROADMAP.md](ROADMAP.md) for progress.

## Development

```sh
npm install
npm run dev      # local dev server
npm test         # unit tests (Vitest)
npm run build    # type-check + production build
npm run lint     # oxlint
```
