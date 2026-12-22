import { useCallback, useEffect, useRef, useState, type ComponentType } from "react";
import {
  Download, FileImage, FileText, Film, Import, Trash2, UploadCloud, BookOpen, PenLine,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { asset, cn } from "@/lib/utils";
import { idbAll, idbClear, idbDelete, idbPut, id, type LibraryItem } from "@/lib/storage";

const SEEDED: LibraryItem[] = [
  { id: "seed-main-book", name: "Main Book (PDF)", category: "book", mime: "application/pdf", size: 0, addedAt: 1, seeded: true, url: "content/books/main-book.pdf", description: "AI for Finance: From Language Models to Trading Agents — Draft Edition." },
  { id: "seed-workbook", name: "Companion Workbook (PDF)", category: "book", mime: "application/pdf", size: 0, addedAt: 2, seeded: true, url: "content/books/companion-workbook.pdf", description: "Labs, checklists, debugging challenges, rubrics, and complete answer keys." },
  { id: "seed-tutorials", name: "Engineering Tutorial Series", category: "doc", mime: "text/markdown", size: 0, addedAt: 3, seeded: true, url: "content/tutorials/part-00-introduction.md", description: "Six-part Sentinel build (starts at Part 0; all parts under content/tutorials/)." },
  { id: "seed-story-1", name: "The Trader Who Trusted the Model", category: "story", mime: "text/markdown", size: 0, addedAt: 4, seeded: true, url: "content/stories/story-backtest-mirage.md", description: "A short parable about a beautiful backtest (Ch. 10's mirage, in narrative form)." },
  { id: "seed-story-2", name: "Ledger Learns to Say No", category: "story", mime: "text/markdown", size: 0, addedAt: 5, seeded: true, url: "content/stories/story-ledger-guardrails.md", description: "How a small robot discovered guardrails the hard way (Ch. 11)." },
  { id: "seed-comic-1", name: "Professor Hoot & Ledger", category: "comic", mime: "image/png", size: 0, addedAt: 6, seeded: true, url: "content/comics/cartoon-hoot-ledger.png", description: "The recurring cast introduces the golden rule." },
  { id: "seed-comic-2", name: "Garbage In, Garbage Out", category: "comic", mime: "image/png", size: 0, addedAt: 7, seeded: true, url: "content/comics/cartoon-garbage-in.png", description: "The wheelbarrow lesson: no model survives dirty data (Ch. 3)." },
  { id: "seed-comic-3", name: "The Hallucination Review", category: "comic", mime: "image/png", size: 0, addedAt: 8, seeded: true, url: "content/comics/cartoon-hallucination.png", description: "Confident output meets the magnifying glass (Ch. 4)." },
  { id: "seed-comic-4", name: "Explore vs Exploit", category: "comic", mime: "image/png", size: 0, addedAt: 9, seeded: true, url: "content/comics/cartoon-explore-exploit.png", description: "Ledger at the fork in the road (Ch. 7)." },
  { id: "seed-comic-5", name: "Sentiment Weather Vane", category: "comic", mime: "image/png", size: 0, addedAt: 10, seeded: true, url: "content/comics/cartoon-sentiment-drift.png", description: "Market mood is weather, not prophecy (Ch. 6)." },
  { id: "seed-comic-6", name: "The Backtest Mirage", category: "comic", mime: "image/png", size: 0, addedAt: 11, seeded: true, url: "content/comics/cartoon-backtest-mirage.png", description: "Shimmering curves appear where you are thirstiest (Ch. 10)." },
  { id: "seed-comic-7", name: "Deployment Tightrope", category: "comic", mime: "image/png", size: 0, addedAt: 12, seeded: true, url: "content/comics/cartoon-deploy-guardrails.png", description: "Guardrails and nets are the job (Ch. 11)." },
  { id: "seed-comic-8", name: "Capstone Launch Day", category: "comic", mime: "image/png", size: 0, addedAt: 13, seeded: true, url: "content/comics/cartoon-capstone-team.png", description: "Report first, celebration after (Ch. 12)." },
];

const CATEGORY_META: Record<LibraryItem["category"], { label: string; icon: typeof BookOpen }> = {
  book: { label: "Books", icon: BookOpen },
  doc: { label: "Docs", icon: FileText },
  comic: { label: "Comics", icon: FileImage },
  video: { label: "Videos", icon: Film },
  story: { label: "Stories", icon: PenLine },
};

const ACCEPT = ".docx,.pdf,.md,.txt,.png,.jpg,.jpeg,.webp,.gif,.mp4,.webm,.mov,.json";

function href(item: LibraryItem): string {
  return item.seeded ? asset(item.url!) : URL.createObjectURL(item.blob!);
}

export default function Library() {
  const [items, setItems] = useState<LibraryItem[]>(SEEDED);
  const [filter, setFilter] = useState<"all" | LibraryItem["category"]>("all");
  const [query, setQuery] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ item: LibraryItem; url: string } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const refresh = useCallback(async () => {
    const uploaded = await idbAll();
    setItems([...uploaded, ...SEEDED]);
  }, []);

  useEffect(() => {
    refresh();
    return () => {
      if (preview && !preview.item.seeded) URL.revokeObjectURL(preview.url);
    };
  }, [refresh, preview]);

  const addFiles = async (files: FileList, category: LibraryItem["category"]) => {
    for (const f of Array.from(files)) {
      await idbPut({
        id: id(),
        name: f.name,
        category,
        mime: f.type || guessMime(f.name),
        size: f.size,
        addedAt: Date.now(),
        blob: f,
      });
    }
    await refresh();
    setNotice(`${files.length} item(s) saved to your browser library (IndexedDB).`);
  };

  const guessMime = (name: string): string => {
    const ext = name.split(".").pop()?.toLowerCase() || "";
    return { pdf: "application/pdf", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", md: "text/markdown", txt: "text/plain", png: "image/png", jpg: "image/jpeg", mp4: "video/mp4", json: "application/json" }[ext] || "application/octet-stream";
  };

  const remove = async (item: LibraryItem) => {
    await idbDelete(item.id);
    await refresh();
  };

  const clearUploads = async () => {
    await idbClear();
    await refresh();
    setNotice("Uploaded items cleared (seeded curriculum remains).");
  };

  const exportManifest = () => {
    const manifest = {
      exportedAt: new Date().toISOString(),
      items: items.map((i) => ({
        id: i.id, name: i.name, category: i.category, mime: i.mime,
        size: i.size, seeded: i.seeded || false, url: i.seeded ? i.url : undefined,
        description: i.description,
      })),
    };
    const blob = new Blob([JSON.stringify(manifest, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "library-manifest.json";
    a.click();
    URL.revokeObjectURL(a.href);
    setNotice("Manifest exported — commit it under website/public/content/ to share your collection.");
  };

  const importManifest = async (file: File) => {
    try {
      const data = JSON.parse(await file.text());
      const entries: LibraryItem[] = (data.items || [])
        .filter((i: { category: string }) => CATEGORY_META[i.category as LibraryItem["category"]])
        .map((i: { id?: string; name: string; category: LibraryItem["category"]; mime?: string; size?: number; url?: string; description?: string }) => ({
          id: id(), name: i.name, category: i.category, mime: i.mime || "text/plain",
          size: i.size || 0, addedAt: Date.now(), blob: undefined, url: i.url,
          seeded: Boolean(i.url), description: i.description,
        }));
      for (const e of entries) await idbPut(e);
      await refresh();
      setNotice(`Imported ${entries.length} manifest entries. Seeded URLs resolve against the deployed site.`);
    } catch {
      setNotice("Manifest import failed — invalid JSON.");
    }
  };

  const visible = items.filter(
    (i) =>
      (filter === "all" || i.category === filter) &&
      (!query || i.name.toLowerCase().includes(query.toLowerCase()) || (i.description || "").toLowerCase().includes(query.toLowerCase())),
  );

  const openPreview = (item: LibraryItem) => {
    const url = href(item);
    setPreview({ item, url });
  };

  return (
    <div className="container py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">Content Library</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
            The seeded curriculum ships with the site. Upload your own materials — books (.docx/.pdf), docs
            (.md/.txt), comics (images), videos (.mp4), stories — persisted in your browser via{" "}
            <strong>IndexedDB</strong>, with JSON manifest export/import for committing back to the repo.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={exportManifest}><Download className="h-3.5 w-3.5" /> Export manifest</Button>
          <label className={cn("inline-flex h-8 cursor-pointer items-center gap-2 rounded-md border border-input bg-card px-3 text-xs font-medium hover:bg-secondary")}>
            <Import className="h-3.5 w-3.5" /> Import manifest
            <input type="file" accept=".json" className="hidden" onChange={(e) => e.target.files?.[0] && importManifest(e.target.files[0])} />
          </label>
        </div>
      </div>

      {notice && (
        <p className="mt-4 rounded-lg border border-teal/50 bg-teal/10 px-4 py-2.5 text-sm text-[#2E6157]">{notice}</p>
      )}

      {/* uploader */}
      <div
        className={cn(
          "mt-6 rounded-2xl border-2 border-dashed p-8 text-center transition-colors",
          dragOver ? "border-gold bg-gold/10" : "border-border bg-card",
        )}
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files, guessCategory(e.dataTransfer.files));
        }}
      >
        <UploadCloud className="mx-auto h-9 w-9 text-gold" />
        <p className="mt-3 text-sm font-semibold">Drag & drop files here</p>
        <p className="mt-1 text-xs text-muted-foreground">or pick a category and browse — files never leave your browser</p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          {(Object.keys(CATEGORY_META) as LibraryItem["category"][]).map((c) => (
            <label key={c} className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-input bg-background px-3 py-1.5 text-xs font-medium hover:bg-secondary">
              <UploadCloud className="h-3.5 w-3.5 text-gold" /> upload {c}
              <input type="file" multiple accept={ACCEPT} className="hidden"
                onChange={(e) => e.target.files?.length && addFiles(e.target.files, c)} />
            </label>
          ))}
        </div>
        <input ref={fileInput} type="file" multiple accept={ACCEPT} className="hidden" />
      </div>

      {/* filters */}
      <div className="mt-8 flex flex-wrap items-center gap-2">
        <Button variant={filter === "all" ? "gold" : "outline"} size="sm" onClick={() => setFilter("all")}>
          All ({items.length})
        </Button>
        {(Object.keys(CATEGORY_META) as LibraryItem["category"][]).map((c) => {
          const n = items.filter((i) => i.category === c).length;
          return (
            <Button key={c} variant={filter === c ? "gold" : "outline"} size="sm" onClick={() => setFilter(c)}>
              {CATEGORY_META[c].label} ({n})
            </Button>
          );
        })}
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter by name…"
          className="ml-auto h-8 w-48 rounded-md border border-input bg-card px-3 text-xs outline-none focus:ring-2 focus:ring-ring"
        />
        <Button variant="ghost" size="sm" onClick={clearUploads}><Trash2 className="h-3.5 w-3.5" /> Clear uploads</Button>
      </div>

      {/* grid */}
      <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {visible.map((item) => {
          const Icon = CATEGORY_META[item.category].icon;
          return (
            <Card key={item.id} className="flex flex-col">
              <CardContent className="flex flex-1 flex-col gap-3 p-5">
                <div className="flex items-start justify-between">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-secondary">
                    <Icon className="h-4 w-4 text-gold" />
                  </span>
                  <Badge variant={item.seeded ? "outline" : "gold"}>{item.seeded ? "seeded" : CATEGORY_META[item.category].label}</Badge>
                </div>
                <div>
                  <p className="font-semibold leading-snug">{item.name}</p>
                  {item.description && <p className="mt-1 text-xs leading-5 text-muted-foreground">{item.description}</p>}
                  {item.blob && <p className="mt-1 text-[11px] text-muted-foreground">{(item.size / 1024).toFixed(0)} KB · {item.mime}</p>}
                </div>
                <div className="mt-auto flex flex-wrap gap-2">
                  {item.seeded && (item.mime === "text/markdown" || item.mime === "text/plain") && (
                    <Button variant="gold" size="sm" onClick={() => openPreview(item)}>Read</Button>
                  )}
                  {(item.mime.startsWith("image/") || item.mime.startsWith("video/")) && item.seeded && (
                    <Button variant="gold" size="sm" onClick={() => openPreview(item)}>View</Button>
                  )}
                  <a href={href(item)} download={item.name} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-input bg-card px-3 text-xs font-medium hover:bg-secondary">
                    <Download className="h-3.5 w-3.5" /> {item.seeded ? "Download" : "Save"}
                  </a>
                  {!item.seeded && (
                    <Button variant="destructive" size="sm" onClick={() => remove(item)}><Trash2 className="h-3.5 w-3.5" /></Button>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
      {visible.length === 0 && (
        <p className="mt-10 text-center text-sm text-muted-foreground">Nothing here yet — upload something or clear the filter.</p>
      )}

      {/* preview modal */}
      {preview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/70 p-4 backdrop-blur-sm" onClick={() => setPreview(null)}>
          <div className="max-h-[85vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-border bg-card p-5" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <p className="font-bold">{preview.item.name}</p>
              <Button variant="outline" size="sm" onClick={() => setPreview(null)}>Close</Button>
            </div>
            {preview.item.mime.startsWith("image/") && <img src={preview.url} alt={preview.item.name} className="mx-auto max-w-full rounded-lg" />}
            {preview.item.mime.startsWith("video/") && <video src={preview.url} controls className="w-full rounded-lg" />}
            {(preview.item.mime === "text/markdown" || preview.item.mime === "text/plain") && <MarkdownPreview url={preview.url} />}
          </div>
        </div>
      )}
    </div>
  );
}

function guessCategory(files: FileList): LibraryItem["category"] {
  const f = files[0];
  const ext = f.name.split(".").pop()?.toLowerCase();
  if (["mp4", "webm", "mov"].includes(ext || "")) return "video";
  if (["png", "jpg", "jpeg", "webp", "gif"].includes(ext || "")) return "comic";
  if (f.name.toLowerCase().includes("book") || ext === "pdf" || ext === "docx") return "book";
  return "doc";
}

function MarkdownPreview({ url }: { url: string }) {
  const [text, setText] = useState("Loading…");
  useEffect(() => {
    fetch(url).then((r) => r.text()).then(setText);
  }, [url]);
  return (
    <div className="md-body">
      <ReactMarkdownLazy text={text} />
    </div>
  );
}

function ReactMarkdownLazy({ text }: { text: string }) {
  const [Markdown, setMarkdown] = useState<null | ComponentType<{ children: string }>>(null);
  useEffect(() => {
    import("react-markdown").then((m) => setMarkdown(m.default as unknown as ComponentType<{ children: string }>));
  }, []);
  if (!Markdown) return <p className="text-sm text-muted-foreground">Loading…</p>;
  return <Markdown>{text}</Markdown>;
}
