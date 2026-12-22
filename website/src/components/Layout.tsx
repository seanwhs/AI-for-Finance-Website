import { useCallback, useEffect, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { BookOpen, Gamepad2, GraduationCap, Library, Menu, Search, User, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SearchDialog } from "@/components/SearchDialog";

const NAV = [
  { to: "/books", label: "Books", icon: BookOpen },
  { to: "/tutorials", label: "Tutorials", icon: GraduationCap },
  { to: "/game", label: "Alpha Runner", icon: Gamepad2 },
  { to: "/library", label: "Library", icon: Library },
  { to: "/about", label: "About", icon: User },
];

export function Layout({ children }: { children: React.ReactNode }) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur">
        <div className="container flex h-14 items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-ink">
              <svg viewBox="0 0 64 64" className="h-5 w-5"><path d="M12 44 L24 30 L34 36 L52 16" stroke="#C9A84C" strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round"/><circle cx="52" cy="16" r="6" fill="#C9A84C"/></svg>
            </span>
            <span className="hidden flex-col leading-tight sm:flex">
              <span className="text-sm font-extrabold tracking-tight">AI for Finance Mastery</span>
              <span className="text-[10px] font-medium uppercase tracking-widest text-gold">Draft Edition</span>
            </span>
          </Link>

          <nav className="hidden items-center gap-1 md:flex">
            {NAV.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  cn(
                    "flex items-center gap-1.5 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                    isActive ? "bg-secondary text-foreground" : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground",
                  )
                }
              >
                <Icon className="h-4 w-4" /> {label}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" className="gap-2" onClick={() => setSearchOpen(true)}>
              <Search className="h-4 w-4" />
              <span className="hidden sm:inline">Search</span>
              <kbd className="hidden rounded bg-secondary px-1.5 font-mono text-[10px] text-muted-foreground md:inline">⌘K</kbd>
            </Button>
            <button className="rounded-md p-2 hover:bg-secondary md:hidden" onClick={() => setMenuOpen(!menuOpen)} aria-label="menu">
              {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
        {menuOpen && (
          <nav className="border-t border-border bg-card px-4 py-3 md:hidden">
            {NAV.map(({ to, label, icon: Icon }) => (
              <Link key={to} to={to} onClick={() => setMenuOpen(false)}
                className="flex items-center gap-2 rounded-md px-3 py-2.5 text-sm font-medium hover:bg-secondary">
                <Icon className="h-4 w-4 text-gold" /> {label}
              </Link>
            ))}
          </nav>
        )}
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-border bg-card">
        <div className="container flex flex-col items-center justify-between gap-4 py-8 text-sm text-muted-foreground md:flex-row">
          <div className="flex flex-col items-center gap-1 md:items-start">
            <p className="font-semibold text-foreground">AI for Finance Mastery</p>
            <p>Draft Edition · Sean Wong · Singapore — educational material, not investment advice.</p>
          </div>
          <div className="flex items-center gap-3">
            <Badge variant="draft">Draft Edition</Badge>
            <button onClick={() => { setSearchOpen(true); navigate("/"); }} className="hover:text-foreground">Search curriculum</button>
          </div>
        </div>
      </footer>
      <SearchDialog open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  );
}

export function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}
