# Part 3 — RL Trading Agent with FinRL

> **Status:** ✅ Completed: Parts 0–3 | 🚧 Active: Part 3 | ⏭️ Next: [Part 4 — Backtesting & Metrics](./part-04-backtesting-and-metrics.md)
>
> **Series:** AI for Finance Mastery — Engineering Tutorials · **Prerequisite:** [Part 2](./part-02-sentiment-engine-with-fingpt.md) — daily sentiment + Part 1 features

---

Part 3 designs the trading MDP on paper, implements it with FinRL's `StockTradingEnv`, trains three agents (PPO, A2C, DQN) through the four-call skeleton, and — before trusting anything — proves the environment's accounting with **sanity replays**. The habit this part installs: verify the machine before judging the policy.

---

## 1. Design the MDP (on paper, before code)

### Step 3.1 — The design sheet

**The Target.** A written MDP specification that survives an adversarial read.

**The Concept.** *What*: state / action / reward / episode / constraints, concrete to the column name. *Why*: most failed RL-trading projects are MDP design failures — rewards that pay for doing nothing, states that leak the future, actions with no friction. Designing first is the cheapest risk reduction available. *How*: fill the sheet below; then run the adversary's audit (how do I maximize reward while doing the wrong thing?). *Analogy*: writing the rules of a board game before playing — ambiguous rules get exploited, always.

**The Implementation (design artifact, not code).**

```text
STATE  (per step, ~20 numbers, train-window standardized):
  per ticker: ret_1d, rsi_14, macd, (close - ma_50)/ma_50, vol_20   [5 × 5 = 25 … trim to ret/rsi/dist/vol = 20]
  portfolio:  position_units per ticker (5), cash_fraction (1)
  sentiment:  sent_lag1 per ticker (5), n_articles_lag1 per ticker (5)
ACTION (discrete, per rebalance step):
  0 = hold | 1 = buy 25% of cash spread equally | 2 = sell 25% of holdings spread equally
  illegal: none (env enforces caps) — shorts illegal (no borrow model)
REWARD:
  r_t = (V_t − V_{t−1})/V_{t−1}  −  cost_pct × |traded_notional_t|/V_{t−1}
  (reward_scaling=1e-4 applied by the env; no risk penalty in v1 — added in Lab 7)
EPISODE:
  one rolling 2-year window; terminal at window end; forced liquidation at close
  (a policy that never exits is a policy we cannot audit)
CONSTRAINTS (and where they live):
  position cap 35%  → environment (the agent must be UNABLE, not discouraged)
  staleness veto    → service layer (Part 5)
  turbulence gate   → FinRL env variant (Lab 7 extension)
```

**The Verification (adversary's audit — answer before coding).**

1. Do-nothing maximizes reward? → only in monotonic down-windows; our window mix includes up-markets, and the cost term does not pay for holding cash. Acceptable.
2. Churn maximizes reward? → cost term makes churn negative-EV. Blocked.
3. Concentration maximizes reward? → env-level 35% cap. Blocked.
4. Lookahead? → every state datum lagged to decision time; sentiment joins at T−1 (Part 3, Step 3.5). Blocked.

Any audit answer you cannot give is a design bug to fix *before* training.

---

## 2. Implement and Train

### Step 3.2 — Environment wiring (the four-call skeleton)

**The Target.** `sentinel/agents/train_rl.py` — build env from the panel, wrap, train, save with provenance.

**The Concept.** *What*: FinRL's `DataProcessor → env → DRLAgent.train_model → predict_model` pipeline, here with our panel (no re-download). *Why*: mastering the four calls makes the library legible; everything else is configuration. *How*: `StockTradingEnv` takes the feature DataFrame plus the MDP knobs; `get_sb_env()` vectorizes it for Stable-Baselines3. *Analogy*: a flight simulator — the cockpit (env) defines what the pilot (agent) sees and what happens when they move the sticks; the flight school (algorithm) does the teaching.

**The Implementation.**

```python
# sentinel/agents/train_rl.py
"""Train a DRL agent on the Sentinel panel. Knobs come from config — always."""
import json
import logging

import pandas as pd

from config.settings import CONFIG

log = logging.getLogger("train_rl")

INDICATORS = ["ret_1d", "macd", "rsi_14", "ma_10", "ma_50", "boll_ub", "boll_lb", "vol_20"]

def load_panel(path="data/panel.parquet") -> pd.DataFrame:
    """Sentinel panel: FinRL-style columns (tic/date) + features + optional sentiment."""
    df = pd.read_parquet(path)
    need = {"tic", "date", "close", *INDICATORS}
    missing = need - set(df.columns)
    if missing:
        raise ValueError(f"panel missing columns: {sorted(missing)}")
    return df

def build_env(panel: pd.DataFrame, start: str, end: str):
    from finrl.meta.env_stock_trading.env_stocktrading import StockTradingEnv
    window = panel[(panel["date"] >= start) & (panel["date"] <= end)].reset_index(drop=True)
    if window.empty:
        raise ValueError(f"empty window {start}..{end}")
    return StockTradingEnv(
        df=window,
        stock_dim=window["tic"].nunique(),
        hmax=100,                                  # max shares per trade
        initial_amount=100_000.0,
        buy_cost_pct=CONFIG.transaction_cost_pct,  # friction — never zero
        sell_cost_pct=CONFIG.transaction_cost_pct,
        reward_scaling=1e-4,                       # normalize reward magnitude
        tech_indicator_list=INDICATORS,
        turbulence_threshold=None,                 # v1: no regime gate (Lab 7 adds it)
        print_verbosity=0,
    )

def train(algo: str, panel: pd.DataFrame, total_timesteps: int = 200_000, seed: int = 42):
    from finrl.agents.stablebaselines3.models import DRLAgent
    env = build_env(panel, CONFIG.train_start, CONFIG.train_end)
    vec, _ = env.get_sb_env()
    agent = DRLAgent(vec)
    model = agent.get_model(algo, verbose=0, seed=seed)
    model = agent.train_model(model, total_timesteps=total_timesteps)
    model.save(CONFIG.models_dir / f"{algo}_agent.zip")
    (CONFIG.reports_dir / f"train_log_{algo}_s{seed}.json").write_text(json.dumps({
        "algorithm": algo, "timesteps": total_timesteps, "seed": seed,
        "tickers": list(CONFIG.tickers), "window": [CONFIG.train_start, CONFIG.train_end],
        "indicators": INDICATORS, "cost_pct": CONFIG.transaction_cost_pct,
        "reward_scaling": 1e-4, "initial_amount": 100_000.0,
    }, indent=2))
    log.info("saved %s agent (seed %d) + provenance", algo, seed)
    return model
```

**The Verification.**

```bash
python - <<'PY'
from sentinel.agents.train_rl import load_panel, build_env
from config.settings import CONFIG
p = load_panel()
env = build_env(p, CONFIG.train_start, CONFIG.train_end)
print("panel rows:", len(p), "| env ready, initial cash:", 100_000)
PY
```

Expected: panel row count (~780 × 5 tickers minus warm-up), env constructed without error. *Troubleshooting:* `panel missing columns` → re-run Part 1's `add_features` (and Part 3.5's join if sentiment columns are absent and you want pipeline B). Gym warning about deprecated API → harmless; FinRL targets `gym`/`gymnasium` shims.

### Step 3.3 — Frozen replay

**The Target.** `sentinel/agents/replay.py` — run a saved model over ANY window, deterministic, producing the account-value curve.

**The Concept.** *What*: replay = frozen policy + env loop. *Why*: evaluation means showing what a FIXED policy would have done on unseen data — re-training on test is the cardinal sin Part 4 hunts. *How*: `model.predict(obs, deterministic=True)` in a loop until `done`; pull `asset_memory` from the env. *Analogy*: a written exam — the policy has closed books; no peeking, no re-studying mid-exam.

**The Implementation.**

```python
# sentinel/agents/replay.py
"""Replay a frozen policy over a window -> daily account-value series."""
import pandas as pd

def replay(model, panel: pd.DataFrame, start: str, end: str) -> pd.Series:
    from sentinel.agents.train_rl import build_env
    env = build_env(panel, start, end)
    vec, _ = env.get_sb_env()
    obs = vec.reset()
    done, steps = False, 0
    while not done and steps < 500:                 # hard cap: 2y ≈ 504 bars
        action, _ = model.predict(obs, deterministic=True)
        obs, _, dones, _ = vec.step(action)
        done = bool(dones[0]); steps += 1
    curve = env.env_method("get_attr", "asset_memory")[0]
    return pd.Series(curve, name="account")
```

**The Verification.**

```bash
python - <<'PY'
from stable_baselines3 import PPO
from sentinel.agents.train_rl import load_panel
from sentinel.agents.replay import replay
from config.settings import CONFIG
m = PPO.load(CONFIG.models_dir / "ppo_agent.zip")
curve = replay(m, load_panel(), CONFIG.test_start, CONFIG.test_end)
print("steps:", len(curve), "start:", round(curve.iloc[0], 2), "end:", round(curve.iloc[-1], 2))
PY
```

Expected: ~504 steps, start `100000.0`, end varies (sample data: 96k–122k depending on seed/window). *Troubleshooting:* exactly 1 step → `done` fired immediately; check the window bounds (a test window that starts the day after train data but shares dates is a join bug, not an RL bug).

### Step 3.4 — Train all three algorithms

**The Target.** `sentinel/agents/run_all.py` — PPO, A2C, DQN at identical budgets.

**The Concept.** *What*: one command, three policies. *Why*: algorithm choice is an experiment, not a preference; identical budgets make the comparison fair. *How*: loop over a dict of SB3 classes, reuse train/replay. *Analogy*: three students, same syllabus, same exam hours.

**The Implementation.**

```python
# sentinel/agents/run_all.py
"""Train + save all configured agents. Usage: python -m sentinel.agents.run_all"""
import logging

from stable_baselines3 import PPO, A2C, DQN

from config.settings import CONFIG
from sentinel.agents.train_rl import load_panel, train

log = logging.getLogger("run_all")
ALGOS = {"ppo": PPO, "a2c": A2C, "dqn": DQN}

def main() -> None:
    panel = load_panel()
    for algo in ALGOS:
        train(algo, panel, total_timesteps=200_000, seed=42)

if __name__ == "__main__":
    main()
```

**The Verification.**

```bash
python -m sentinel.agents.run_all
ls models/ reports/ | sort
```

Expected: `a2c_agent.zip`, `dqn_agent.zip`, `ppo_agent.zip` and three `train_log_*_s42.json` files. Wall-clock (sample data, 4-core CPU): PPO ≈ 25 min, A2C ≈ 12 min, DQN ≈ 19 min. *Troubleshooting:* DQN on continuous-ish actions → FinRL's env exposes discrete actions for this config; if your SB3 version type-checks, pass `action_parser` per FinRL docs or stick to PPO/A2C first.

### Step 3.5 — The sentiment join (one-bar lag, no exceptions)

**The Target.** `sentinel/features/join_sentiment.py` — merge daily sentiment into the panel so day-T decisions see only sentiment dated ≤ T−1.

**The Concept.** *What*: per-ticker `shift(1)` on the sentiment columns before an as-of merge. *Why*: sentiment published at 07:30 on day T is already in day T's close — an agent that "reacts" to it at the close is harvesting the move, not predicting it. The lag makes safety provable. *How*: shift → left-merge on `(tic, date)` → fill structural zeros. *Analogy*: a stop-order book — you may only act on what the tape had printed before your decision timestamp.

**The Implementation.**

```python
# sentinel/features/join_sentiment.py
"""Merge daily sentiment with an explicit 1-bar lag. No exceptions, no shortcuts."""
import pandas as pd

def join_sentiment(features: pd.DataFrame, sentiment: pd.DataFrame) -> pd.DataFrame:
    sent = sentiment.sort_values(["ticker", "date"]).copy()
    sent["sent_lag1"] = sent.groupby("ticker")["sent_score"].shift(1)
    sent["n_articles_lag1"] = sent.groupby("ticker")["n_articles"].shift(1)

    merged = features.merge(
        sent[["ticker", "date", "sent_lag1", "n_articles_lag1"]],
        left_on=["tic", "date"], right_on=["ticker", "date"],
        how="left", validate="one_to_one",
    ).drop(columns=["ticker"])

    merged[["sent_lag1", "n_articles_lag1"]] = \
        merged[["sent_lag1", "n_articles_lag1"]].fillna({"sent_lag1": 0.0, "n_articles_lag1": 0})
    return merged

def main() -> None:
    feats = pd.read_parquet("data/features.parquet")
    feats = feats.rename_axis(["tic", "date"]).reset_index()      # FinRL column style
    senti = pd.read_parquet("data/sentiment_daily.parquet")
    panel = join_sentiment(feats, senti)
    panel.to_parquet("data/panel.parquet")
    print("panel:", panel.shape, "| sentiment coverage:",
          (panel["n_articles_lag1"] > 0).mean().round(3))

if __name__ == "__main__":
    main()
```

**The Verification.**

```bash
python -m sentinel.features.join_sentiment
python - <<'PY'
import pandas as pd
p = pd.read_parquet("data/panel.parquet")
a = p[p["tic"] == "AAPL"].sort_values("date").head(6)
print(a[["date", "close", "sent_lag1", "n_articles_lag1"]].to_string(index=False))
assert len(p) == len(pd.read_parquet("data/features.parquet"))   # join multiplied nothing
print("row-count invariant: OK")
PY
```

Expected: the first tradable day carries `sent_lag1=0` (nothing published the bar before the panel starts); sentiment values appear exactly one bar after their publication; row counts equal.

---

## 3. Sanity Replays (the machine check)

### Step 3.6 — Do-nothing and always-buy audits

**The Target.** `sentinel/backtest/sanity_replays.py` — verify environment accounting with two trivial policies.

**The Concept.** *What*: replay with an all-hold action and an all-buy action. *Why*: if do-nothing matches the buy-and-hold baseline to within rounding, cash/position accounting is coherent; if always-buy is visibly worse by the compounding of costs, cost accounting works. Any model surprise after that belongs to the model, not your code. *How*: wrap the SB3 model with a constant-action stub; reuse replay. *Analogy*: test-driving a car with hands off the wheel (it should coast straight) and full throttle (it should burn fuel) before blaming the GPS for a wrong turn.

**The Implementation.**

```python
# sentinel/backtest/sanity_replays.py
"""Sanity replays: prove env accounting before trusting any trained policy."""
import numpy as np
import pandas as pd

class ConstantPolicy:
    def __init__(self, action: int, n_tickers: int, mode: str = "per_ticker"):
        self.a = action; self.n = n_tickers; self.mode = mode
    def predict(self, obs, deterministic=True):
        if self.mode == "per_ticker":                  # FinRL envs: one action per ticker
            return np.full((self.n,), float(self.a)), None
        return np.array([[self.a]], dtype=float), None

def buy_and_hold(panel: pd.DataFrame, start: str, end: str, initial: float = 100_000.0) -> pd.Series:
    w = panel[(panel["date"] >= start) & (panel["date"] <= end)]
    close = w.pivot(index="date", columns="tic", values="close")
    return (close / close.iloc[0]).mean(axis=1) * initial

def run_sanity(panel: pd.DataFrame, start: str, end: str, n_tickers: int = 5) -> dict:
    from sentinel.agents.replay import replay
    hold = replay(ConstantPolicy(0, n_tickers), panel, start, end)      # hold = flat
    buy = replay(ConstantPolicy(1, n_tickers), panel, start, end)       # buy every step
    bah = buy_and_hold(panel, start, end)
    return {
        "do_nothing_final": float(hold.iloc[-1]),
        "buy_and_hold_final": float(bah.iloc[-1]),
        "always_buy_final": float(buy.iloc[-1]),
        "cost_drag_visible": float(buy.iloc[-1]) < float(bah.iloc[-1]),
    }

if __name__ == "__main__":
    from config.settings import CONFIG
    from sentinel.agents.train_rl import load_panel
    r = run_sanity(load_panel(), CONFIG.test_start, CONFIG.test_end)
    for k, v in r.items():
        print(f"{k}: {v}")
```

**The Verification.**

```bash
python -m sentinel.backtest.sanity_replays
```

Expected (sample data): `do_nothing_final` ≈ `buy_and_hold_final` (within ±0.5%; both ≈ equal-weight drift of the test window) and `cost_drag_visible: True` with always-buy visibly below baseline (≈ 0.5% entry friction plus noise).

*Troubleshooting:* do-nothing ≠ baseline → the env's action semantics differ from this config's assumption (per-ticker vector vs single scalar); read `step()` in `env_stocktrading.py` and match the action shape — that is exactly the machine-check working. Always-buy ABOVE baseline with zero costs → `transaction_cost_pct` is 0 in config; restore 0.001 (and reread Part 4).

---

## Deep Dive & Reference

### Trade-offs: action spaces

| Action space | Pros | Cons | Use when |
| --- | --- | --- | --- |
| Discrete {hold, buy, sell} | simple, DQN-compatible, easy audit | coarse sizing | daily bars, teaching (this series) |
| Continuous target weights | precise sizing, SAC/DDPG natural | harder to audit, more tuning | real allocation systems |
| Per-ticker vector | parallel rebalancing | wider policy net, slower learning | >5 names |

### Reference: FinRL env knobs that change behavior

| Knob | Effect if wrong | Series setting |
| --- | --- | --- |
| `transaction_cost_pct` | 0 → churn policies "win" | 0.001 both sides |
| `reward_scaling` | 1e-2 oscillates; 1e-6 flatlines | 1e-4 |
| `hmax` | huge → implausible fills vs volume | 100 shares/step |
| `turbulence_threshold` | None → no regime gate | None (v1); Part 4/Workbook add it |
| `initial_amount` | rewards become dollar-scale | 100_000 (value-normalized reward) |

---

**Next:** [Part 4 — Backtesting & Metrics](./part-04-backtesting-and-metrics.md) computes Sharpe/drawdown correctly, runs the five-seed rule, and hunts planted biases in a corrupted fixture.
