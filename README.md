# AI for Finance Mastery

**From Language Models to Trading Agents — a complete, self-contained educational ecosystem.**

This repository contains a two-book suite, a six-part engineering tutorial series, and an
interactive website (books, workbook, tutorials, a 3D market simulator, and a personal content
library) — everything consistent in naming, terminology, and teaching path. Built on the
open-source **FinGPT** and **FinRL** ecosystems from the AI4Finance Foundation.

> **Draft Edition** — complete, publication-grade content, clearly labeled as a draft.
> Educational material only. Nothing here is investment advice.

---

## What's inside

```text
.
├── README.md                         ← you are here
├── books/
│   ├── main-book.docx                ← Book 1 (Word, publication-grade)
│   ├── main-book.pdf                 ← Book 1 (typeset PDF)
│   ├── companion-workbook.docx       ← Book 2 (Word)
│   └── companion-workbook.pdf        ← Book 2 (typeset PDF)
├── tutorials/                        ← six-part engineering series (one .md per part)
│   ├── part-00-introduction.md
│   ├── part-01-environment-and-data-pipeline.md
│   ├── part-02-sentiment-engine-with-fingpt.md
│   ├── part-03-rl-trading-agent-with-finrl.md
│   ├── part-04-backtesting-and-metrics.md
│   └── part-05-production-deployment-and-capstone.md
├── website/                          ← fully self-contained React 19 app (see website/README.md)
│   ├── package.json + package-lock.json   (npm ci verified)
│   ├── vite.config.ts                (base = process.env.VITE_BASE ?? "/")
│   ├── public/content/               (seeded PDFs, tutorials, comics, stories, manifest)
│   └── src/                          (readers, 3D game, library, search)
└── .github/workflows/deploy-pages.yml    (GitHub Pages CI — monorepo AND standalone friendly)
```

## The curriculum at a glance

| Piece | Covers |
| --- | --- |
| **Main Book** (12 chapters) | Financial data & quality gates · LLM fundamentals · FinGPT sentiment (real adapter IDs, trained-prompt discipline, eval gates) · RL from first principles · FinRL (`StockTradingEnv`, `DRLAgent`, PPO/A2C/DQN) · honest metrics (Sharpe, max drawdown) · backtest forensics · FastAPI/Docker production packaging · guardrails & monitoring · the sentiment-augmented capstone |
| **Companion Workbook** (12 labs) | One lab per chapter: interactive checklists, graded exercises (100 pts each), architecture worksheets, debugging challenges with planted bugs, self-assessment rubrics, and complete worked answer keys |
| **Tutorial series** (6 parts) | Build **Sentinel** end to end; every implementation step in a 4-section format (Target / Concept / Implementation / Verification) with Deep Dive & Reference sections and milestone gates |
| **Website** | Full curriculum readable online, PDF downloads, Alpha Runner (R3F 3D game), content library (IndexedDB + manifest export/import), full-text search |

The teaching spine is consistent everywhere: **Ledger** (a curious robot) and **Professor Hoot**
(an owl with a magnifying glass) recur across both books, the stories, and the site — and the
golden rule threads through every chapter: *capability is not trustworthiness*.

## Quick start

### Read the books
Open `books/main-book.pdf` (or the `.docx` for editing). In Word, right-click the table of
contents → **Update Field** to refresh page numbers after any edits.

### Run the website locally
```bash
cd website
npm ci
npm run dev          # http://localhost:5173/
```

### Verify the production build at a subpath
```bash
cd website
VITE_BASE=/ai-for-finance-mastery/ npm run build
npx serve dist -s
# open http://localhost:3000/ai-for-finance-mastery/
```

### Deploy to GitHub Pages
Push the repository and enable **Settings → Pages → Source: GitHub Actions**. The workflow
builds with `npm ci`, injects `VITE_BASE=/<repo-name>/`, adds the `404.html` SPA fallback,
and publishes. Copying **only the `website/` folder** into its own repository works unchanged —
the workflow auto-detects the app directory.

## Author

**Sean Wong** is an Enterprise Architect, AI-Native Full-Stack Developer, and ACTA-certified
Technical Trainer based in Singapore. He works at the intersection of agentic AI engineering
and cybersecurity operations, designing secure, AI-augmented systems for high-stakes
environments. Through training in Singapore and regulated industries, he helps engineers and
technical leaders move from experimental AI pilots to resilient production systems.

## Credits & sources

Grounded in (and grateful for) the open-source financial AI ecosystem:

- **FinGPT** — github.com/AI4Finance-Foundation/FinGPT
- **FinRL** — github.com/AI4Finance-Foundation/FinRL
- **FinRL Tutorials** — github.com/AI4Finance-Foundation/FinRL-Tutorials
- **AI4Finance Foundation** — ai4finance.org

All numeric results in the books and tutorials are labeled sample data generated for teaching.
