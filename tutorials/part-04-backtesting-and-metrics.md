# Part 4 — Backtesting & Metrics

> **Status:** ✅ Completed: Parts 0–4 | 🚧 Active: Part 4 | ⏭️ Next: [Part 5 — Production Deployment & Capstone](./part-05-production-deployment-and-capstone.md)
>
> **Series:** AI for Finance Mastery — Engineering Tutorials · **Prerequisite:** [Part 3](./part-03-rl-trading-agent-with-finrl.md) — trained agents + passing sanity replays

---

Part 4 is the honesty engine: correct metric code, the five-seed rule, walk-forward evaluation with a run ledger, and a forensic hunt through a deliberately corrupted backtest. Every failed quant fund had a beautiful backtest; this part is how yours stays honest.

---

## 1. Metrics That Survive a Review Board

### Step 4.1 — Sharpe, max drawdown, total return (correctly)

**The Target.** `sentinel/backtest/metrics.py` — the three metrics from an account-value series, in the right units, with a hand-checkable toy case.

**The Concept.** *What*: return per unit of volatility (Sharpe, annualized √252 for daily data), worst peak-to-trough decline (MDD), and simple total return. *Why*: return alone is the most gameable number in finance; MDD is what risk committees feel; Sharpe compares strategies on a risk-adjusted basis. Units matter: Sharpe is defined on *returns* (`pct_change`), not dollar diffs — the lab's favorite bug. *How*: pure functions over a `pd.Series`. *Analogy*: fuel economy — miles per gallon, not "how far I drove".

**The Implementation.**

```python
# sentinel/backtest/metrics.py
"""Portfolio metrics from an account-value series. Units: returns, annualized 252."""
import numpy as np
import pandas as pd

TRADING_DAYS = 252

def total_return(account: pd.Series) -> float:
    return float(account.iloc[-1] / account.iloc[0] - 1.0)

def max_drawdown(account: pd.Series) -> float:
    peak = account.cummax()
    return float(((account - peak) / peak).min())

def sharpe(account: pd.Series) -> float:
    rets = account.pct_change().dropna()          # RETURNS, not dollar diffs
    if rets.std() == 0:
        return 0.0
    return float(np.sqrt(TRADING_DAYS) * rets.mean() / rets.std())

def summarize(name: str, account: pd.Series) -> dict:
    return {
        "strategy": name,
        "final_value": round(float(account.iloc[-1]), 2),
        "total_return": round(total_return(account), 4),
        "sharpe": round(sharpe(account), 3),
        "max_drawdown": round(max_drawdown(account), 4),
    }
```

**The Verification** (hand-check first, code second).

```bash
python - <<'PY'
import pandas as pd
from sentinel.backtest.metrics import summarize
toy = pd.Series([100, 102, 101, 105, 103, 107], dtype=float)
print(summarize("toy", toy))
# hand math:
#   total return = 107/100 - 1 = +7.0%
#   peaks  [100,102,102,105,105,107]; drawdowns [0,0,-0.98%,0,-1.90%,0] -> MDD = -1.90%
#   returns [+2,-0.98,+3.96,-1.90,+3.88]% ; mean 1.392% ; std 2.598%
#   per-step sharpe 0.536 ; annualized x sqrt(252) ~= 8.51 (6 points = toy scale only)
PY
```

Expected: `total_return 0.07`, `sharpe ≈ 8.51`, `max_drawdown ≈ -0.019` (toy numbers; annualization is meaningless on six points — say so in any report).

*Troubleshooting:* your Sharpe is ~2× someone else's → they used `diff()` (dollar units) instead of `pct_change()`; units are the whole ballgame.

### Step 4.2 — The five-seed rule

**The Target.** `sentinel/backtest/seeds.py` — five seeds per strategy, spread table as the deliverable.

**The Concept.** *What*: retrain per seed, replay each, report mean ± half-range and worst-case MDD. *Why*: RL training is stochastic; a single seed is an anecdote, and best-of-N selection is a bias, not a result. *How*: loop seeds `[11, 23, 37, 41, 53]`, collect `summarize()` dicts, aggregate. *Analogy*: judging a chef by one dish vs five tastings — you want the consistency, not the lucky plate.

**The Implementation.**

```python
# sentinel/backtest/seeds.py
"""Five-seed evaluation. Writes reports/seed_table.json — spreads, not anecdotes."""
import json
import numpy as np

from stable_baselines3 import PPO, A2C, DQN
from config.settings import CONFIG
from sentinel.agents.train_rl import load_panel, train
from sentinel.agents.replay import replay
from sentinel.backtest.metrics import summarize

SEEDS = [11, 23, 37, 41, 53]

def evaluate(algo: str, panel) -> list[dict]:
    rows = []
    for seed in SEEDS:
        model = train(algo, panel, total_timesteps=200_000, seed=seed)
        curve = replay(model, panel, CONFIG.test_start, CONFIG.test_end)
        rows.append({"seed": seed, **summarize(f"{algo}", curve)})
    return rows

def spread(rows: list[dict]) -> dict:
    sharpes = np.array([r["sharpe"] for r in rows])
    mdds = np.array([r["max_drawdown"] for r in rows])
    return {"sharpe_mean": round(float(sharpes.mean()), 3),
            "sharpe_half_range": round(float((sharpes.max() - sharpes.min()) / 2), 3),
            "worst_mdd": round(float(mdds.min()), 4)}

def main() -> None:
    panel = load_panel()
    table = {algo: {"runs": evaluate(algo, panel)} for algo in ("ppo", "a2c", "dqn")}
    for algo, block in table.items():
        block["spread"] = spread(block["runs"])
    (CONFIG.reports_dir / "seed_table.json").write_text(json.dumps(table, indent=2))
    for algo, block in table.items():
        s = block["spread"]
        print(f"{algo}: sharpe {s['sharpe_mean']} ± {s['sharpe_half_range']} | worst MDD {s['worst_mdd']}")

if __name__ == "__main__":
    main()
```

**The Verification.**

```bash
python -m sentinel.backtest.seeds
cat reports/seed_table.json | python -c "import json,sys; t=json.load(sys.stdin); [print(a, b['spread']) for a,b in t.items()]"
```

Expected (sample data): PPO `0.78 ± 0.14`, A2C `0.71 ± 0.22`, DQN `0.52 ± 0.31`, worst MDDs `-16.8% / -19.2% / -21.4%`. Advance PPO — highest mean AND tightest spread AND shallowest worst-case. Selecting on mean alone is the forbidden move.

---

## 2. Forensics on a Corrupted Fixture

### Step 4.3 — The four landmines

**The Target.** `labfixtures/corrupt_backtest.py` — a deliberately biased pipeline reporting a glittering +38% (sample data) — and the fixed version.

**The Concept.** *What*: four planted biases (scaler leakage, lookahead feature, zero costs, test-window tuning). *Why*: recognizing corruption is a *skill* with a smell signature; practice on a known target. *How*: audit line by line, predict the honest result, fix, rerun. *Analogy*: a flight simulator engineered to fail — you learn the failure modes before you meet them at altitude.

**The Implementation (the fixture, verbatim).**

```python
# labfixtures/corrupt_backtest.py
"""SAMPLE corrupted pipeline for forensic practice. Do NOT imitate.
Reports +38% on the test window (sample data). Four landmines planted.
"""
import pandas as pd

def quick_backtest(panel: pd.DataFrame, lookback: int, cost: float) -> float:
    """Toy momentum backtest: long when 5d past momentum > 0, else cash."""
    p = panel.copy()
    p["sig"] = p.groupby("tic")["close"].pct_change(lookback)
    p["pos"] = (p["sig"] > 0).astype(int).groupby(p["tic"]).shift(1).fillna(0)
    p["ret"] = p.groupby("tic")["close"].pct_change().fillna(0)
    strat = p["pos"] * p["ret"] - cost * p["pos"].diff().abs().fillna(0)
    return float((1 + strat.groupby(p["date"]).mean()).prod() - 1)

def corrupt_pipeline(panel: pd.DataFrame) -> float:
    # --- landmine 1: scaler computed over train+test together ---
    mean, std = panel["close"].mean(), panel["close"].std()
    panel = panel.assign(z=(panel["close"] - mean) / std)

    # --- landmine 2: momentum feature that peeks (shift(-1)) ---
    panel["mom"] = panel.groupby("tic")["close"].pct_change(5).shift(-1)
    panel["sig"] = panel["mom"] > 0

    # --- landmine 3: zero transaction costs ---
    cost = 0.0

    # --- landmine 4: hyperparameter tuned on the TEST window ---
    best, best_lb = -9e99, None
    for lb in range(2, 21):
        r = quick_backtest(panel.assign(sig=panel["sig"]), lookback=lb, cost=cost)
        if r > best:
            best, best_lb = r, lb
    return quick_backtest(panel.assign(sig=panel["sig"]), lookback=best_lb, cost=cost)
```

**The Verification.**

```bash
python - <<'PY'
import pandas as pd
from labfixtures.corrupt_backtest import corrupt_pipeline
p = pd.read_parquet("data/features.parquet").rename_axis(["tic", "date"]).reset_index()
print("corrupted result:", f"{corrupt_pipeline(p):.1%}")
PY
```

Expected: ≈ `+38%` (sample data). Now the audit — find all four, fix them:

| Landmine | Evidence | Fix |
| --- | --- | --- |
| 1 scaler leakage | mean/std over full panel → z-scores know the future's price level | fit on train slice only (or drop `z` — the toy strategy doesn't use it) |
| 2 lookahead | `pct_change(5).shift(-1)` reads the NEXT 5 days | remove `.shift(-1)` — past momentum only |
| 3 zero costs | `cost = 0.0` rewards churn | `cost = CONFIG.transaction_cost_pct` (0.001) |
| 4 tuning leakage | loop maximizes the TEST-window result over 19 lookbacks | tune lookback on a validation slice carved from train; open test once |

```bash
# fixed version (save as labfixtures/fixed_backtest.py)
python - <<'PY'
import pandas as pd
from config.settings import CONFIG
from labfixtures.corrupt_backtest import quick_backtest

def honest_pipeline(p: pd.DataFrame) -> float:
    p = p.copy()
    p["sig"] = p.groupby("tic")["close"].pct_change(5) > 0        # past-only momentum
    train_mask = p["date"] <= CONFIG.train_end
    val = p[train_mask]
    best, best_lb = -9e99, None
    for lb in range(2, 21):                                        # tune on TRAIN-era data
        r = quick_backtest(val.assign(sig=val["sig"]), lookback=lb, cost=CONFIG.transaction_cost_pct)
        if r > best:
            best, best_lb = r, lb
    test = p[p["date"] >= CONFIG.test_start]                       # open test ONCE
    return quick_backtest(test.assign(sig=test["sig"]), lookback=best_lb, cost=CONFIG.transaction_cost_pct)

p = pd.read_parquet("data/features.parquet").rename_axis(["tic", "date"]).reset_index()
print("honest result:", f"{honest_pipeline(p):.1%}")
PY
```

Expected honest result (sample data): `+9%` to `+14%`. The ranking of impact is usually landmine 2 > 4 > 1 > 3 — report YOUR ranking with evidence, not this paragraph's.

---

## 3. Walk-Forward and the Release Checklist

### Step 4.4 — Walk-forward with a run ledger

**The Target.** `sentinel/backtest/walkforward.py` — rolling train/test folds, every run appended to `reports/run_ledger.jsonl`.

**The Concept.** *What*: train years 1–2 → test year 3; roll forward; concatenate out-of-sample segments. *Why*: one split is one dice roll; the concatenated curve is the honest one, and per-window stability reveals robustness vs regime-luck. The ledger is the structural antidote to multiple testing. *How*: fold list + append-only JSONL with config, seed, metrics, timestamp. *Analogy*: a lab notebook with numbered pages — you record the failed experiments too, *especially* those.

**The Implementation.**

```python
# sentinel/backtest/walkforward.py
"""Walk-forward evaluation with a run ledger. Every run gets recorded."""
import json
from datetime import date, timezone

from config.settings import CONFIG
from sentinel.agents.train_rl import load_panel, train
from sentinel.agents.replay import replay
from sentinel.backtest.metrics import summarize

FOLDS = [((("2018-01-01", "2019-12-31"), "2020")),
         ((("2019-01-01", "2020-12-31"), "2021")),
         ((("2020-01-01", "2021-12-31"), "2022"))]

def run_walkforward(algo: str = "ppo", seed: int = 42) -> None:
    panel = load_panel()
    ledger = CONFIG.reports_dir / "run_ledger.jsonl"
    for (w_start, w_end), test_year in FOLDS:
        CONFIG.train_start, CONFIG.train_end = w_start, w_end
        CONFIG.test_start, CONFIG.test_end = f"{test_year}-01-01", f"{test_year}-12-31"
        model = train(algo, panel, seed=seed)                 # saves per-fold log too
        account = replay(model, panel, CONFIG.test_start, CONFIG.test_end)
        row = summarize(f"{algo} {w_start[:4]}-{w_end[:4]} -> {test_year}", account)
        row.update({"run_at": date.today().isoformat(), "seed": seed, "algo": algo,
                    "config": {"cost": CONFIG.transaction_cost_pct}})
        with open(ledger, "a") as fh:
            fh.write(json.dumps(row) + "\n")
        print(row)
    # NOTE: data availability — fold 3 needs 2022 bars; extend the fetch window (Part 1)
    # or drop fold 3 from FOLDS for your dataset. Never fetch 2022 data and train on it.

if __name__ == "__main__":
    run_walkforward()
```

**The Verification.**

```bash
python -m sentinel.backtest.walkforward
wc -l reports/run_ledger.jsonl && tail -1 reports/run_ledger.jsonl
```

Expected: three folded runs printed with distinct windows; ledger lines equal runs; every line parseable JSON. *Troubleshooting:* fold 3 errors on missing 2022 data → fetch through `2022-12-31` once, gate it, rebuild features — or trim `FOLDS`.

### Step 4.5 — The ten-item release checklist, as code

**The Target.** `sentinel/backtest/checklist.py` — assert every Chapter 10 checklist item that can be automated; print the rest as evidence prompts.

**The Concept.** *What*: automation of honesty. *Why*: a checklist executed by hand drifts; coded checks run on every experiment. *How*: one function per check returning (ok, evidence). *Analogy*: preflight checklist — some items are switches (verify), some are walk-arounds (look).

**The Implementation.**

```python
# sentinel/backtest/checklist.py
"""Automated subset of the backtest release checklist. Run before showing results."""
import pandas as pd

from config.settings import CONFIG
from sentinel.data.quality_gate import run_quality_gate

def check(panel: pd.DataFrame) -> list[tuple[str, bool, str]]:
    out = []
    try:
        run_quality_gate(panel)
        out.append(("quality gate passes", True, "no assertion fired"))
    except AssertionError as e:
        out.append(("quality gate passes", False, str(e)))

    out.append(("costs non-zero", CONFIG.transaction_cost_pct > 0,
                f"cost={CONFIG.transaction_cost_pct}"))
    out.append(("position cap set", 0 < CONFIG.max_position_pct <= 1.0,
                f"cap={CONFIG.max_position_pct}"))

    # lookahead smell: any feature column correlated with NEXT bar's return beyond plausibility
    lag_ret = panel.groupby("tic")["close"].pct_change().shift(-1)
    for col in ("ret_1d", "macd", "rsi_14"):
        if col in panel:
            corr = panel[col].corr(lag_ret)
            out.append((f"{col} not clairvoyant", corr < 0.90, f"corr(next_ret)={corr:.2f}"))
    return out

if __name__ == "__main__":
    p = pd.read_parquet("data/panel.parquet")
    for name, ok, ev in check(p):
        print(f"{'PASS' if ok else 'FAIL'}  {name:<28} {ev}")
```

**The Verification.**

```bash
python -m sentinel.backtest.checklist
```

Expected: all PASS on the honest panel (correlations ~0.0–0.15; anything ≥ 0.90 means a feature is reading the future). The remaining human checklist items (five seeds reported, test opened once, ledger complete, claim proportionate) are evidenced in your run ledger and report — the workbook's Lab 9 grades them.

---

## Deep Dive & Reference

### Trade-offs: evaluation designs

| Design | Bias risk | Data hunger | Verdict |
| --- | --- | --- | --- |
| Single train/test split | high (one regime) | low | teaching only |
| Walk-forward, 3+ folds | low | medium | **series default** |
| K-fold cross-validation | invalid for time series (future leaks into train) | — | never for trading |
| Walk-forward + 5 seeds + ledger | lowest | high | capstone standard |

### Reference: bias smell table

| Bias | Smell | Automated check |
| --- | --- | --- |
| Lookahead | feature↔next-return corr ≥ 0.9; metrics collapse live | `checklist.py` correlation probe |
| Survivorship | universe = today's winners | human: state the limitation |
| Tuning leakage | test metric improves during tuning | process rule: validation slice |
| Cost blindness | hundreds of trades/day "profitable" | report turnover alongside return |

---

**Next:** [Part 5 — Production Deployment & Capstone](./part-05-production-deployment-and-capstone.md) wraps the engine in FastAPI + Docker, installs guardrails, and runs the honest A/B capstone.
