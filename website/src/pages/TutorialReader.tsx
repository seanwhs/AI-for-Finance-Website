import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import remarkGfm from "remark-gfm";
import { ArrowLeft, ArrowRight, Clock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { tutorialParts } from "@/lib/content";
import { asset } from "@/lib/utils";

const STATUS = {
  "part-00-introduction": "🚧 Active: Part 0 · ⏭️ Next: Part 1",
  "part-01-environment-and-data-pipeline": "✅ Completed: Part 1 · 🚧 Active: Part 1 · ⏭️ Next: Part 2",
  "part-02-sentiment-engine-with-fingpt": "✅ Completed: Parts 0–2 · 🚧 Active: Part 2 · ⏭️ Next: Part 3",
  "part-03-rl-trading-agent-with-finrl": "✅ Completed: Parts 0–3 · 🚧 Active: Part 3 · ⏭️ Next: Part 4",
  "part-04-backtesting-and-metrics": "✅ Completed: Parts 0–4 · 🚧 Active: Part 4 · ⏭️ Next: Part 5",
  "part-05-production-deployment-and-capstone": "✅ Completed: Parts 0–5 · 🚧 Active: Part 5 · ⏭️ Next: —",
} as const;

export function TutorialsPage() {
  return (
    <div className="container py-12">
      <h1 className="text-3xl font-extrabold tracking-tight">Engineering Tutorial Series</h1>
      <p className="mt-2 max-w-3xl text-muted-foreground">
        Build <strong>Sentinel</strong> — a sentiment-augmented trading research pipeline — end to end in six parts.
        Every implementation step follows the same 4-section format: <em>The Target · The Concept · The Implementation ·
        The Verification</em>, with deep-dive trade-off sections and milestone gates. Python 3.12 · FinGPT · FinRL ·
        Stable-Baselines3 · FastAPI · Docker.
      </p>
      <div className="mt-8 grid gap-4 md:grid-cols-2">
        {tutorialParts.map((p, i) => (
          <Link
            key={p.file}
            to={`/tutorials/${p.file.replace(".md", "")}`}
            className="group rounded-xl border border-border bg-card p-5 transition-all hover:-translate-y-0.5 hover:shadow-lg"
          >
            <div className="flex items-center justify-between">
              <Badge variant={i === tutorialParts.length - 1 ? "gold" : "outline"}>Part {i}</Badge>
              <span className="text-xs text-muted-foreground"><Clock className="mr-1 inline h-3 w-3" />{i === 0 ? "1.5 h" : "2–4 h"}</span>
            </div>
            <h2 className="mt-3 font-bold group-hover:text-[#6b5a22]">{p.title}</h2>
            <p className="mt-1.5 text-sm leading-6 text-muted-foreground">{p.blurb}</p>
            <p className="mt-3 text-xs font-medium text-[#2E6157]">{STATUS[p.file.replace(".md", "") as keyof typeof STATUS]}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}

export function TutorialReaderPage() {
  const { part } = useParams();
  const idx = tutorialParts.findIndex((p) => p.file.replace(".md", "") === part);
  const entry = tutorialParts[idx];
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!entry) return;
    setText(null);
    setError(false);
    fetch(asset(`content/tutorials/${entry.file}`))
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))))
      .then(setText)
      .catch(() => setError(true));
    window.scrollTo(0, 0);
  }, [entry]);

  if (!entry) return <div className="container py-16 text-center text-muted-foreground">Unknown tutorial part.</div>;

  return (
    <div className="container py-10">
      <div className="mx-auto max-w-3xl">
        <p className="text-sm text-muted-foreground"><Link to="/tutorials" className="hover:underline">Engineering Tutorial Series</Link> · Sentinel build</p>
        <h1 className="mt-1 text-3xl font-extrabold tracking-tight">{entry.title}</h1>
        <p className="mt-2 rounded-lg border border-gold/50 bg-gold/10 px-3 py-2 text-xs font-medium text-[#6b5a22]">
          {STATUS[part!.replace("-", "-") as keyof typeof STATUS] ?? "Status: see series roadmap"}
        </p>
        {error && (
          <p className="mt-6 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
            Tutorial content failed to load. If you are serving the site from a subpath, ensure
            <code className="mx-1 rounded bg-secondary px-1">website/public/content/tutorials/</code>
            is deployed alongside the app.
          </p>
        )}
        {text !== null && (
          <article className="md-body mt-8">
            <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]}>
              {text}
            </ReactMarkdown>
          </article>
        )}
        <div className="mt-12 flex items-center justify-between border-t border-border pt-6">
          {idx > 0 ? (
            <Link to={`/tutorials/${tutorialParts[idx - 1].file.replace(".md", "")}`} className={buttonClasses("outline", "sm")}>
              <ArrowLeft className="h-3.5 w-3.5" /> {tutorialParts[idx - 1].title}
            </Link>
          ) : <span />}
          {idx < tutorialParts.length - 1 && (
            <Link to={`/tutorials/${tutorialParts[idx + 1].file.replace(".md", "")}`} className={buttonClasses("gold", "sm")}>
              {tutorialParts[idx + 1].title} <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
