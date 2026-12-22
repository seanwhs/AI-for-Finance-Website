import { useEffect, useMemo, useState } from "react";
import { CheckSquare, Lightbulb, Quote, Square, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import { asset } from "@/lib/utils";
import { inlineMarkup } from "@/lib/markup";
import { loadChecks, saveChecks, type CheckState } from "@/lib/storage";
import type { Block } from "@/lib/content";

const CALLOUT = {
  golden: { bar: "border-l-gold", bg: "bg-gold/15", title: "text-[#6b5a22]" },
  tip: { bar: "border-l-teal", bg: "bg-teal/10", title: "text-[#2E6157]" },
  warn: { bar: "border-l-[#B85450]", bg: "bg-[#B85450]/10", title: "text-[#8A3A36]" },
  note: { bar: "border-l-slate2", bg: "bg-slate2/10", title: "text-slate2" },
} as const;

function CodeBlock({ block }: { block: Block }) {
  return (
    <figure className="my-6">
      <div className="code-shaded">
        <div className="code-label">
          {(block.lang || "text").toUpperCase()} · {block.label}
        </div>
        <pre className="code-body">
          <code>{block.code}</code>
        </pre>
      </div>
    </figure>
  );
}

function Figure({ src, caption, wide }: { src: string; caption?: string; wide?: boolean }) {
  return (
    <figure className={cn("my-8 text-center", wide && "clear-both")}>
      <img
        src={asset(`content/comics/${src}`)}
        alt={caption || src}
        loading="lazy"
        className={cn(
          "mx-auto rounded-xl border border-border bg-white shadow-md",
          wide ? "max-w-full" : "max-w-[85%]",
        )}
      />
      {caption && <figcaption className="mt-3 text-sm italic text-muted-foreground">{caption}</figcaption>}
    </figure>
  );
}

function DataTable({ block }: { block: Block }) {
  return (
    <div className="my-6">
      {block.caption && <p className="mb-2 text-sm font-semibold text-muted-foreground">{block.caption}</p>}
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr>
              {block.headers!.map((h, i) => (
                <th key={i} className="border-b border-gold bg-gold px-3 py-2 text-left font-semibold text-ink">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {block.rows!.map((row, ri) => (
              <tr key={ri} className={ri % 2 === 1 ? "bg-secondary/60" : ""}>
                {row.map((cell, ci) => (
                  <td key={ci} className="border-b border-border px-3 py-2 align-top text-foreground/85">
                    {inlineMarkup(cell)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Checklist({ block }: { block: Block }) {
  const [state, setState] = useState<CheckState>(() => loadChecks());
  const items = block.items || [];
  const done = state[block.id!] || [];
  const count = items.filter((_, i) => done[i]).length;
  const pct = items.length ? Math.round((count / items.length) * 100) : 0;

  const toggle = (i: number) => {
    const next = { ...state, [block.id!]: items.map((_, k) => (k === i ? !done[i] : !!done[k])) };
    setState(next);
    saveChecks(next);
  };
  const reset = () => {
    const next = { ...state, [block.id!]: items.map(() => false) };
    setState(next);
    saveChecks(next);
  };

  return (
    <div className="my-6 rounded-xl border border-gold/50 bg-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gold/40 bg-gold/15 px-4 py-2.5">
        <p className="text-sm font-bold text-ink">Checklist — {block.title}</p>
        <div className="flex items-center gap-3">
          <span className="text-xs font-semibold text-[#6b5a22]">{count}/{items.length} · {pct}%</span>
          <button onClick={reset} className="text-xs text-muted-foreground hover:underline" type="button">
            reset
          </button>
        </div>
      </div>
      <div className="h-1.5 w-full bg-secondary">
        <div className="h-full bg-gold transition-all" style={{ width: `${pct}%` }} />
      </div>
      <ul className="divide-y divide-border/70">
        {items.map((item, i) => (
          <li key={i}>
            <button
              type="button"
              onClick={() => toggle(i)}
              className="flex w-full items-start gap-3 px-4 py-2.5 text-left hover:bg-secondary/50"
            >
              {done[i] ? (
                <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-teal" />
              ) : (
                <Square className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
              )}
              <span className={cn("text-[14.5px] leading-6", done[i] ? "text-muted-foreground line-through" : "text-foreground/90")}>
                {inlineMarkup(item)}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function AnswerPanel({ title, paragraphs }: { title: string; paragraphs: string[] | string }) {
  const [open, setOpen] = useState(false);
  const items = Array.isArray(paragraphs) ? paragraphs : [paragraphs];
  return (
    <div className="my-4 rounded-lg border border-gold/50 bg-gold/10">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex w-full items-center justify-between px-4 py-2.5 text-left"
      >
        <span className="text-sm font-bold text-[#6b5a22]">{title}</span>
        <span className="text-xs text-muted-foreground">{open ? "hide" : "show answer"}</span>
      </button>
      {open && (
        <div className="space-y-3 border-t border-gold/30 px-4 pb-4 pt-3">
          {items.map((p, i) => (
            <p key={i} className="text-[14.5px] leading-7 text-foreground/90">{inlineMarkup(p)}</p>
          ))}
        </div>
      )}
    </div>
  );
}

export function BlockView({ block }: { block: Block }) {
  switch (block.t) {
    case "p":
      return <p>{inlineMarkup(block.text!)}</p>;
    case "h2":
      return <h2 id={block.text!.toLowerCase().replace(/[^a-z0-9]+/g, "-")} className="mb-3 mt-10 border-b border-border pb-2 text-2xl font-bold">{inlineMarkup(block.text!)}</h2>;
    case "h3":
      return <h3 className="mb-2 mt-8 text-xl font-bold">{inlineMarkup(block.text!)}</h3>;
    case "h4":
      return <h4 className="mt-6 text-base font-bold text-[#6b5a22]">{inlineMarkup(block.text!)}</h4>;
    case "quote":
      return (
        <blockquote className="my-6 rounded-r-lg border-l-4 border-gold bg-secondary px-5 py-4">
          <div className="flex gap-3">
            <Quote className="h-5 w-5 shrink-0 text-gold" />
            <div>
              <p className="italic leading-7 text-foreground/85">{inlineMarkup(block.text!)}</p>
              {block.attrib && <p className="mt-2 text-right text-sm text-muted-foreground">— {block.attrib}</p>}
            </div>
          </div>
        </blockquote>
      );
    case "callout": {
      const c = CALLOUT[block.variant || "note"];
      const Icon = block.variant === "warn" ? TriangleAlert : block.variant === "tip" ? Lightbulb : Quote;
      return (
        <div className={cn("my-6 rounded-r-xl border-l-4 px-5 py-4", c.bar, c.bg)}>
          <p className={cn("flex items-center gap-2 text-sm font-bold", c.title)}>
            <Icon className="h-4 w-4" /> {block.title}
          </p>
          <p className="mt-1.5 text-[14.5px] leading-7 text-foreground/90">{inlineMarkup(block.text!)}</p>
        </div>
      );
    }
    case "code":
      return <CodeBlock block={block} />;
    case "table":
      return <DataTable block={block} />;
    case "image":
      return <Figure src={block.src!} caption={block.caption} wide />;
    case "cartoon":
      return (
        <>
          <Figure src={block.src!} caption={block.caption} />
          {block.note && <p className="mb-6 text-[14.5px] leading-7 text-foreground/80">{inlineMarkup(block.note)}</p>}
        </>
      );
    case "list":
      return block.ordered ? (
        <ol className="my-4 list-decimal space-y-2 pl-6">
          {block.items!.map((it, i) => (
            <li key={i} className="leading-7 text-[15px] text-foreground/90">{inlineMarkup(it)}</li>
          ))}
        </ol>
      ) : (
        <ul className="my-4 list-disc space-y-2 pl-6">
          {block.items!.map((it, i) => (
            <li key={i} className="leading-7 text-[15px] text-foreground/90">{inlineMarkup(it)}</li>
          ))}
        </ul>
      );
    case "keyconcepts": {
      const pts = Array.isArray(block.points) ? block.points : [];
      return (
        <div className="my-8 overflow-hidden rounded-xl border-2 border-gold">
          <div className="bg-gold px-4 py-2.5 text-sm font-bold text-ink">Key Concepts</div>
          <div className="divide-y divide-border bg-card">
            {pts.map((p, i) => (
              <div key={i} className={cn("grid gap-2 px-4 py-3 sm:grid-cols-[minmax(140px,26%)_1fr]", i % 2 === 1 && "bg-secondary/50")}>
                <p className="text-sm font-bold text-foreground">{p.term}</p>
                <p className="text-sm leading-6 text-foreground/85">{inlineMarkup(p.meaning)}</p>
              </div>
            ))}
          </div>
        </div>
      );
    }
    case "checklist":
      return <Checklist block={block} />;
    case "exercise": {
      const pts = typeof block.points === "number" ? block.points : undefined;
      const label = block.id!.replace(/^ex/, "").replace("-", ".");
      return (
        <p className="my-4">
          <span className="font-semibold">Exercise {label}{pts != null ? ` (${pts} points)` : ""}. </span>
          {inlineMarkup(block.prompt!)}
        </p>
      );
    }
    case "debug":
      return (
        <div className="my-6 rounded-xl border border-[#B85450]/40 bg-[#B85450]/5 p-5">
          <p className="font-semibold text-[#8A3A36]">Debugging Challenge</p>
          <p className="mt-2 text-[14.5px] leading-7 text-foreground/90">{inlineMarkup(block.scenario!)}</p>
          {block.code && <CodeBlock block={{ t: "code", lang: "python", label: "the code under investigation", code: block.code }} />}
          <p className="mt-3 font-semibold">Questions:</p>
          <ol className="mt-1 list-decimal space-y-1 pl-6">
            {block.questions!.map((q, i) => (
              <li key={i} className="text-[14.5px] leading-7 text-foreground/85">{inlineMarkup(q)}</li>
            ))}
          </ol>
        </div>
      );
    case "worksheet":
      return (
        <div className="my-6 rounded-xl border border-teal/50 p-5">
          <p className="font-bold text-[#2E6157]">Architecture Worksheet — {block.title}</p>
          <ol className="mt-3 space-y-3">
            {block.fields!.map((f, i) => (
              <li key={i}>
                <p className="font-semibold">{i + 1}. {f.label}</p>
                <p className="ml-4 text-sm italic text-muted-foreground">{f.prompt}</p>
                <div className="ml-4 mt-1 h-6 border-b border-dotted border-border" />
                <div className="ml-4 mt-2 h-6 border-b border-dotted border-border" />
              </li>
            ))}
          </ol>
        </div>
      );
    case "rubric":
      return (
        <div className="my-6 overflow-x-auto rounded-lg border border-border">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr>
                {["Dimension", "1 — Followed", "2 — Understood", "3 — Transferred"].map((h) => (
                  <th key={h} className="bg-gold px-3 py-2 text-left font-semibold text-ink">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows!.map((r, i) => (
                <tr key={i} className={i % 2 === 1 ? "bg-secondary/60" : ""}>
                  {r.map((c, ci) => (
                    <td key={ci} className={cn("border-b border-border px-3 py-2 align-top text-foreground/85", ci === 0 && "font-semibold")}>
                      {c}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    default:
      return null;
  }
}

/** Renders lab answer keys: debug/worksheet answers as collapsible panels. */
export function AnswerKeySection({ blocks, debugLabel, worksheetLabel }: { blocks: Block[]; debugLabel: string; worksheetLabel: string }) {
  const panels = useMemo(() => {
    const out: { title: string; answer: string[] | string }[] = [];
    for (const b of blocks) {
      if (b.t === "debug" && b.answer) out.push({ title: debugLabel, answer: b.answer });
      if (b.t === "worksheet" && b.answer)
        out.push({ title: worksheetLabel, answer: Array.isArray(b.answer) ? b.answer : [b.answer] });
    }
    return out;
  }, [blocks, debugLabel, worksheetLabel]);
  if (!panels.length) return null;
  return (
    <>
      <h3 className="mb-2 mt-10 text-xl font-bold text-[#6b5a22]">Answer Key — Worked Solutions</h3>
      {panels.map((p, i) => (
        <AnswerPanel key={i} title={p.title} paragraphs={p.answer} />
      ))}
    </>
  );
}

/** Reveal-on-scroll subtle animation for reader blocks. */
export function Reveal({ children }: { children: React.ReactNode }) {
  const [ref, setRef] = useState<HTMLDivElement | null>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!ref) return;
    const obs = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setShown(true)),
      { rootMargin: "50px" },
    );
    obs.observe(ref);
    return () => obs.disconnect();
  }, [ref]);
  return (
    <div ref={setRef} className={cn("transition-opacity duration-500", shown ? "opacity-100" : "opacity-0")}>
      {children}
    </div>
  );
}
