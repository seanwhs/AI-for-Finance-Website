import { BookOpen, GraduationCap, ShieldCheck, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { mainBook, workbook } from "@/lib/content";
import { asset } from "@/lib/utils";

export default function About() {
  const bio = mainBook.meta.authorBio;
  return (
    <div className="container py-12">
      <div className="mx-auto max-w-3xl">
        <Badge variant="draft" className="mb-4">{mainBook.meta.edition}</Badge>
        <h1 className="text-3xl font-extrabold tracking-tight">About the Author</h1>
        <div className="mt-6 rounded-2xl border border-gold/50 bg-card p-7">
          <div className="flex items-center gap-4">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-ink text-lg font-extrabold text-gold">SW</span>
            <div>
              <p className="text-lg font-bold">Sean Wong</p>
              <p className="text-sm text-muted-foreground">Singapore · Enterprise Architect · AI-Native Full-Stack Developer · ACTA-Certified Trainer</p>
            </div>
          </div>
          <p className="mt-5 leading-7 text-[15px] text-foreground/90">{bio}</p>
          <p className="mt-4 leading-7 text-[15px] text-foreground/85">
            This suite reflects the lessons of that work: the hard part of AI in finance is rarely the model, and
            almost always the discipline around it — data provenance, deterministic calculation, honest evaluation,
            least-privilege access, and a human who can say no. Sean writes and trains with one conviction: the teams
            who understand the whole pipeline, end to end, build systems that survive contact with production.
          </p>
        </div>

        <div className="mt-8 grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base"><BookOpen className="h-4 w-4 text-gold" /> The suite</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm leading-6 text-muted-foreground">
              <p><strong className="text-foreground">Main Book</strong> — 12 chapters from market data to the sentiment-augmented capstone, with {mainBook.meta.characters?.hoot.split(".")[0]} as your guide.</p>
              <p><strong className="text-foreground">Companion Workbook</strong> — {workbook.chapters.length} labs with interactive checklists, debugging challenges, rubrics, and full answer keys.</p>
              <p><strong className="text-foreground">Tutorial Series</strong> — six engineering parts that assemble Sentinel step by step.</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base"><ShieldCheck className="h-4 w-4 text-teal" /> Grounded in open source</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm leading-6 text-muted-foreground">
              <p>The curriculum stands on the AI4Finance Foundation ecosystem:</p>
              <ul className="list-disc space-y-1 pl-5">
                <li><strong className="text-foreground">FinGPT</strong> — open-source financial LLMs and LoRA adapters</li>
                <li><strong className="text-foreground">FinRL</strong> — open-source RL for trading (agents, environments, workflow)</li>
                <li><strong className="text-foreground">FinRL Tutorials</strong> — the community notebook corpus</li>
              </ul>
            </CardContent>
          </Card>
        </div>

        <div className="mt-8 rounded-2xl border border-border bg-secondary/60 p-6">
          <p className="flex items-center gap-2 font-bold"><Sparkles className="h-4 w-4 text-gold" /> The Golden Rule</p>
          <p className="mt-2 text-sm leading-7 text-foreground/85">
            Every number needs a source. Every conclusion needs a rationale. Every action needs an owner.
            Capability is not trustworthiness — the discipline is the deliverable.
          </p>
        </div>

        <p className="mt-10 text-center text-xs text-muted-foreground">
          Download the typeset editions:{" "}
          <a href={asset("content/books/main-book.pdf")} download className="underline decoration-gold hover:text-foreground">Main Book PDF</a>
          {" · "}
          <a href={asset("content/books/companion-workbook.pdf")} download className="underline decoration-gold hover:text-foreground">Companion Workbook PDF</a>
        </p>
      </div>
    </div>
  );
}
