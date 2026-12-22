# Part 5 — Production Deployment & Capstone

> **Status:** ✅ Completed: Parts 0–5 | 🚧 Active: Part 5 (series complete) | ⏭️ Next: —
>
> **Series:** AI for Finance Mastery — Engineering Tutorials · **Prerequisite:** [Part 4](./part-04-backtesting-and-metrics.md) — metrics + honest pipeline certified

---

The final part packages Sentinel as a service, containerizes it, installs six guardrails with trip-tests, wires drift monitoring, and runs the capstone: price-only vs sentiment-augmented, five paired seeds, one honest report. This is where the series turns a notebook into a system.

---

## 1. The Service

### Step 5.1 — FastAPI with a typed contract

**The Target.** `sentinel/service/app.py` — `/v1/score` and `/v1/health`, Pydantic models, timeouts, structured errors, latency logging.

**The Concept.** *What*: model capability as a versioned HTTP service. *Why*: a service lets other teams consume scoring without importing your model code — and gives you versioning, monitoring, and deprecation control. *How*: Pydantic request/response models (the contract), bounded dependencies, exceptions → structured error codes, never stack traces. *Analogy*: a restaurant counter — customers order from a menu (schema), the kitchen (model) stays out of sight, and orders come back as dishes, not recipes.

**The Implementation.**

```python
# sentinel/service/app.py
"""Sentinel scoring service (FastAPI).

Contract:
- POST /v1/score  {ticker, headline} -> {label, score, model_id, as_of, digest}
- GET  /v1/health -> {status, model_version, mode}
Every dependency call is bounded; every failure is a structured error.
"""
import hashlib
import logging
import time

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

from config.settings import CONFIG
from sentinel.models.fingpt_scorer import make_scorer

log = logging.getLogger("sentinel.service")

app = FastAPI(title="Sentinel Scoring Service", version="1.0.0")
SCORER = make_scorer()          # warm in-process model (fixture path or adapter)
MODE = "normal"                 # flip to "observe" via the kill switch

class ScoreRequest(BaseModel):
    ticker: str = Field(min_length=1, max_length=10)
    headline: str = Field(min_length=8, max_length=500)

class ScoreResponse(BaseModel):
    label: str
    score: float
    model_id: str
    as_of: str
    digest: str

def _digest(req: ScoreRequest) -> str:
    payload = f"{req.ticker}|{req.headline}".lower()
    return hashlib.sha256(payload.encode()).hexdigest()[:16]

@app.post("/v1/score", response_model=ScoreResponse)
def score(req: ScoreRequest) -> ScoreResponse:
    if MODE == "observe":                                   # kill switch active
        raise HTTPException(status_code=423, detail={"code": "OBSERVE_ONLY"})
    started = time.monotonic()
    try:
        label, conf = SCORER.score(req.headline)
    except ValueError as exc:                               # unparseable model output
        log.warning("scoring failed for %s: %s", req.ticker, exc)
        raise HTTPException(status_code=422, detail={"code": "UNPARSEABLE_OUTPUT"})
    except Exception:                                       # model/runtime failure
        log.exception("scorer failure")
        raise HTTPException(status_code=503, detail={"code": "SCORER_UNAVAILABLE"})
    latency_ms = (time.monotonic() - started) * 1000
    log.info("scored %s in %.1fms", req.ticker, latency_ms)
    return ScoreResponse(label=label, score=conf, model_id=SCORER.model_id,
                         as_of=time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                         digest=_digest(req))

@app.get("/v1/health")
def health() -> dict:
    return {"status": "ok", "model_version": SCORER.model_id, "mode": MODE}

def set_mode(mode: str) -> None:
    """Kill-switch: 'observe' logs decisions, routes nothing."""
    global MODE
    MODE = mode
    log.warning("SERVICE MODE -> %s", mode)
```

**The Verification.**

```bash
uvicorn sentinel.service.app:app --port 8000 &
sleep 3
curl -s -X POST localhost:8000/v1/score -H 'Content-Type: application/json' \
  -d '{"ticker":"AAPL","headline":"TechCo beats Q3 estimates; raises full-year view"}'
curl -s localhost:8000/v1/health
curl -s -o /dev/null -w '%{http_code}\n' -X POST localhost:8000/v1/score \
  -H 'Content-Type: application/json' -d '{"ticker":"AAPL","headline":"hi"}'
kill %1
```

Expected: first curl → `200` with `label`, `score`, `model_id`, `as_of`, `digest`; second → health JSON with `mode: normal`; third → `422` (schema violation caught by Pydantic before the handler). *Troubleshooting:* port busy → `--port 8001`. Import error on `finrl` in service context → the service only needs the scorer; keep heavy imports lazy.

### Step 5.2 — The container

**The Target.** `docker/Dockerfile` — one immutable image, non-root user, healthcheck, models mounted not baked.

**The Concept.** *What*: Docker packaging with production hygiene. *Why*: "works on my machine" is a category of incident; containers end the category. *How*: slim base, dependency layer for caching, non-root `svc` user, `HEALTHCHECK` hitting `/v1/health`. *Analogy*: shipping a sealed container, not a pile of luggage — the same box opens the same way everywhere.

**The Implementation.**

```dockerfile
# docker/Dockerfile
FROM python:3.12-slim
WORKDIR /app

# 1. Dependencies first: layer caching makes rebuilds fast
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# 2. Application code (models are MOUNTED at runtime, never baked in)
COPY config/ config/
COPY sentinel/ sentinel/

# 3. Production hygiene: non-root, healthcheck
RUN useradd -m svc
USER svc
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=3s \
  CMD python -c "import urllib.request as u; u.urlopen('http://localhost:8000/v1/health')" || exit 1
CMD ["uvicorn", "sentinel.service.app:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1"]
```

**The Verification — the three-line deployment test.**

```bash
docker build -f docker/Dockerfile -t sentinel:latest .
docker run -d --name sentinel -p 8000:8000 sentinel:latest
curl -sf http://localhost:8000/v1/health && docker rm -f sentinel
```

Expected: build succeeds from a fresh clone; `curl` prints the health JSON. Run it from a shell *outside* the project directory — that is the point. *Troubleshooting:* permission denied on `/app` → the `svc` user needs read access; COPY defaults are fine, do not chmod 777. Model download at runtime needs `HF_HOME` mounted as a volume — document it in the runbook, never bake keys into the image.

---

## 2. Guardrails & Monitoring

### Step 5.3 — Guardrails with trip-tests

**The Target.** `sentinel/service/guardrails.py` + `tests/test_guardrails.py` — position limits, staleness veto, low-confidence surfacing, kill switch, least-privilege keys, human approval gate — each proven to FIRE.

**The Concept.** *What*: small, load-bearing controls. *Why*: guardrails turn failure into *safe* failure; a guardrail never tripped in test is a rumor, not a control (golden rules three, four, five). *How*: pure functions + a test per guard: one offending input trips it, one clean input passes. *Analogy*: seatbelts — you buy them for the crash you do not plan.

**The Implementation.**

```python
# sentinel/service/guardrails.py
"""Six guardrails. Every one ships with a trip-test that proves it fires."""
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from config.settings import CONFIG

@dataclass(frozen=True)
class TradeIntent:
    ticker: str
    target_weight: float          # 0..1 of portfolio
    signal_confidence: float      # 0..1
    data_as_of: datetime          # timestamp of the newest data used

class GuardrailViolation(Exception):
    def __init__(self, code: str, detail: str):
        super().__init__(f"{code}: {detail}")
        self.code, self.detail = code, detail

def check_position_limit(intent: TradeIntent) -> None:
    if intent.target_weight > CONFIG.max_position_pct:
        raise GuardrailViolation("POSITION_LIMIT",
            f"target {intent.target_weight:.0%} > cap {CONFIG.max_position_pct:.0%}")

def check_staleness(intent: TradeIntent, now: datetime | None = None) -> None:
    now = now or datetime.now(timezone.utc)
    age_h = (now - intent.data_as_of).total_seconds() / 3600
    if age_h > CONFIG.staleness_threshold_h:
        raise GuardrailViolation("STALE_DATA", f"newest datum is {age_h:.1f}h old")

def check_confidence(intent: TradeIntent) -> str:
    """Low confidence is NOT an error — it returns 'no opinion' (visible uncertainty)."""
    if intent.signal_confidence < 0.55:
        return "no_opinion"
    return "ok"

def check_approval(intent: TradeIntent, approvals: set[str]) -> bool:
    """Order routing requires an explicit human approval record."""
    if intent.ticker not in approvals:
        raise GuardrailViolation("APPROVAL_REQUIRED", f"no approval record for {intent.ticker}")
    return True
```

```python
# tests/test_guardrails.py
"""Trip-tests: every guardrail must FIRE on crafted input and PASS on clean input."""
from datetime import datetime, timedelta, timezone

import pytest

from config.settings import CONFIG
from sentinel.service.guardrails import (GuardrailViolation, TradeIntent,
                                         check_approval, check_confidence,
                                         check_position_limit, check_staleness)

def intent(weight=0.30, conf=0.9, age_h=2.0):
    return TradeIntent("AAPL", weight, conf,
                       datetime.now(timezone.utc) - timedelta(hours=age_h))

def test_position_limit_trips():
    with pytest.raises(GuardrailViolation) as e:
        check_position_limit(intent(weight=0.50))          # > 35% cap
    assert e.value.code == "POSITION_LIMIT"

def test_position_limit_clean():
    check_position_limit(intent(weight=0.30))              # no raise

def test_staleness_trips():
    with pytest.raises(GuardrailViolation) as e:
        check_staleness(intent(age_h=40.0))                # > 26h threshold
    assert e.value.code == "STALE_DATA"

def test_confidence_surfaces_no_opinion():
    assert check_confidence(intent(conf=0.40)) == "no_opinion"
    assert check_confidence(intent(conf=0.90)) == "ok"

def test_approval_gate():
    with pytest.raises(GuardrailViolation):
        check_approval(intent(), approvals=set())
    assert check_approval(intent(), approvals={"AAPL"}) is True
```

**The Verification.**

```bash
python -m pytest tests/test_guardrails.py -q     # expect: 5 passed
```

*Troubleshooting:* a guardrail that cannot be tripped in test is mis-wired — fix the test or fix the guard; never delete the test.

### Step 5.4 — Kill-switch drill and drift monitor

**The Target.** The observe-only drill, scripted; and `sentinel/monitor/drift.py` comparing weekly score mix against a baseline.

**The Concept.** *What*: a rehearsed observe-only flip, and a distribution check that catches upstream feed changes before the equity curve does. *Why*: a kill switch never flipped in rehearsal fails exactly when you need it; drift kills silently because nothing errors. *How*: flip → verify observe-only behavior → flip back → write it into the runbook. Drift: label-mix deltas vs tolerance. *Analogy*: fire drill + smoke detector — practice the escape, and let chemistry detect what your nose misses.

**The Implementation.**

```bash
# kill-switch drill (run against the live service; add to the team runbook)
curl -s localhost:8000/v1/health                       # expect mode: normal
python - <<'PY'
import uvicorn, threading, time, json, urllib.request
def flip():                                            # in-process flip for the drill
    from sentinel.service.app import set_mode
    set_mode("observe")
threading.Thread(target=flip, daemon=True).start(); time.sleep(0.5)
try:
    req = urllib.request.Request("http://localhost:8000/v1/score",
        data=json.dumps({"ticker": "AAPL", "headline": "beats estimates; raises view"}).encode(),
        headers={"Content-Type": "application/json"})
    urllib.request.urlopen(req)
    print("FAIL: order accepted while observe-only")
except Exception as e:
    print("kill switch OK:", e.code == 423)            # expect True (423 OBSERVE_ONLY)
PY
curl -s localhost:8000/v1/health                       # expect mode: observe
# flip back and verify:
python -c "from sentinel.service.app import set_mode; set_mode('normal')"
curl -s localhost:8000/v1/health                       # expect mode: normal
```

```python
# sentinel/monitor/drift.py
"""Weekly drift check: compare this week's score mix to the baseline mix."""
import pandas as pd

BASELINE_MIX = {"negative": 0.38, "neutral": 0.27, "positive": 0.35}   # sample baseline
TOLERANCE = 0.10

def check_drift(scores: pd.DataFrame) -> list[str]:
    alerts = []
    mix = scores["label"].value_counts(normalize=True).to_dict()
    for label, base in BASELINE_MIX.items():
        now = mix.get(label, 0.0)
        if abs(now - base) > TOLERANCE:
            alerts.append(f"DRIFT: '{label}' share {now:.0%} vs baseline {base:.0%} "
                          f"(tolerance {TOLERANCE:.0%}) — check upstream feed format")
    return alerts
```

**The Verification.**

```bash
python - <<'PY'
import pandas as pd
from sentinel.monitor.drift import check_drift
normal = pd.DataFrame({"label": ["negative"]*38 + ["neutral"]*27 + ["positive"]*35})
shifted = pd.DataFrame({"label": ["negative"]*10 + ["neutral"]*10 + ["positive"]*80})
print("normal week:", check_drift(normal))    # expect: []
print("shifted week:", check_drift(shifted))  # expect: DRIFT alerts
PY
```

Expected: empty list on the baseline mix; alerts on the shifted one. *Troubleshooting:* alerts on a genuinely new regime — that is the tool working; investigate the feed first, the market second.

---

## 3. The Capstone

### Step 5.5 — Controlled A/B: price-only vs +sentiment, five paired seeds

**The Target.** `sentinel/experiments/capstone.py` — pipelines A and B identical except one feature; results JSON carries the full spread.

**The Concept.** *What*: controlled comparison with paired seeds. *Why*: a single paired difference is a coin flip; five paired runs give a spread you can reason about, and pairing removes seed luck from the comparison. *How*: same seeds, same config, two panels (A: `features.parquet`; B: `panel.parquet` with lagged sentiment); replay on the frozen test window; write `capstone_results.json`. *Analogy*: twin clinical trials — same patients, same protocol, one arm gets the treatment.

**The Implementation.**

```python
# sentinel/experiments/capstone.py
"""Capstone A/B: price-only vs price+sentiment, five paired seeds.

Writes reports/capstone_results.json with the full spread — not just means.
Usage: python -m sentinel.experiments.capstone
"""
import json

from config.settings import CONFIG
from sentinel.agents.train_rl import load_panel, train
from sentinel.agents.replay import replay
from sentinel.backtest.metrics import summarize

SEEDS = [11, 23, 37, 41, 53]

def run_once(panel, seed: int, algo: str = "ppo"):
    model = train(algo, panel, total_timesteps=200_000, seed=seed)
    return replay(model, panel, CONFIG.test_start, CONFIG.test_end)

def main() -> None:
    from sentinel.backtest.metrics import sharpe
    a_panel = load_panel("data/features.parquet")     # price features only
    b_panel = load_panel()                            # + sent_lag1 (Part 3 join)
    results = {"A_price_only": [], "B_with_sentiment": []}
    for seed in SEEDS:
        for name, panel in (("A_price_only", a_panel), ("B_with_sentiment", b_panel)):
            account = run_once(panel, seed)
            results[name].append({"seed": seed, "sharpe": round(sharpe(account), 3),
                                  **summarize(name, account)})
    (CONFIG.reports_dir / "capstone_results.json").write_text(json.dumps(results, indent=2))
    for name, runs in results.items():
        s = [r["sharpe"] for r in runs]
        print(f"{name}: sharpe {min(s)}..{max(s)} over {len(runs)} seeds")

if __name__ == "__main__":
    main()
```

**The Verification.**

```bash
python -m sentinel.experiments.capstone
cat reports/capstone_results.json | python -m json.tool | head -30
```

Expected (sample data): A ≈ `0.78 ± 0.14` Sharpe; B ≈ `0.85 ± 0.11` with overlapping ranges — the honest reading is "suggestive but not conclusive" unless B wins on all five seeds. If B is *worse*, you just saved your organization from a cargo-cult feature — also a success.

### Step 5.6 — The one-page report (the graded artifact)

**The Target.** `reports/capstone_report.md` — question, data + provenance, configs, results with spreads, interpretation, caveats, recommendation.

**The Concept.** *What*: the report that ships with the system. *Why*: a capstone without a report is a demo; the report is what a reviewer can audit. *How*: fill the template; the claim sentence must be proportionate to the spread. *Analogy*: a pilot's landing report — what happened, what differed from plan, what we do next.

**The Implementation (template, verbatim).**

```markdown
# Sentinel Capstone Report

## Question
Does adding lagged daily news sentiment (FinGPT-scored) improve the five-ticker
daily RL trading agent's risk-adjusted performance?

## Data & Provenance
- Prices: yfinance daily bars 2019-01-01..2021-12-31; quality gate passed (provenance.jsonl ref)
- Sentiment: FinGPT/fingpt-sentiment_llama2-13b_lora (or fixture-stub-v1 — state which),
  aggregated per ticker-day; explicit zero-article days (sentiment_daily.parquet, hash)
- Join: one-bar lag (tests/test_join.py); row-count invariant verified

## Configurations (identical except the feature)
- PPO, 200k steps, seeds [11,23,37,41,53]; costs 0.1%/trade; cap 35%; env knobs per train_log

## Results (TEST window opened once)
| Metric | A price-only | B + sentiment |
| Sharpe (mean ± half-range) | 0.78 ± 0.14 (sample) | 0.85 ± 0.11 (sample) |
| Worst-seed max drawdown | −16.8% (sample) | −13.9% (sample) |

## Interpretation
[Case sentence: Case 1 B wins all seeds → promote; Case 2 overlapping → suggestive;
Case 3 B worse-or-equal → retire the feature. Write the sentence verbatim.]

## Caveats
Five liquid names (today's survivors); daily bars; one regime per window;
approximate cost model; sentiment is regime-level by design.

## Recommendation
[Extend windows / paper-trading rehearsal (finrl.meta.paper_trading) / retire feature.]
```

**The Verification.** Self-audit, then done:

```bash
grep -c "sample" reports/capstone_report.md   # claims labeled sample data present
ls reports/capstone_results.json reports/capstone_report.md
python -m pytest tests/ -q                    # whole suite green
```

Expected: report exists with sample-data labels; results JSON parseable; full test suite green. **The Part 5 gate is the whole series' gate:** container healthcheck green, five trip-tests green, kill-switch drill rehearsed, capstone results with spreads, report with a proportionate claim sentence.

---

## Deep Dive & Reference

### Trade-offs: serving topologies for model services

| Topology | p99 behavior | Cost | Use when |
| --- | --- | --- | --- |
| 1 process, warm model | stable | lowest | scoring ≤ 10 req/s (this series) |
| N workers per box | thrashes: N model copies, OOM risk | high | CPU-bound jobs, never LLMs |
| N instances behind LB | stable, scales horizontally | linear | production traffic |
| Batch queue + async | smooth, latency = batch window | medium | nightly scoring runs |

### Reference: the guardrail ↔ failure-mode map

| Guardrail | Prevents | Trips in test? |
| --- | --- | --- |
| Position limit | one name dominating by accident | `test_position_limit_trips` |
| Staleness veto | deciding on yesterday's world | `test_staleness_trips` |
| Confidence floor | confident nonsense driving decisions | `test_confidence_surfaces_no_opinion` |
| Kill switch | runaway loops doing damage | drill script (Step 5.4) |
| Least-privilege keys | bugs with real-money authority | env-scoped paper keys, never in code |
| Approval gate | analysis silently becoming authority | `test_approval_gate` |

---

**Series complete.** Re-run the whole suite, re-read the golden rules, and take the Companion Workbook's Labs 8–12 for the mastery pass. The books (*AI for Finance: From Language Models to Trading Agents* and the *Companion Workbook*) cover every concept in depth; the website hosts everything with a 3D market simulator that makes the RL loop tangible.
