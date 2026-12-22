import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { BookOpen, FileText, Library, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { mainBook, workbook, tutorialParts } from "@/lib/content";

interface Hit {
  kind: "book" | "workbook" | "tutorial";
  title: string;
  snippet: string;
  to: string;
}

function searchText(hay: string, q: string, radius = 90): string | null {
  const i = hay.toLowerCase().indexOf(q.toLowerCase());
  if (i === -1) return null;
  const start = Math.max(0, i - radius / 3);
  return (start > 0 ? "…" : "") + hay.slice(start, i + q.length + radius).replace(/\s+/g, " ") + "…";
}

export function SearchDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [tutorialTexts, setTutorialTexts] = useState<Record<string, string>>({});
  const navigate = useNavigate();

  useEffect(() => {
    if (!open || Object.keys(tutorialTexts).length) return;
    Promise.all(
      tutorialParts.map((p) =>
        fetch(`${import.meta.env.BASE_URL}content/tutorials/${p.file}`)
          .then((r) => r.text())
          .then((t) => [p.file, t] as const),
      ),
    ).then((pairs) => setTutorialTexts(Object.fromEntries(pairs)));
  }, [open, tutorialTexts]);

  const hits = useMemo<Hit[]>(() => {
    if (q.trim().length < 2) return [];
    const out: Hit[] = [];
    const push = (kind: Hit["kind"], title: string, body: string, to: string) => {
      const sn = searchText(body, q);
      if (sn) out.push({ kind, title, snippet: sn, to });
    };

    for (const book of [mainBook, workbook]) {
      const kind = book.meta.id === "main" ? "book" : "workbook";
      const base = book.meta.id === "main" ? "/books/main" : "/books/workbook";
      for (const doc of [book.front, ...book.chapters, book.back]) {
        const chapterLabel = doc.number ? `Chapter ${doc.number} — ${doc.title}` : doc.title;
        if (chapterLabel.toLowerCase().includes(q.toLowerCase())) {
          out.push({ kind, title: chapterLabel, snippet: `Section in “${book.meta.title}”`, to: base });
        }
        for (const b of doc.blocks) {
          if (b.text) push(kind, chapterLabel, b.text, base);
          if (b.items) push(kind, chapterLabel, b.items.join(" "), base);
          const pts = Array.isArray(b.points) ? b.points : [];
          if (pts.length) push(kind, chapterLabel, pts.map((p) => `${p.term} ${p.meaning}`).join(" "), base);
        }
      }
    }
    for (const p of tutorialParts) {
      const text = tutorialTexts[p.file] || "";
      push("tutorial", p.title, text || p.blurb, `/tutorials/${p.file.replace(".md", "")}`);
      if (p.title.toLowerCase().includes(q.toLowerCase()) && text) {
        out.push({ kind: "tutorial", title: p.title, snippet: p.blurb, to: `/tutorials/${p.file.replace(".md", "")}` });
      }
    }
    return out.slice(0, 14);
  }, [q, tutorialTexts]);

  if (!open) return null;

  const icon = { book: BookOpen, workbook: BookOpen, tutorial: FileText, story: Library } as const;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-ink/60 p-4 pt-[10vh] backdrop-blur-sm" onClick={onClose}>
      <div
        className="w-full max-w-xl overflow-hidden rounded-xl border border-border bg-card shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-border px-4">
          <Search className="h-4 w-4 text-muted-foreground" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search books, workbook, tutorials…"
            className="h-12 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
          <kbd className="rounded bg-secondary px-1.5 font-mono text-[10px] text-muted-foreground">esc</kbd>
        </div>
        <div className="max-h-[50vh] overflow-y-auto">
          {q.trim().length >= 2 && hits.length === 0 && (
            <p className="px-4 py-8 text-center text-sm text-muted-foreground">No matches for “{q}”.</p>
          )}
          {q.trim().length < 2 && (
            <p className="px-4 py-6 text-center text-xs text-muted-foreground">
              Type at least two characters. Full-text search across both books and all tutorial parts.
            </p>
          )}
          {hits.map((h, i) => {
            const Icon = icon[h.kind];
            return (
              <button
                key={i}
                onClick={() => {
                  navigate(h.to);
                  onClose();
                }}
                className={cn("flex w-full items-start gap-3 border-b border-border/60 px-4 py-3 text-left hover:bg-secondary", i === 0 && "bg-secondary/40")}
              >
                <Icon className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">{h.title}</span>
                  <span className="block truncate text-xs text-muted-foreground">{h.snippet}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
