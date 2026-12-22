# Part 0 — Introduction: Product, Architecture, Roadmap & Workspace

> **Status:** ✅ Completed: Part 0 | 🚧 Active: Part 0 | ⏭️ Next: [Part 1 — Environment & Data Pipeline](./part-01-environment-and-data-pipeline.md)
>
> **Series:** AI for Finance Mastery — Engineering Tutorials · **Project:** Sentinel, a sentiment-augmented trading research pipeline · **Stack:** Python 3.12 · FinGPT · FinRL · Stable-Baselines3 · FastAPI · Docker

---

Welcome to the build. Over six parts you will construct **Sentinel** end to end: a pipeline that fetches market data, scores financial news with a FinGPT adapter, engineers features, trains reinforcement learning agents with FinRL, backtests them honestly, and packages the result as a containerized service with guardrails and monitoring. Every line of code is shown, every path is exact, and every step ends with verification you can run. Nothing is hand-waved.

Two books accompany this series and use the same naming for everything — *AI for Finance: From Language Models to Trading Agents* teaches the concepts; the *Companion Workbook* drills them as labs. If a tutorial step feels fast, the matching book chapter slows it down; if a book chapter feels abstract, this series makes it concrete.

---

## 1. Product & Learning Outcomes

### 1.1 What we are building

Sentinel answers one question with engineering rigor: **does adding lagged daily news sentiment improve a trading agent's risk-adjusted performance — measured, not assumed?** Everything in the series exists to make that question answerable:

- a **data layer** with quality gates that fail loudly,
- a **sentiment engine** with provenance on every record,
- a **feature join** with provable no-lookahead discipline,
- **RL agents** trained with FinRL and evaluated with spreads, not anecdotes,
- a **serving layer** with typed contracts, guardrails, and a tested kill switch,
- a **capstone experiment** with paired seeds and a one-page honest report.

### 1.2 Learning outcomes

By the end you will be able to:

1. **Stand up a reproducible ML environment** — pinned dependencies, config control plane, sealed secrets — and prove it in CI.
2. **Build data pipelines that refuse bad data**: five structural quality checks, provenance records, idempotent reruns.
3. **Operate a financial LLM**: load a FinGPT LoRA adapter, reproduce its trained prompt format, parse strictly, and evaluate against a hand-labeled benchmark with a written gate.
4. **Design an MDP on paper** and defend it against degenerate policies before writing code.
5. **Train and replay FinRL agents** (PPO, A2C, DQN), verify environment accounting with sanity replays, and compare strategies across five seeds with Sharpe, max drawdown, and total return.
6. **Hunt the four classic backtest biases** — lookahead, survivorship, tuning leakage, cost blindness — and certify a pipeline with a ten-item checklist.
7. **Ship a model as a service**: FastAPI with typed contracts and timeouts, Docker with a three-line deployment test, six guardrails with trip-tests, drift monitoring, and a rehearsed kill switch.
8. **Run a controlled A/B experiment** and write the one-page report that makes the result — whatever it is — trustworthy.

If you can do all eight, you can walk into a quant-dev, ML-platform, or applied-AI interview and talk about *systems*, not just models. That is the point.

### 1.3 What this series is not

It is not investment advice, not a profitable-strategy vending machine, and not a GPU cluster guide. All numeric results shown are **sample data** generated for teaching; your runs will differ. The skills transfer; the numbers do not.

---

## 2. Target Audience & Prerequisites

### 2.1 Who this is for

- **Engineers moving into finance/ML**: you can code Python well; you want the domain plumbing done right.
- **Finance folks learning to build**: you know what a drawdown is; you want production habits, not notebook theater.
- **Students and career-changers**: you have Python fundamentals and patience; we define every term on first use.

### 2.2 Prerequisites (and how to fake them until you have them)

| Prerequisite | Level needed | If missing |
| --- | --- | --- |
| Python 3.x | functions, classes, type hints, virtualenvs | Any "Python 101" course; Parts 1–2 ease you in |
| pandas | groupby, rolling windows, merge | 30 minutes of pandas basics is enough for Part 1 |
| Command line | cd, mkdir, running scripts | You will pick it up in Part 1 |
| Machine learning | what "training" means, overfitting intuition | Main Book Chapters 4 and 7 cover exactly what we use |
| RL theory | none needed | Part 3 + Main Book Chapter 7 build it from first principles |
| Docker | none needed | Part 5 introduces it in four commands |
| GPU | **not required** | Everything runs on CPU; adapters have a fixture path |

### 2.3 Hardware & time budget

- **Hardware:** any 4-core laptop with 8 GB RAM. A GPU (≥16 GB VRAM) speeds up FinGPT scoring, but the series provides a fixture path that keeps every later step runnable without one.
- **Time:** 2–4 hours per part, 6 parts ≈ a focused weekend or six evenings. The Companion Workbook labs double the depth if you want mastery.

---

## 3. End-to-End System Architecture

### 3.1 The big picture (Mermaid)

```mermaid
flowchart LR
    subgraph Data["Layer 1 — Data"]
        YF["yfinance\nOHLCV fetcher"] --> QG["Quality gate\n5 assertions"]
        NEWS["News ingester\nnormalize + dedupe"] --> SC
        QG --> FEAT["Feature engineer\nindicators"]
    end
    subgraph Models["Layer 2 — Models & Signals"]
        SC["FinGPT scorer\nLoRA adapter"] --> AGG["Daily aggregator\nscore + n_articles"]
        AGG --> JOIN["As-of join\n1-bar lag"]
        FEAT --> JOIN
    end
    subgraph Agents["Layer 3 — Agents & Backtest"]
        JOIN --> ENV["FinRL env\nStockTradingEnv"]
        ENV --> TR["DRLAgent.train\nPPO / A2C / DQN"]
        TR --> RP["Replay (frozen)\naccount curve"]
        RP --> MET["Metrics\nSharpe · MDD · return"]
    end
    subgraph Prod["Layer 4 — Production"]
        SC2["FastAPI service\n/v1/score"] --> GR["Guardrails\nlimits · veto · kill switch"]
        MON["Monitor\ndrift + freshness"] --> GR
        DOC["Docker\nimage + healthcheck"] -.-> SC2
    end
    AGG -.-> SC2
    MET --> REP["Capstone report\nA/B, 5 seeds"]
```

### 3.2 The same picture in ASCII (for the terminal-souled)

```text
 ┌─────────────────────────── Layer 1 · DATA ────────────────────────────┐
 │  yfinance ──► quality gate ──► features.parquet                       │
 │  news feed ──► normalize/dedupe ──► scored records                    │
 └───────────────────────────────┬───────────────────────────────────────┘
                                 ▼
 ┌────────────────────── Layer 2 · MODELS & SIGNALS ─────────────────────┐
 │  FinGPT adapter ──► per-article labels ──► daily aggregation          │
 │  features  +  sentiment (1-bar lag)  ──►  model panel                 │
 └───────────────────────────────┬───────────────────────────────────────┘
                                 ▼
 ┌────────────────────── Layer 3 · AGENTS & BACKTEST ────────────────────┐
 │  StockTradingEnv ──► DRLAgent (PPO/A2C/DQN) ──► frozen replay         │
 │  account curve ──► Sharpe / max-drawdown / return vs buy-and-hold     │
 └───────────────────────────────┬───────────────────────────────────────┘
                                 ▼
 ┌────────────────────── Layer 4 · PRODUCTION ───────────────────────────┐
 │  FastAPI /v1/score ──► guardrails ──► paper trading (human approves)  │
 │  Docker image · healthcheck · drift monitor · kill switch             │
 └───────────────────────────────────────────────────────────────────────┘
```

### 3.3 Data contract cheat-sheet

| Artifact | Producer | Consumer | Key columns |
| --- | --- | --- | --- |
| `data/prices.parquet` | Part 1 fetcher | gate, features | MultiIndex `(ticker, date)` · open/high/low/close/volume |
| `data/features.parquet` | Part 1 features | env, capstone | + macd, rsi_14, boll_ub/lb, ma_10/50, vol_20 |
| `data/sentiment_records.jsonl` | Part 2 scorer | aggregator | ticker, headline, label, score, source, as_of, digest |
| `data/sentiment_daily.parquet` | Part 2 aggregator | join, service | ticker, date, sent_score, n_articles, mean_conf |
| `data/panel.parquet` | Part 3 join | training | features + sent_lag1 + n_articles_lag1 |
| `models/<algo>_agent.zip` + `reports/train_log.json` | Part 3 trainer | replay, capstone | algorithm, timesteps, window, indicators, cost |
| `reports/capstone_results.json` | Part 5 capstone | report | per-seed Sharpe / return / MDD for A and B |

---

## 4. Series Roadmap & Milestones

| Part | File | You build | Milestone demo |
| --- | --- | --- | --- |
| 0 | `part-00-introduction.md` (this file) | Workspace + mental model | Directory tree exists, `.venv` boots |
| 1 | `part-01-environment-and-data-pipeline.md` | Env, config, fetch, gate, features | Gate fails loudly on a dirty fixture |
| 2 | `part-02-sentiment-engine-with-fingpt.md` | FinGPT scorer, dedupe, aggregate, cache | Rerun-identical daily scores (hash proof) |
| 3 | `part-03-rl-trading-agent-with-finrl.md` | MDP design, three agents, sanity replays | Do-nothing replay matches buy-and-hold |
| 4 | `part-04-backtesting-and-metrics.md` | Metrics, five seeds, forensics | Fixed corrupted fixture; checklist certified |
| 5 | `part-05-production-deployment-and-capstone.md` | FastAPI, Docker, guardrails, A/B capstone | Container + trip-tests + honest report |

**Milestone gates** (each part ends with one — do not skip forward past a red gate):

- Part 1 gate: `pytest tests/test_gate.py` green on clean data, red on dirty.
- Part 2 gate: two consecutive pipeline runs produce identical SHA-256 hashes.
- Part 3 gate: sanity replays pass (do-nothing ≈ baseline; always-buy shows cost drag).
- Part 4 gate: ten-item release checklist evidenced line by line.
- Part 5 gate: three-line deployment test green in CI; kill-switch drill rehearsed.

---

## 5. Workspace Directory Tree & Setup

### 5.1 The tree you are building

```text
sentinel/
├── .venv/                     # Python 3.12 virtual environment (never committed)
├── requirements.txt           # pinned deps — the reproducibility receipt
├── config/
│   └── settings.py            # THE control plane: every knob lives here
├── data/                      # created by config; artifacts land here
│   ├── fixtures/              #   sample data for CPU-only / offline runs
│   ├── prices.parquet
│   ├── features.parquet
│   ├── sentiment_records.jsonl
│   ├── sentiment_daily.parquet
│   └── panel.parquet
├── sentinel/                  # the package
│   ├── __init__.py
│   ├── data/
│   │   ├── fetch_prices.py
│   │   ├── quality_gate.py
│   │   └── add_features.py
│   ├── models/
│   │   ├── fingpt_scorer.py
│   │   └── llm_client.py
│   ├── pipeline/
│   │   ├── ingest_news.py
│   │   ├── aggregate_sentiment.py
│   │   └── cache.py
│   ├── agents/
│   │   ├── train_rl.py
│   │   └── run_all.py
│   ├── backtest/
│   │   ├── metrics.py
│   │   ├── walkforward.py
│   │   └── sanity_replays.py
│   ├── features/
│   │   └── join_sentiment.py
│   ├── service/
│   │   └── app.py
│   ├── monitor/
│   │   └── drift.py
│   ├── experiments/
│   │   └── capstone.py
│   └── eval/
│       └── eval_sentiment.py
├── tests/
│   ├── test_gate.py
│   ├── test_aggregation.py
│   ├── test_join.py
│   └── test_guardrails.py
├── docker/
│   └── Dockerfile
├── labfixtures/
│   └── corrupt_backtest.py    # Part 4 forensics target (deliberately biased)
└── reports/                   # train logs, run ledger, capstone results
    └── provenance.jsonl
```

### 5.2 Setup — follow the standard 4-step format

#### Step 0.1 — Create the workspace skeleton

**The Target.** An empty-but-shaped project directory with the exact tree above (minus generated artifacts).

**The Concept.** *What*: a fixed directory contract. *Why*: every later step, book chapter, and workbook lab refers to these exact paths; a stable shape is what makes "where does X live?" answerable for the next year. *How*: one `mkdir -p` plus `.gitkeep` files so git tracks empty dirs. *Analogy*: framing a house before wiring it — the walls decide where the wires go.

**The Implementation.**

```bash
mkdir -p sentinel/{config,data/fixtures,models,reports,tests,docker,labfixtures}
cd sentinel
mkdir -p sentinel/{data,models,pipeline,agents,backtest,features,service,monitor,experiments,eval}
touch sentinel/__init__.py sentinel/data/__init__.py sentinel/models/__init__.py
touch sentinel/pipeline/__init__.py sentinel/agents/__init__.py sentinel/backtest/__init__.py
touch sentinel/features/__init__.py sentinel/service/__init__.py sentinel/monitor/__init__.py
touch sentinel/experiments/__init__.py sentinel/eval/__init__.py tests/__init__.py
find . -type d -empty -exec touch {}/.gitkeep \;
```

**The Verification.**

```bash
find . -type d | sort        # expect: the full tree above (no node_modules-style surprises)
tree -L 2 . 2>/dev/null || find . -maxdepth 2 -type d | sort
```

Expected: the 5.1 tree, exactly. *Troubleshooting:* if `mkdir` errors on Windows, run the same paths one per line in PowerShell (`md config, data, ...`).

#### Step 0.2 — Virtual environment and pinned stack

**The Target.** An isolated Python 3.12 environment with the full stack installed and *recorded*.

**The Concept.** *What*: venv + `pip freeze`. *Why*: ML libraries move fast; two projects sharing one site-packages is a version war, and a backtest you cannot reproduce is worthless — the freeze file is your receipt. *How*: venv isolates, freeze records. *Analogy*: a lab notebook — you do not need it until the day you desperately do.

**The Implementation.**

```bash
python3.12 -m venv .venv
source .venv/bin/activate            # Windows PowerShell: .venv\Scripts\Activate.ps1
python -m pip install --upgrade pip

python -m pip install "pandas>=2.2" "numpy>=1.26" "yfinance>=0.2.40" "scikit-learn>=1.5"
python -m pip install "torch>=2.3" "transformers>=4.44" "peft>=0.12"
python -m pip install "stable-baselines3[extra]>=2.3" "gymnasium"
python -m pip install "fastapi" "uvicorn" "pydantic>=2.7"
python -m pip install pytest

python -m pip freeze > requirements.txt
```

Why these pins: FinGPT adapters need `transformers` + `peft`; FinRL's agents wrap `stable-baselines3`; `gymnasium` is the Gym API FinRL environments implement; FastAPI/pydantic arrive in Part 5 but pinning now keeps one freeze file as the single receipt.

**The Verification.**

```bash
python -c "import sys, pandas, numpy, torch, transformers, peft, stable_baselines3, fastapi; \
print('python', sys.version.split()[0]); \
print('torch', torch.__version__, '| cuda:', torch.cuda.is_available()); \
print('pandas', pandas.__version__, '| transformers', transformers.__version__)"
```

Expected output (sample data — versions may differ; the *shape* matters):

```text
python 3.12.7 | torch 2.5.1 | cuda: False
pandas 2.2.3 | transformers 4.46.3
```

*Troubleshooting:* `torch` install fails on old pip → run the pip upgrade line first. `stable_baselines3` import error mentioning gym → install `gymnasium` explicitly (above). Everything red and you are in a hurry → continue with the fixture path (Part 2 shows how) and revisit.

#### Step 0.3 — Configuration control plane and sealed secrets

**The Target.** `config/settings.py` with every knob, and a secrets habit that makes leaks impossible by construction.

**The Concept.** *What*: one frozen dataclass holding all tunables; secrets from environment only. *Why*: scattered literals kill provenance ("what cost did we assume?") and committed keys are burned keys. *How*: dataclass + `os.environ.get` in a `default_factory`. *Analogy*: an aircraft cockpit — every control in one panel, fuel (secrets) piped in from a tank you never open mid-flight.

**The Implementation.**

```python
# config/settings.py
"""Central configuration for Sentinel. Every knob lives here; secrets never do."""
import os
from dataclasses import dataclass, field
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

@dataclass(frozen=True)
class SentinelConfig:
    # universe & windows (sample defaults — tune deliberately, not randomly)
    tickers: tuple[str, ...] = ("AAPL", "MSFT", "JPM", "XOM", "AVGO")
    train_start: str = "2019-01-01"
    train_end: str = "2020-12-31"
    test_start: str = "2021-01-01"
    test_end: str = "2021-12-31"

    # models
    fingpt_adapter: str = "FinGPT/fingpt-sentiment_llama2-13b_lora"
    rl_algorithm: str = "ppo"              # ppo | a2c | dqn

    # risk knobs (Parts 3–5)
    transaction_cost_pct: float = 0.001    # 0.1% per trade — never zero (Part 4 explains)
    max_position_pct: float = 0.35         # guardrail: per-name cap

    # service (Part 5)
    scorer_timeout_s: float = 5.0
    staleness_threshold_h: int = 26        # veto signals on data older than this

    # paths (auto-created so scripts never crash on a missing dir)
    data_dir: Path = ROOT / "data"
    models_dir: Path = ROOT / "models"
    reports_dir: Path = ROOT / "reports"

    # secret: read from environment at import time — never stored, never logged
    news_api_key: str = field(default_factory=lambda: os.environ.get("NEWS_API_KEY", ""))

    def __post_init__(self) -> None:
        for d in (self.data_dir, self.models_dir, self.reports_dir):
            d.mkdir(parents=True, exist_ok=True)

CONFIG = SentinelConfig()
```

**The Verification.**

```bash
export NEWS_API_KEY=lab-fake-key-12345      # Windows: set NEWS_API_KEY=lab-fake-key-12345
python -c "from config.settings import CONFIG; \
print('key read from env:', bool(CONFIG.news_api_key)); \
print('data dir ready:', CONFIG.data_dir.exists())"
grep -r "lab-fake-key-12345" --exclude-dir=.venv . | wc -l   # expect: 0 hits in files
```

Expected: `key read from env: True`, `data dir ready: True`, `0`. *Troubleshooting:* key reads `False` → the export ran in a different shell than `python`; export and run in the same session.

#### Step 0.4 — Git hygiene from day one

**The Target.** A repo that will never leak a venv, a model, or a key.

**The Concept.** *What*: `.gitignore` as a pre-commit contract. *Why*: `git add -f accidents` are forever (in history, in forks). *How*: ignore artifacts, keep receipts. *Analogy*: leaving your house keys at home when you lend the house.

**The Implementation.**

```bash
cat > .gitignore <<'EOF'
.venv/
__pycache__/
*.pyc
data/*.parquet
data/*.jsonl
models/*.zip
reports/*.json
reports/*.jsonl
.env
.DS_Store
EOF
git init && git add -A && git commit -m "sentinel: workspace skeleton + pinned stack"
```

**The Verification.**

```bash
git status --short            # expect: clean tree
git log --oneline | head -1   # expect: the commit above
```

*Troubleshooting:* macOS noise → `.DS_Store` already ignored (above). If you ever committed a secret: rotate it at the provider **first**, then rewrite history (`git filter-repo`), then fix the leak that caused it.

---

## Deep Dive & Reference

### Trade-off: library vs hand-rolled

| Dimension | FinRL/FinGPT stack | Hand-rolled from scratch |
| --- | --- | --- |
| Time to first agent | one evening | weeks |
| Correctness of env accounting | battle-tested by community | your tests only |
| Metrics comparability | community-standard | bespoke (defend every choice) |
| Control over internals | read the source (we do, Part 3) | total |
| Best for | research, prototypes, learning | bespoke constraints, microstructure |

**Series stance:** use the libraries; understand them well enough to replace them. That is the senior position.

### Reference: versions used while writing (sample environment)

| Package | Version | Note |
| --- | --- | --- |
| Python | 3.12.x | 3.11 works; 3.10 untested |
| torch | 2.5.x | CPU wheel fine |
| transformers / peft | 4.46.x / 0.13.x | LoRA adapter loading |
| stable-baselines3 | 2.3.x+ | FinRL agent backend |
| pandas / numpy | 2.2.x / 1.26.x | panel handling |
| fastapi / uvicorn | 0.115.x / 0.32.x | Part 5 |

---

**Next:** [Part 1 — Environment & Data Pipeline](./part-01-environment-and-data-pipeline.md) turns this skeleton into a pipeline that refuses bad data.
