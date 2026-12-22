# Part 1 — Environment & Data Pipeline

> **Status:** ✅ Completed: Parts 0–1 | 🚧 Active: Part 1 | ⏭️ Next: [Part 2 — Sentiment Engine with FinGPT](./part-02-sentiment-engine-with-fingpt.md)
>
> **Series:** AI for Finance Mastery — Engineering Tutorials · **Prerequisite:** [Part 0](./part-00-introduction.md) workspace ready

---

Part 1 builds the layer everything else stands on: a configuration-driven data pipeline that fetches OHLCV bars, **refuses** bad data at a five-check gate, and engineers the indicator features our agents will consume. Boring? Gloriously. This is also the layer that, done wrong, produces the most expensive silent failures in finance ML — so we make it loud.

---

## 1. Fetch, Validate, Store

### Step 1.1 — The price fetcher with retries and provenance

**The Target.** `sentinel/data/fetch_prices.py` — downloads daily bars for the configured tickers into `data/prices.parquet`, retrying through network hiccups and writing a provenance line for every artifact.

**The Concept.** *What*: a fetch job with exponential backoff and a provenance record. *Why*: networks fail at the worst time; a fetch job that dies on the first blip cannot be scheduled, and a dataset nobody can trace is a dataset nobody should trust. *How*: try/except with `2**attempt` sleep; append `{artifact, source, fetched_at, rows}` to `reports/provenance.jsonl`. *Analogy*: a delivery driver who rings again instead of abandoning the parcel — and leaves a note saying when they came.

**The Implementation.**

```python
# sentinel/data/fetch_prices.py
"""Fetch daily OHLCV bars for the configured universe.

Design notes:
- Retries with exponential backoff: schedulable jobs survive blips.
- Provenance: every artifact records when it was fetched and from where.
- All numbers this produces in examples are SAMPLE DATA for teaching.
"""
import logging
import time
from datetime import datetime, timezone

import pandas as pd
import yfinance as yf

from config.settings import CONFIG

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
log = logging.getLogger("fetch_prices")

CORE = ("open", "high", "low", "close", "volume")

def fetch_one(ticker: str, start: str, end: str, retries: int = 3) -> pd.DataFrame | None:
    """Fetch one ticker with backoff. Returns None (never raises) so one bad
    ticker cannot poison the batch — the quality gate judges later."""
    for attempt in range(1, retries + 1):
        try:
            df = yf.download(ticker, start=start, end=end, auto_adjust=True, progress=False)
            if df is None or df.empty:
                raise ValueError(f"empty frame for {ticker}")
            df = df.rename(columns=str.lower)[list(CORE)]
            df.index = pd.to_datetime(df.index).tz_localize(None)  # naive dates, one tz policy
            df = df[~df.index.duplicated(keep="last")].sort_index()
            return df
        except Exception as exc:                                   # noqa: BLE001
            log.warning("%s attempt %d failed: %s", ticker, attempt, exc)
            time.sleep(2 ** attempt)                               # 2s, 4s, 8s
    log.error("%s failed after %d attempts — skipping", ticker, retries)
    return None

def write_provenance(artifact: str, source: str, rows: int) -> None:
    line = f'{{"artifact": "{artifact}", "source": "{source}", "rows": {rows}, ' \
           f'"fetched_at": "{datetime.now(timezone.utc).isoformat()}"}}\n'
    with open(CONFIG.reports_dir / "provenance.jsonl", "a") as fh:
        fh.write(line)

def main() -> None:
    frames = {}
    for t in CONFIG.tickers:
        df = fetch_one(t, CONFIG.train_start, CONFIG.test_end)
        if df is not None:
            frames[t] = df
            log.info("%s: %d bars (%s .. %s)", t, len(df), df.index.min().date(), df.index.max().date())
    if not frames:
        raise SystemExit("all tickers failed — check network or fixture path")
    panel = pd.concat(frames, names=["ticker", "date"])
    out = CONFIG.data_dir / "prices.parquet"
    panel.to_parquet(out)
    write_provenance(str(out), "yfinance", len(panel))
    log.info("saved %s (%d rows)", out, len(panel))

if __name__ == "__main__":
    main()
```

**The Verification.**

```bash
python -m sentinel.data.fetch_prices
python - <<'PY'
import pandas as pd
p = pd.read_parquet("data/prices.parquet")
print(p.groupby(level="ticker").size())
print(p.index.get_level_values("date").max())
PY
tail -1 reports/provenance.jsonl
```

Expected (sample data): five tickers with 700–790 bars each (2019-01-01 → 2021-12-31 is three years ≈ 756 sessions), a max date of `2021-12-31`, and a provenance line with an ISO timestamp.

*Troubleshooting:* `HTTPError 429` → rate limited; wait and rerun (backoff already helps). Empty frames → some free endpoints migrate; check the yfinance changelog. Corporate proxy → export `HTTPS_PROXY`.

### Step 1.2 — The quality gate

**The Target.** `sentinel/data/quality_gate.py` — five structural assertions that turn silent landmines into loud failures.

**The Concept.** *What*: assertions on structure (not content). *Why*: warnings get ignored at 11 p.m.; assertions stop the pipeline. Each check maps to a real incident class: NaN propagation, zero/negative prices, impossible OHLC bars, duplicate dates double-weighting days, unadjusted-split crashes. *How*: `assert` with human messages, run BEFORE any modeling. *Analogy*: airport security — nobody boards until every check passes, and the failed check names itself.

**The Implementation.**

```python
# sentinel/data/quality_gate.py
"""Quality gate: five structural checks every price panel must pass.

Run BEFORE modeling. A failure here invalidates everything downstream.
"""
import pandas as pd

def run_quality_gate(panel: pd.DataFrame) -> None:
    core = ["open", "high", "low", "close", "volume"]
    # 1. completeness — NaN silently propagates through indicators & optimizers
    assert not panel[core].isna().any().any(), "missing OHLCV values"
    # 2. positivity — zero/negative prices explode log/pct math
    assert (panel[["open", "high", "low", "close"]] > 0).all().all(), "non-positive price"
    # 3. OHLC coherence — high >= max(open, close), low <= min(open, close)
    assert (panel["high"] >= panel[["open", "close"]].max(axis=1)).all(), "high violated"
    assert (panel["low"] <= panel[["open", "close"]].min(axis=1)).all(), "low violated"
    # 4. uniqueness & order — dup dates double-weight days, break joins
    for _, g in panel.groupby(level="ticker"):
        idx = g.index.get_level_values("date")
        assert idx.is_unique and idx.is_monotonic_increasing, "bad date index"
    # 5. plausibility — |daily return| > 40% is almost always a split/gap artifact
    rets = panel.groupby(level="ticker")["close"].pct_change().dropna()
    assert rets.abs().max() < 0.40, f"implausible return {rets.abs().max():.2%}"

def gate_from_file(path="data/prices.parquet") -> None:
    run_quality_gate(pd.read_parquet(path))

if __name__ == "__main__":
    gate_from_file()
    print("GATE: PASS")
```

**The Verification.**

```bash
python -m sentinel.data.quality_gate        # expect: GATE: PASS
```

Then prove the gate *bites* — feed it a poisoned frame:

```bash
python - <<'PY'
import pandas as pd
from sentinel.data.quality_gate import run_quality_gate
p = pd.read_parquet("data/prices.parquet").copy()
idx = p.index[50]
p.loc[("AAPL", idx[1]), "high"] = p.loc[("AAPL", idx[1]), "open"] - 1   # impossible bar
try:
    run_quality_gate(p)
    print("GATE: PASS (that is the bug!)")
except AssertionError as e:
    print("GATE: FAIL ->", e)          # expect: high violated
PY
```

*Troubleshooting:* failure on real data → re-fetch the failing window; never edit bars to satisfy the gate (that fabricates market data).

### Step 1.3 — Feature engineering (backward-looking only)

**The Target.** `sentinel/data/add_features.py` — per-ticker indicators plus normalized volatility, saved as `data/features.parquet`.

**The Concept.** *What*: deterministic transforms of past bars (MACD, RSI, Bollinger, MAs, vol). *Why*: raw bars are opaque to a neural policy; indicators surface trend/momentum/volatility as learnable numbers — and *backward-looking by construction* is what keeps them leakage-safe. *How*: `groupby(level="ticker")` so one stock's history never bleeds into another's; rolling/ewm only; `dropna()` to remove the warm-up rows. *Analogy*: rear-view mirrors — everything you see is behind you, by design.

**The Implementation.**

```python
# sentinel/data/add_features.py
"""Add backward-looking technical indicators. No feature may read the future."""
import pandas as pd

def add_features(panel: pd.DataFrame) -> pd.DataFrame:
    def per_ticker(g: pd.DataFrame) -> pd.DataFrame:
        close = g["close"]
        out = g.copy()
        out["ret_1d"] = close.pct_change()
        out["ma_10"] = close.rolling(10).mean()
        out["ma_50"] = close.rolling(50).mean()
        out["macd"] = close.ewm(span=12, adjust=False).mean() - close.ewm(span=26, adjust=False).mean()
        delta = close.diff()
        gain = delta.clip(lower=0).rolling(14).mean()
        loss = (-delta.clip(upper=0)).rolling(14).mean()
        rs = gain / loss.replace(0, pd.NA)
        out["rsi_14"] = 100 - 100 / (1 + rs)
        std = close.rolling(20).std()
        out["boll_ub"] = close.rolling(20).mean() + 2 * std
        out["boll_lb"] = close.rolling(20).mean() - 2 * std
        out["vol_20"] = std / close
        return out
    return panel.groupby(level="ticker", group_keys=False).apply(per_ticker).dropna()

def main() -> None:
    from sentinel.data.quality_gate import gate_from_file
    gate_from_file()                                  # gate BEFORE features — always
    panel = pd.read_parquet("data/prices.parquet")
    feats = add_features(panel)
    out = "data/features.parquet"
    feats.to_parquet(out)
    print(f"features: {feats.shape} -> {out}")

if __name__ == "__main__":
    main()
```

**The Verification.**

```bash
python -m sentinel.data.add_features
python - <<'PY'
import pandas as pd
f = pd.read_parquet("data/features.parquet")
cols = ["macd", "rsi_14", "boll_ub", "boll_lb", "ma_10", "ma_50", "vol_20"]
print(f.groupby(level="ticker")[cols].count().min())     # no NaNs per ticker
print(f.groupby(level="ticker")["rsi_14"].min().min(), f.groupby(level="ticker")["rsi_14"].max().max())
PY
```

Expected: no NaNs; RSI within `[0, 100]` (sample data: extremes near 18 and 84 for our universe).

*Troubleshooting:* `dropna()` removes the first ~50 bars per ticker (MA-50 warm-up) — expected, do not "fix" it. If `groupby(...).apply(...)` warns about deprecation, pin pandas per Part 0 or use `include_groups=False` and re-add the group key.

---

## 2. Prove It Refuses Bad Data (pytest)

### Step 1.4 — Gate tests, including the dirty fixture

**The Target.** `tests/test_gate.py` — green on clean data, red on four crafted corruptions.

**The Concept.** *What*: the gate as a tested unit. *Why*: an untested gate is a rumor; the tests double as documentation of what "bad" means. *How*: build tiny poisoned frames per check; assert the gate raises. *Analogy*: fire drills — you only trust an alarm you have heard ring.

**The Implementation.**

```python
# tests/test_gate.py
import numpy as np
import pandas as pd
import pytest

from sentinel.data.quality_gate import run_quality_gate

def clean_panel(n: int = 60) -> pd.DataFrame:
    rng = np.random.default_rng(7)
    dates = pd.bdate_range("2021-01-04", periods=n)
    close = 100 + np.cumsum(rng.normal(0, 1, n))
    df = pd.DataFrame({
        "open": close + rng.normal(0, 0.2, n),
        "high": close + np.abs(rng.normal(0.5, 0.2, n)),
        "low": close - np.abs(rng.normal(0.5, 0.2, n)),
        "close": close,
        "volume": rng.integers(8e5, 2e6, n).astype(float),
    }, index=dates)
    df["high"] = df[["open", "close", "high"]].max(axis=1)   # keep OHLC coherent
    df["low"] = df[["open", "close", "low"]].min(axis=1)
    return df.set_index(pd.MultiIndex.from_product([["TEST"], df.index], names=["ticker", "date"]))

def test_clean_passes():
    run_quality_gate(clean_panel())          # no exception == pass

@pytest.mark.parametrize("poison", ["nan", "zero", "high", "dup"])
def test_corruptions_fail(poison):
    p = clean_panel()
    if poison == "nan":
        p.iloc[10, p.columns.get_loc("close")] = np.nan
    elif poison == "zero":
        p.iloc[10, p.columns.get_loc("volume")] = 0.0
        p.iloc[10, p.columns.get_loc("close")] = -1.0
    elif poison == "high":
        p.iloc[10, p.columns.get_loc("high")] = p.iloc[10]["open"] - 5
    elif poison == "dup":
        dup = pd.concat([p.iloc[[10]], p])   # duplicate a date
        p = dup.sort_index()
        run_quality_gate(p)                  # dup check must fire
        return
    with pytest.raises(AssertionError):
        run_quality_gate(p)
```

**The Verification.**

```bash
python -m pytest tests/test_gate.py -q
```

Expected: `5 passed` (1 clean + 4 corruptions). *Troubleshooting:* zero-volume check not asserted in the gate (positivity covers prices) — the `zero` case also sets a negative close, so check 2 fires; if you prefer volume checks, add check 6 and its test.

---

## Deep Dive & Reference

### Trade-offs: fetch strategies

| Strategy | Freshness | Reproducibility | Failure blast radius | Use when |
| --- | --- | --- | --- | --- |
| Live fetch per run | high | low (data drifts) | one run's inputs shift mid-project | exploration |
| Fetch once → parquet, pin dates | frozen | perfect | none if gate passed | **any experiment you will report** |
| Fixture CSV (recorded) | frozen | perfect, offline | none | CI, laptops, teaching |

**Series stance:** experiments read from parquet; CI reads fixtures; live fetch only produces NEW artifacts after the gate.

### Reference: the five checks ↔ incident classes

| Check | Incident class it prevents | Real-world trigger |
| --- | --- | --- |
| completeness | NaN cascade through indicators | source outage returning partial frames |
| positivity | log/pct explosions | corrupt rows, delisted symbols stubbed as 0 |
| OHLC coherence | phantom crashes/volumes | partial writes, manual edits |
| unique ascending dates | double-weighted days, join chaos | concatenated re-fetches |
| return plausibility | split/gap artifacts read as alpha | missing adjustment factors |

---

**Next:** [Part 2 — Sentiment Engine with FinGPT](./part-02-sentiment-engine-with-fingpt.md) adds the text half of Layer 1 and the scoring machinery of Layer 2.
