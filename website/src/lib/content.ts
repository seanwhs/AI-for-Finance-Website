/** Content model shared by both books (JSON authored in website/src/content). */

export type Block = {
  t:
    | "p" | "h2" | "h3" | "h4" | "quote" | "callout" | "code" | "table"
    | "image" | "cartoon" | "list" | "keyconcepts" | "checklist"
    | "exercise" | "debug" | "worksheet" | "rubric";
  text?: string;
  title?: string;
  attrib?: string;
  variant?: "golden" | "tip" | "warn" | "note";
  lang?: string;
  label?: string;
  code?: string;
  caption?: string;
  note?: string;
  src?: string;
  headers?: string[];
  rows?: string[][];
  items?: string[];
  ordered?: boolean;
  id?: string;
  points?: { term: string; meaning: string }[] | number;
  prompt?: string;
  scenario?: string;
  questions?: string[];
  answer?: string[] | string;
  fields?: { label: string; prompt: string }[];
};

export interface BookDoc {
  id: string;
  number?: number;
  title: string;
  cartoon?: string;
  cartoonCaption?: string;
  objective?: string;
  companionChapter?: string;
  blocks: Block[];
}

export interface BookMeta {
  id: string;
  title: string;
  subtitle: string;
  series: string;
  edition: string;
  author: string;
  authorBio: string;
  repoName: string;
  companionOf?: string;
  characters?: { ledger: string; hoot: string };
  readingTime?: string;
}

export type LoadedBook = {
  meta: BookMeta;
  front: BookDoc;
  chapters: BookDoc[];
  back: BookDoc;
};

const mainMods = import.meta.glob("/src/content/books/main/*.json", {
  eager: true,
  import: "default",
}) as Record<string, BookDoc & BookMeta>;

const workbookMods = import.meta.glob("/src/content/books/workbook/*.json", {
  eager: true,
  import: "default",
}) as Record<string, BookDoc & BookMeta>;

function assemble(mods: Record<string, BookDoc & BookMeta>): LoadedBook {
  const docs = new Map<string, BookDoc>();
  let meta: BookMeta | null = null;
  for (const data of Object.values(mods)) {
    if (data && "blocks" in data) docs.set(data.id, data);
    else if (data && "subtitle" in data) meta = data;
  }
  if (!meta) throw new Error("book meta.json missing or malformed");
  const order = (d: BookDoc) => (d.id === "front" ? -2 : d.id === "back" ? 99 : (d.number ?? 50));
  const sorted = [...docs.values()].sort((a, b) => order(a) - order(b));
  const front = sorted.find((d) => d.id === "front") ?? { id: "front", title: "Front", blocks: [] };
  const back = sorted.find((d) => d.id === "back") ?? { id: "back", title: "Back", blocks: [] };
  const chapters = sorted.filter((d) => d.id !== "front" && d.id !== "back");
  return { meta, front, chapters, back };
}

export const mainBook = assemble(mainMods);
export const workbook = assemble(workbookMods);

export const books: { id: "main" | "workbook"; loaded: LoadedBook; file: string }[] = [
  { id: "main", loaded: mainBook, file: "main-book.pdf" },
  { id: "workbook", loaded: workbook, file: "companion-workbook.pdf" },
];

export const tutorialParts = [
  { file: "part-00-introduction.md", title: "Part 0 — Introduction", blurb: "Product, outcomes, architecture (Mermaid + ASCII), roadmap, workspace setup." },
  { file: "part-01-environment-and-data-pipeline.md", title: "Part 1 — Environment & Data Pipeline", blurb: "Fetch OHLCV with retries, the five-check quality gate, backward-looking features." },
  { file: "part-02-sentiment-engine-with-fingpt.md", title: "Part 2 — Sentiment Engine with FinGPT", blurb: "Adapter scoring with trained-prompt discipline, dedupe, aggregation, idempotent cache." },
  { file: "part-03-rl-trading-agent-with-finrl.md", title: "Part 3 — RL Trading Agent with FinRL", blurb: "MDP design sheet, four-call skeleton, PPO/A2C/DQN, sanity replays." },
  { file: "part-04-backtesting-and-metrics.md", title: "Part 4 — Backtesting & Metrics", blurb: "Sharpe/drawdown done right, five-seed rule, forensics on four planted biases." },
  { file: "part-05-production-deployment-and-capstone.md", title: "Part 5 — Production & Capstone", blurb: "FastAPI service, Docker, guardrails with trip-tests, drift monitor, honest A/B." },
];

export function wordCount(docs: BookDoc[]): number {
  let n = 0;
  for (const d of docs) {
    for (const b of d.blocks) {
      if (b.text) n += b.text.split(/\s+/).length;
      if (b.prompt) n += b.prompt.split(/\s+/).length;
      if (b.items) n += b.items.join(" ").split(/\s+/).length;
      if (b.rows) n += b.rows.flat().join(" ").split(/\s+/).length;
    }
  }
  return n;
}
