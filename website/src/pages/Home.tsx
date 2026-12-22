import { Link } from "react-router-dom";
import { ArrowRight, BookOpen, Download, Gamepad2, GraduationCap, Library, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonClasses } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { books, mainBook, tutorialParts, wordCount, workbook } from "@/lib/content";
import { asset } from "@/lib/utils";

const WORDS = wordCount([...mainBook.chapters, ...workbook.chapters, workbook.front]);
const GOLD = buttonClasses("gold", "sm");
const GOLDBG = buttonClasses("gold", "lg");
const OUTLINE = buttonClasses("outline", "sm");

export default function Home() {
  return (
    <div>
      {/* hero */}
      <section className="relative overflow-hidden bg-ink text-white">
        <div className="absolute inset-0 opacity-[0.14]" style={{ backgroundImage: "linear-gradient(rgba(201,168,76,.9) 1px, transparent 1px), linear-gradient(90deg, rgba(201,168,76,.9) 1px, transparent 1px)", backgroundSize: "44px 44px" }} />
        <div className="container relative py-20 md:py-28">
          <div className="max-w-3xl">
            <Badge variant="draft" className="mb-5">Draft Edition · Educational, not investment advice</Badge>
            <h1 className="text-balance text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl md:text-6xl">
              AI for Finance:{" "}
              <span className="bg-gradient-to-r from-gold via-[#e4c468] to-gold bg-clip-text text-transparent">
                From Language Models to Trading Agents
              </span>
            </h1>
            <p className="mt-5 max-w-2xl text-lg leading-8 text-white/75">
              A complete, hands-on curriculum — read both books and every tutorial online, download the polished
              PDFs, play the market simulator that makes the RL loop tangible, and grow a library of your own
              materials. Built on the open-source <strong className="text-white">FinGPT</strong> and{" "}
              <strong className="text-white">FinRL</strong> ecosystems.
            </p>
            <div id="start" className="mt-8 flex flex-wrap gap-3">
              <Link to="/books/main" className={GOLDBG}>
                Start learning <ArrowRight className="h-4 w-4" />
              </Link>
              <a href={asset("content/books/main-book.pdf")} download className={buttonClasses("outline", "lg") + " border-white/25 bg-transparent text-white hover:bg-white/10"}>
                <Download className="h-4 w-4" /> Main book PDF
              </a>
              <a href={asset("content/books/companion-workbook.pdf")} download className={buttonClasses("outline", "lg") + " border-white/25 bg-transparent text-white hover:bg-white/10"}>
                <Download className="h-4 w-4" /> Workbook PDF
              </a>
            </div>
            <div className="mt-10 grid max-w-xl grid-cols-3 gap-6 text-white/70">
              <div><p className="text-2xl font-extrabold text-gold">12</p><p className="text-xs">chapters</p></div>
              <div><p className="text-2xl font-extrabold text-gold">12</p><p className="text-xs">workbook labs</p></div>
              <div><p className="text-2xl font-extrabold text-gold">≈{Math.round(WORDS / 100) / 10}k</p><p className="text-xs">words of curriculum</p></div>
            </div>
          </div>
        </div>
      </section>

      {/* learning paths */}
      <section className="container py-16">
        <p className="mb-2 flex items-center gap-2 text-sm font-semibold uppercase tracking-widest text-gold"><Sparkles className="h-4 w-4" /> The learning hub</p>
        <h2 className="mb-8 text-3xl font-extrabold tracking-tight">Four ways in — one curriculum</h2>
        <div className="grid gap-5 md:grid-cols-2">
          <Card className="transition-shadow hover:shadow-lg">
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><BookOpen className="h-5 w-5 text-gold" /> Main Book</CardTitle>
              <CardDescription>{mainBook.meta.subtitle}</CardDescription>
            </CardHeader>
            <CardContent className="flex items-center justify-between gap-3">
              <span className="text-sm text-muted-foreground">12 chapters · diagrams · key-concept boxes</span>
              <Link to="/books/main" className={GOLD}>Read online <ArrowRight className="h-3.5 w-3.5" /></Link>
            </CardContent>
          </Card>
          <Card className="transition-shadow hover:shadow-lg">
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><BookOpen className="h-5 w-5 text-teal" /> Companion Workbook</CardTitle>
              <CardDescription>Labs, interactive checklists, debugging challenges, rubrics — with complete answer keys.</CardDescription>
            </CardHeader>
            <CardContent className="flex items-center justify-between gap-3">
              <span className="text-sm text-muted-foreground">12 labs · 100 pts each · progress saved</span>
              <Link to="/books/workbook" className={GOLD}>Open workbook <ArrowRight className="h-3.5 w-3.5" /></Link>
            </CardContent>
          </Card>
          <Card className="transition-shadow hover:shadow-lg">
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><GraduationCap className="h-5 w-5 text-slate2" /> Engineering Tutorials</CardTitle>
              <CardDescription>Six code-heavy parts: build Sentinel end to end — data gates, FinGPT scoring, FinRL agents, backtests, Docker, capstone.</CardDescription>
            </CardHeader>
            <CardContent className="flex items-center justify-between gap-3">
              <span className="text-sm text-muted-foreground">6 parts · 4-section format · verification gates</span>
              <Link to="/tutorials" className={GOLD}>Start Part 0 <ArrowRight className="h-3.5 w-3.5" /></Link>
            </CardContent>
          </Card>
          <Card className="transition-shadow hover:shadow-lg">
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><Gamepad2 className="h-5 w-5 text-destructive" /> Alpha Runner (3D)</CardTitle>
              <CardDescription>Steer an RL agent through a 3D market: collect alpha, dodge drawdowns, and feel the explore/exploit trade-off.</CardDescription>
            </CardHeader>
            <CardContent className="flex items-center justify-between gap-3">
              <span className="text-sm text-muted-foreground">React Three Fiber · concept debriefs</span>
              <Link to="/game" className={GOLD}>Play <ArrowRight className="h-3.5 w-3.5" /></Link>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* golden rule band */}
      <section className="border-y border-gold/40 bg-gold/10">
        <div className="container flex flex-col items-start gap-4 py-10 md:flex-row md:items-center">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gold text-ink">
            <BookOpen className="h-6 w-6" />
          </div>
          <div>
            <p className="font-bold">The Golden Rule</p>
            <p className="max-w-3xl text-sm leading-7 text-foreground/80">
              Capability is not trustworthiness. Every important number needs a source, every conclusion needs a
              rationale, every action needs an owner, and every release needs an evaluation you actually ran.
            </p>
          </div>
        </div>
      </section>

      {/* library + about teasers */}
      <section className="container grid gap-5 py-16 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Library className="h-5 w-5 text-gold" /> Your content library</CardTitle>
            <CardDescription>
              Upload books (PDF/docx), docs, comics, videos, and stories — stored in your browser via IndexedDB,
              with JSON manifest export/import so your collection can be committed back to the repo.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link to="/library" className={OUTLINE}>Open the library <ArrowRight className="h-3.5 w-3.5" /></Link>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>About the author</CardTitle>
            <CardDescription>
              Sean Wong — Enterprise Architect, AI-Native Full-Stack Developer, and ACTA-certified Technical Trainer
              based in Singapore, working at the intersection of agentic AI engineering and cybersecurity operations.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link to="/about" className={OUTLINE}>Read the bio <ArrowRight className="h-3.5 w-3.5" /></Link>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
