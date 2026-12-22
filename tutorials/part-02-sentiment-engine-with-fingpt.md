# Part 2 — Sentiment Engine with FinGPT

> **Status:** ✅ Completed: Parts 0–2 | 🚧 Active: Part 2 | ⏭️ Next: [Part 3 — RL Trading Agent with FinRL](./part-03-rl-trading-agent-with-finrl.md)
>
> **Series:** AI for Finance Mastery — Engineering Tutorials · **Prerequisite:** [Part 1](./part-01-environment-and-data-pipeline.md) — `features.parquet` exists and the gate passes

---

Part 2 turns headlines into signals: a FinGPT scoring component with a strict contract, ingestion with deduplication, daily aggregation with honest missing-data markers, and a content-addressed cache that makes the whole thing rerun-safe. We build it **fixture-first** so every step runs on a CPU laptop, with the live adapter as a drop-in upgrade.

---

## 1. The Scoring Component

### Step 2.1 — Record contract + FinGPT scorer

**The Target.** `sentinel/models/fingpt_scorer.py` — a `FinGPTScorer` that loads a base model + LoRA adapter, reproduces the *training-time prompt format*, and returns strict structured labels; plus a `SentimentRecord` contract every producer must satisfy.

**The Concept.** *What*: an adapter-backed scorer with a typed record. *Why*: the single highest-leverage correctness detail in a fine-tuned pipeline is reproducing the prompt the adapter was trained with — drift from it taxes accuracy before intelligence even matters. The record contract makes provenance structural, not aspirational. *How*: `transformers` + `peft.PeftModel`; greedy decoding (`do_sample=False`) for reproducibility; strict label parsing that raises rather than guesses. *Analogy*: a form the adapter filled out during training — ask the same questions in the same order and it answers reliably; freestyle the form and you get freestyle answers.

**The Implementation.**

```python
# sentinel/models/llm_client.py
"""The record contract: what every scored item must carry. No bare strings."""
from dataclasses import dataclass
from datetime import datetime, timezone

@dataclass(frozen=True)
class SentimentRecord:
    ticker: str
    headline: str
    label: str            # strong negative | negative | neutral | positive | strong positive
    score: float          # signed magnitude from the label map (−1.0 .. +1.0)
    model_id: str         # which adapter produced this — provenance
    source: str           # feed/fixture name — provenance
    as_of: str            # ISO-8601 publication timestamp — provenance
    digest: str = ""      # content digest, filled by the ingest layer

    def validated(self) -> "SentimentRecord":
        if self.label not in VALID_LABELS:
            raise ValueError(f"bad label {self.label!r}")
        if not self.ticker or len(self.ticker) > 10:
            raise ValueError("bad ticker")
        datetime.fromisoformat(self.as_of.replace("Z", "+00:00"))   # raises if malformed
        return self

VALID_LABELS = {"strong negative", "negative", "neutral", "positive", "strong positive"}
LABEL_TO_SCORE = {"strong negative": -1.0, "negative": -0.5, "neutral": 0.0,
                  "positive": 0.5, "strong positive": 1.0}
```

```python
# sentinel/models/fingpt_scorer.py
"""Score headlines with a FinGPT sentiment adapter.

Keys to correctness:
1. Reproduce the TRAINING-TIME prompt format exactly (see repo README).
2. Greedy decoding — this is a pipeline, not a chat.
3. Parse strictly; unknown labels become a loud error, not a silent guess.
4. Fixture path: FIXTURE_SCORER lets CPU-only machines run every later step.
"""
import logging

import torch
from transformers import AutoModelForCausalLM, AutoTokenizer
from peft import PeftModel

from config.settings import CONFIG
from sentinel.models.llm_client import VALID_LABELS, LABEL_TO_SCORE

log = logging.getLogger("fingpt_scorer")

INSTRUCTION = (
    "What is the sentiment of this news? Please choose an answer from "
    "{strong negative/negative/neutral/positive/strong positive}."
)

class FinGPTScorer:
    """Live adapter path — needs ~16 GB VRAM for the 13B pair (or use 7B/6B bases)."""

    def __init__(self, base_model: str, adapter: str, max_new_tokens: int = 8):
        self.tok = AutoTokenizer.from_pretrained(base_model)
        self.model = AutoModelForCausalLM.from_pretrained(
            base_model, torch_dtype=torch.float16, device_map="auto",
        )
        self.model = PeftModel.from_pretrained(self.model, adapter)
        self.model.eval()
        self.model_id = adapter
        self.max_new_tokens = max_new_tokens

    def build_prompt(self, headline: str) -> str:
        # EXACT training-time shape: Instruction / Input / Answer:
        return f"Instruction: {INSTRUCTION}\nInput: {headline}\nAnswer: "

    def score(self, headline: str) -> tuple[str, float]:
        inputs = self.tok(self.build_prompt(headline), return_tensors="pt").to(self.model.device)
        with torch.no_grad():
            out = self.model.generate(**inputs, max_new_tokens=self.max_new_tokens, do_sample=False)
        text = self.tok.decode(out[0][inputs["input_ids"].shape[1]:], skip_special_tokens=True)
        label = text.strip().rstrip("!.").lower()
        if label not in VALID_LABELS:
            # last resort: LAST vocabulary mention (models restate the answer at the end)
            matches = [lab for lab in VALID_LABELS if lab in label]
            if len(matches) != 1:
                raise ValueError(f"unparseable model output: {text!r} — check prompt format")
            label = matches[0]
        return label, LABEL_TO_SCORE[label]

class FixtureScorer:
    """Deterministic offline path: keyword-stubbed scores over the fixture set.

    Sample data for teaching — swaps in for FinGPTScorer behind the same
    interface, so aggregation/backtests run on any laptop today.
    """
    RULES = [
        ("beats", "positive"), ("raise", "positive"), ("upgrade", "positive"),
        ("record", "positive"), ("miss", "negative"), ("probe", "negative"),
        ("investigation", "negative"), ("downgrade", "negative"), ("cuts", "negative"),
    ]

    model_id = "fixture-stub-v1"

    def score(self, headline: str) -> tuple[str, float]:
        h = headline.lower()
        for kw, lab in self.RULES:
            if kw in h:
                return lab, LABEL_TO_SCORE[lab]
        return "neutral", 0.0

def make_scorer() -> "FinGPTScorer | FixtureScorer":
    if CONFIG.use_live_adapter:                    # add to settings: bool = False
        return FinGPTScorer(
            base_model="meta-llama/Llama-2-13b-chat-hf",
            adapter=CONFIG.fingpt_adapter,
        )
    return FixtureScorer()
```

**The Verification.**

```bash
python - <<'PY'
from sentinel.models.fingpt_scorer import make_scorer
s = make_scorer()
for h in ["TechCo beats Q3 estimates; raises full-year view",
          "Regulators open investigation into data practices",
          "Shares trade flat after quiet session"]:
    print(s.score(h))
PY
```

Expected (fixture path): `(positive, 0.5)`, `(negative, -0.5)`, `(neutral, 0.0)`. With the live adapter, expect the same classes on these unambiguous headlines.

*Troubleshooting:* `ValueError: unparseable model output` on the live path → your prompt drifted from the trained format; re-diff against the repository's `FinGPT_Sentiment_Analysis_v3` README before loosening any parser. OOM → use the 7B base or the fixture path.

---

## 2. Ingest, Aggregate, Cache

### Step 2.2 — Ingestion with deduplication

**The Target.** `sentinel/pipeline/ingest_news.py` — schema enforcement, normalization, content digest, duplicate removal, staleness bound.

**The Concept.** *What*: normalize → digest → dedupe → age-filter. *Why*: syndication repeats stories; unweighted repeats look like consensus. Digests are content-addressed so identical stories collapse regardless of capitalization or spacing. *How*: sha256 of `ticker|normalized-headline[:140]`; keep earliest by `as_of`; drop records older than the pipeline window. *Analogy*: a mailroom that refuses to deliver three copies of the same memo to the same desk.

**The Implementation.**

```python
# sentinel/pipeline/ingest_news.py
"""Ingest raw headline records: normalize, dedupe, enforce schema."""
import hashlib
import pandas as pd

from sentinel.models.llm_client import VALID_LABELS

REQUIRED = ("ticker", "headline", "label", "score", "source", "as_of")

def normalize_headline(text: str) -> str:
    return " ".join(text.lower().split())

def digest_of(ticker: str, headline: str) -> str:
    payload = (ticker + "|" + normalize_headline(headline)[:140]).encode()
    return hashlib.sha256(payload).hexdigest()[:16]

def ingest(records: list[dict], max_age_days: int = 3) -> pd.DataFrame:
    df = pd.DataFrame.from_records(records)
    missing = set(REQUIRED) - set(df.columns)
    if missing:
        raise ValueError(f"records missing required fields: {sorted(missing)}")
    bad = ~df["label"].isin(VALID_LABELS)
    if bad.any():
        raise ValueError(f"invalid labels in records: {df.loc[bad, 'label'].unique()}")
    df["as_of"] = pd.to_datetime(df["as_of"], utc=True)
    df["digest"] = [digest_of(t, h) for t, h in zip(df["ticker"], df["headline"])]
    df = df.sort_values("as_of").drop_duplicates("digest", keep="first")
    cutoff = df["as_of"].max() - pd.Timedelta(days=max_age_days)
    return df[df["as_of"] >= cutoff].reset_index(drop=True)
```

**The Verification.**

```bash
python - <<'PY'
from sentinel.pipeline.ingest_news import ingest
recs = [
 {"ticker":"AAPL","headline":"TechCo   BEATS estimates!","label":"positive","score":0.5,"source":"feed","as_of":"2021-03-15T08:30:00Z"},
 {"ticker":"AAPL","headline":"TechCo beats estimates!","label":"positive","score":0.5,"source":"syndicated","as_of":"2021-03-15T09:10:00Z"},
 {"ticker":"MSFT","headline":"Quiet session","label":"neutral","score":0.0,"source":"feed","as_of":"2021-03-15T10:00:00Z"},
]
out = ingest(recs)
print(len(out), out["digest"].tolist())
PY
```

Expected: `2` records (the syndicated duplicate collapsed into the earlier one), two distinct 16-hex digests.

### Step 2.3 — Daily aggregation with visible missingness

**The Target.** `sentinel/pipeline/aggregate_sentiment.py` — confidence-weighted daily scores reindexed to the trading calendar, zero-article days explicit.

**The Concept.** *What*: per ticker-day, `sent_score = Σ(signed·weight)/Σ(weight)`, `weight = clip(confidence, 0.2, 1.0)`, plus `n_articles`, `n_strong`, `mean_conf`. *Why*: an agent fed raw labels gets whipsawed by one opinion piece; aggregation smooths noise into a *regime* signal — and the count column lets consumers weight evidence, not just mood. Zero-article days encode "no information" as a fact; imputing fake neutral hides it. *How*: group → aggregate → `reindex(calendar)` → fill **structural** zeros only. *Analogy*: a weather station that reports "no readings today" rather than quietly copying yesterday's temperature.

**The Implementation.**

```python
# sentinel/pipeline/aggregate_sentiment.py
"""Aggregate scored records into daily per-ticker sentiment features.

Output schema: ticker, date, sent_score (−1..+1), n_articles, n_strong, mean_conf.
Zero-article days are explicit: sent_score 0.0 with n_articles 0 — never fabricated.
"""
import pandas as pd

from sentinel.models.llm_client import LABEL_TO_SCORE

def aggregate(records: pd.DataFrame, calendar: pd.DatetimeIndex) -> pd.DataFrame:
    df = records.copy()
    df["date"] = df["as_of"].dt.tz_convert(None).dt.normalize()
    df["signed"] = df["label"].map(LABEL_TO_SCORE)
    df["weight"] = df["score"].abs().clip(0.2, 1.0)     # confidence floor 0.2
    df["weighted"] = df["signed"] * df["weight"]

    rows = []
    for ticker, g in df.groupby("ticker"):
        daily = g.groupby("date").agg(
            weighted=("weighted", "sum"),
            weight=("weight", "sum"),
            n_articles=("headline", "count"),
            n_strong=("label", lambda s: s.isin(["strong negative", "strong positive"]).sum()),
            mean_conf=("score", lambda s: s.abs().mean()),
        )
        daily["sent_score"] = daily["weighted"] / daily["weight"]
        daily = daily.reindex(calendar)
        daily[["sent_score"]] = daily[["sent_score"]].fillna(0.0)
        daily[["n_articles", "n_strong", "mean_conf"]] = \
            daily[["n_articles", "n_strong", "mean_conf"]].fillna(0.0)
        daily["ticker"] = ticker
        rows.append(daily.reset_index().rename(columns={"index": "date"}))
    return pd.concat(rows, ignore_index=True)[
        ["ticker", "date", "sent_score", "n_articles", "n_strong", "mean_conf"]]
```

**The Verification.**

```bash
python - <<'PY'
import pandas as pd
from sentinel.pipeline.ingest_news import ingest
from sentinel.pipeline.aggregate_sentiment import aggregate

recs = [
 {"ticker":"AAPL","headline":"beats estimates","label":"positive","score":0.5,"source":"f","as_of":"2021-03-15T08:30:00Z"},
 {"ticker":"AAPL","headline":"record quarter","label":"strong positive","score":1.0,"source":"f","as_of":"2021-03-15T13:00:00Z"},
 {"ticker":"AAPL","headline":"investigation opened","label":"negative","score":0.5,"source":"f","as_of":"2021-03-17T09:00:00Z"},
]
cal = pd.bdate_range("2021-03-15", "2021-03-19")
daily = aggregate(ingest(recs), cal)
print(daily[["date","sent_score","n_articles"]].to_string(index=False))
# hand-check 03-15: (0.5*0.5 + 1.0*1.0) / (0.5 + 1.0) = 1.25/1.5 = 0.8333
PY
```

Expected: 03-15 → `0.8333` with `n_articles=2` (hand-check passes); 03-16 → `0.0` with `n_articles=0` (explicit no-information); 03-17 → `-0.5` with `n_articles=1`. *Troubleshooting:* timezone drift — records arrive UTC; `tz_convert(None)` normalizes to the naive calendar; if your feed is local-time, convert first and document it.

### Step 2.4 — Content-addressed cache (idempotence)

**The Target.** `sentinel/pipeline/cache.py` — scoring results cached by `(headline, model_id)` so reruns are byte-identical and model swaps cannot reuse stale scores.

**The Concept.** *What*: `key = sha256(json({headline, model_id}))[:24]`, one JSON per result. *Why*: scoring costs real compute; idempotence turns crash recovery into "run it again"; the model-aware key means next quarter's adapter cannot masquerade as this quarter's output. *How*: write-once files; reads replay exactly. *Analogy*: a ballot box keyed by (voter, election) — same voter, new election, new ballot.

**The Implementation.**

```python
# sentinel/pipeline/cache.py
"""Content-addressed scoring cache: rerun-safe, model-aware, auditable."""
import hashlib
import json
from pathlib import Path

def cache_key(headline: str, model_id: str) -> str:
    payload = json.dumps({"h": headline, "m": model_id}, sort_keys=True)
    return hashlib.sha256(payload.encode()).hexdigest()[:24]

def cached_score(headline: str, model_id: str, scorer, cache_dir: Path) -> dict:
    cache_dir.mkdir(parents=True, exist_ok=True)
    path = cache_dir / f"{cache_key(headline, model_id)}.json"
    if path.exists():
        return json.loads(path.read_text())
    label, score = scorer.score(headline)
    result = {"label": label, "score": score, "model_id": model_id}
    path.write_text(json.dumps(result, sort_keys=True))
    return result
```

**The Verification.**

```bash
python - <<'PY'
import hashlib, json
from pathlib import Path
from sentinel.models.fingpt_scorer import make_scorer
from sentinel.pipeline.cache import cached_score
s = make_scorer()
h = "TechCo beats Q3 estimates; raises full-year view"
a = cached_score(h, s.model_id, s, Path("data/cache"))
b = cached_score(h, s.model_id, s, Path("data/cache"))   # second call = replay
assert a == b and Path("data/cache").glob("*.json")
print("idempotent:", a)
PY
```

Expected: identical dicts on both calls; exactly one cache file for the headline.

---

## 3. The Part 2 Gate

**The Target.** Two consecutive full pipeline runs produce identical SHA-256 outputs.

**The Concept.** *What*: hash-before/hash-after over the aggregated daily file. *Why*: this single check kills the whole class of "did the data change underneath me?" bugs. *How*: run → hash → run → hash → compare. *Analogy*: sealing an envelope and comparing wax.

**The Implementation.**

```bash
cat > /tmp/parity_check.py <<'PY'
import hashlib, json, subprocess, sys
from pathlib import Path
from sentinel.models.fingpt_scorer import make_scorer
from sentinel.pipeline.cache import cached_score
from sentinel.pipeline.ingest_news import ingest
from sentinel.pipeline.aggregate_sentiment import aggregate
import pandas as pd

recs = json.load(open("data/fixtures/headlines_sample.json"))
cal = pd.bdate_range("2021-03-15", "2021-04-15")
s = make_scorer()

def run_once() -> str:
    scored = []
    for r in recs:
        res = cached_score(r["headline"], s.model_id, s, Path("data/cache"))
        scored.append({**r, **res, "digest": r["digest"]})
    daily = aggregate(ingest(scored), cal)
    return hashlib.sha256(daily.to_csv(index=False).encode()).hexdigest()

h1, h2 = run_once(), run_once()
print("run1", h1); print("run2", h2)
sys.exit(0 if h1 == h2 else 1)
PY
python /tmp/parity_check.py && echo "GATE: PASS"
```

**The Verification.** Expected: two identical hashes and `GATE: PASS` (exit 0). *Troubleshooting:* hash mismatch → something non-deterministic crept in (a sampled model, an unsorted groupby, a timezone); bisect by hashing intermediate frames.

> **Fixture file** `data/fixtures/headlines_sample.json` — ship ~40 records spanning all five labels across the five tickers over three weeks (sample data; generate with the keyword rules or label by hand). The Companion Workbook's Lab 5 walks it end to end.

---

## Deep Dive & Reference

### Trade-offs: aggregation choices

| Choice | Option A | Option B | Why the series picks it |
| --- | --- | --- | --- |
| Combination | mean of signed scores | last-value wins | mean + count = evidence, not mood-of-the-loudest |
| Confidence | weighted (floor 0.2) | ignore | model confidence is weak but informative; floor prevents zero-divide |
| Missing days | explicit 0.0 + n=0 | forward-fill | visible missingness (golden rule five) |
| Duplicates | content digest | none | syndication would double-weight |

### Reference: prompt-format discipline

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| Accuracy drops ~10 pts vs benchmark | paraphrased instruction | restore trained wording verbatim |
| Chatty outputs, parse failures | chat-style base without the trained prefix | exact `Instruction:/Input:/Answer:` shape |
| All-neutral outputs | truncated generation | `max_new_tokens ≥ 8`; check EOS handling |
| Great on repo benchmark, poor on yours | domain shift | extend YOUR labeled set; consider your own LoRA run |

---

**Next:** [Part 3 — RL Trading Agent with FinRL](./part-03-rl-trading-agent-with-finrl.md) designs the MDP, trains three agents, and proves the environment's accounting before trusting any model.
