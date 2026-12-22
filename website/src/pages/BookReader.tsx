import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, BookOpen, Download, FileText } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonClasses } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { AnswerKeySection, BlockView } from "@/components/blocks";
import { asset } from "@/lib/utils";
import { books, type BookDoc, type LoadedBook } from "@/lib/content";
import { loadRead, saveRead } from "@/lib/storage";
import { cn } from "@/lib/utils";

function docLabel(doc: BookDoc, isLab: boolean): string {
  if (doc.number != null) return isLab ? `Lab ${doc.number} — ${doc.title.replace(/^Lab \d+ — /, "")}` : `Chapter ${doc.number} — ${doc.title}`;
  return doc.title;
}

function Reader({ loaded, bookId, file }: { loaded: LoadedBook; bookId: string; file: string }) {
  const isLab = bookId === "workbook";
  const docs = [loaded.front, ...loaded.chapters, loaded.back];
  const { docId } = useParams();
  const [read, setRead] = useState<Record<string, boolean>>(() => loadRead());
  const current = docs.findIndex((d) => d.id === docId);
  const idx = current === -1 ? 0 : current;
  const doc = docs[idx];

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [docId]);

  const key = `${bookId}/${doc.id}`;
  const toggleRead = () => {
    const next = { ...read, [key]: !read[key] };
    setRead(next);
    saveRead(next);
  };

  const readCount = docs.filter((d) => read[`${bookId}/${d.id}`]).length;
  const pct = Math.round((readCount / docs.length) * 100);

  return (
    <div className="container py-8">
      {/* header */}
      <div className="mb-8 rounded-xl border border-gold/50 bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm text-muted-foreground">{loaded.meta.series} · {loaded.meta.edition}</p>
            <h1 className="text-xl font-extrabold tracking-tight md:text-2xl">{loaded.meta.title}</h1>
            <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{loaded.meta.subtitle}</p>
          </div>
          <a href={asset(`content/books/${file}`)} download className={buttonClasses("gold")}>
            <Download className="h-4 w-4" /> Download PDF
          </a>
        </div>
        <div className="mt-4 flex items-center gap-3">
          <Progress value={pct} className="flex-1" />
          <span className="text-xs font-semibold text-muted-foreground">{readCount}/{docs.length} sections read</span>
        </div>
      </div>

      <div className="grid gap-8 lg:grid-cols-[260px_1fr]">
        {/* sidebar */}
        <aside className="lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto">
          <p className="mb-2 text-xs font-bold uppercase tracking-widest text-muted-foreground">Contents</p>
          <nav className="space-y-1">
            {docs.map((d, i) => (
              <Link
                key={d.id}
                to={`/books/${bookId}/${d.id}`}
                className={cn(
                  "block rounded-md px-3 py-2 text-[13px] leading-snug transition-colors",
                  i === idx ? "bg-ink text-white" : "text-muted-foreground hover:bg-secondary hover:text-foreground",
                )}
              >
                {docLabel(d, isLab)}
                {read[`${bookId}/${d.id}`] && <span className="ml-1.5 text-teal">✓</span>}
              </Link>
            ))}
          </nav>
        </aside>

        {/* content */}
        <article className="min-w-0 max-w-3xl">
          <div className="mb-8 border-b border-border pb-6">
            <Badge variant="draft" className="mb-3">{loaded.meta.edition}</Badge>
            <h2 className="text-3xl font-extrabold tracking-tight">
              {doc.number != null && (isLab ? `Lab ${doc.number}` : `Chapter ${doc.number}`)}
              {doc.number != null ? " · " : ""}
              {doc.title}
            </h2>
            {doc.objective && (
              <p className="mt-3 rounded-lg border-l-4 border-slate2 bg-slate2/10 px-4 py-3 text-sm leading-6 text-foreground/85">
                <strong>Objective.</strong> {doc.objective}
              </p>
            )}
            {doc.companionChapter && (
              <p className="mt-2 text-sm italic text-muted-foreground">Companion to the main book's {doc.companionChapter}.</p>
            )}
            <div className="mt-3 flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={toggleRead}>
                {read[key] ? "✓ Marked as read" : "Mark section as read"}
              </Button>
            </div>
          </div>

          {doc.cartoon && (
            <figure className="my-8 text-center">
              <img src={asset(`content/comics/${doc.cartoon}`)} alt={doc.cartoonCaption || ""} className="mx-auto max-w-[92%] rounded-xl border border-border shadow-md" />
              {doc.cartoonCaption && <figcaption className="mt-3 text-sm italic text-muted-foreground">{doc.cartoonCaption}</figcaption>}
            </figure>
          )}

          <div className="prose-book">
            {doc.blocks.map((b, i) => (
              <BlockView key={i} block={b} />
            ))}
          </div>

          {isLab && <AnswerKeySection blocks={doc.blocks} debugLabel="Debugging Challenge — Solution" worksheetLabel="Worksheet — Model Answer" />}

          {/* prev/next */}
          <div className="mt-12 flex items-center justify-between border-t border-border pt-6">
            {idx > 0 ? (
              <Link to={`/books/${bookId}/${docs[idx - 1].id}`} className={buttonClasses("outline", "sm")}>
                <ArrowLeft className="h-3.5 w-3.5" /> {docLabel(docs[idx - 1], isLab).slice(0, 34)}
              </Link>
            ) : <span />}
            {idx < docs.length - 1 && (
              <Link to={`/books/${bookId}/${docs[idx + 1].id}`} className={buttonClasses("gold", "sm")}>
                {docLabel(docs[idx + 1], isLab).slice(0, 34)} <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
        </article>
      </div>
    </div>
  );
}

export function BooksPage() {
  return (
    <div className="container py-12">
      <h1 className="text-3xl font-extrabold tracking-tight">The Books</h1>
      <p className="mt-2 max-w-2xl text-muted-foreground">
        Both books are complete in this Draft Edition — read every chapter online with interactive checklists,
        or download the typeset PDFs. {books.length} titles, {books.reduce((n, b) => n + b.loaded.chapters.length, 0)} sections.
      </p>
      <div className="mt-8 grid gap-6 md:grid-cols-2">
        {books.map((b) => (
          <div key={b.id} className="rounded-2xl border border-border bg-card p-6 shadow-sm transition-shadow hover:shadow-lg">
            <Badge variant="draft" className="mb-3">{b.loaded.meta.edition}</Badge>
            <h2 className="text-xl font-extrabold">{b.loaded.meta.title}</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">{b.loaded.meta.subtitle}</p>
            <p className="mt-3 text-sm text-muted-foreground">
              {b.loaded.chapters.length} {b.id === "main" ? "chapters" : "labs"} · by {b.loaded.meta.author}
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Link to={`/books/${b.id}/${b.loaded.chapters[0].id}`} className={buttonClasses("gold", "sm")}>
                <BookOpen className="h-3.5 w-3.5" /> Start reading
              </Link>
              <a href={asset(`content/books/${b.file}`)} download className={buttonClasses("outline", "sm")}>
                <Download className="h-3.5 w-3.5" /> PDF
              </a>
              <Link to={`/books/${b.id}/${b.loaded.front.id}`} className={buttonClasses("ghost", "sm")}>
                <FileText className="h-3.5 w-3.5" /> Front matter
              </Link>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function BookReaderPage() {
  const { bookId } = useParams();
  const entry = books.find((b) => b.id === bookId);
  if (!entry) return <div className="container py-16 text-center text-muted-foreground">Unknown book.</div>;
  return <Reader loaded={entry.loaded} bookId={entry.id} file={entry.file} />;
}
