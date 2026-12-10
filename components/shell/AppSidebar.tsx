"use client";
import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Clapperboard, LayoutGrid, Film, Scissors, FolderOpen, Plug, KeyRound, Menu, Sparkles, Move3d } from "lucide-react";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";

const NAV = [
  { href: "/", label: "Studio", icon: Sparkles, match: (p: string) => p === "/" },
  { href: "/?tab=templat", label: "Templates", icon: LayoutGrid, match: (p: string) => p.startsWith("/create") },
  { href: "/filem", label: "Long Film", icon: Film, match: (p: string) => p.startsWith("/filem") },
  { href: "/motion", label: "Motion Transfer", icon: Move3d, match: (p: string) => p.startsWith("/motion") },
  { href: "/edit", label: "Slot Editing", icon: Scissors, match: (p: string) => p.startsWith("/edit") },
  { href: "/projects", label: "My Projects", icon: FolderOpen, match: (p: string) => p.startsWith("/projects") },
  { href: "/sambung", label: "Connect AI", icon: Plug, match: (p: string) => p.startsWith("/sambung") },
];

function Brand() {
  return (
    <Link href="/" className="flex items-center gap-2.5 px-2">
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-brand-3 via-brand to-brand-2 shadow-glow">
        <Clapperboard className="h-[18px] w-[18px] text-white" />
      </span>
      <span className="leading-tight">
        <span className="block font-display text-[15px] font-bold tracking-tight">SWD Vid Pro</span>
        <span className="block text-[10px] font-semibold uppercase tracking-[.22em] text-brand-2/80">Director Studio</span>
      </span>
    </Link>
  );
}

function NavList({ hasKey, onNavigate }: { hasKey: boolean; onNavigate?: () => void }) {
  const path = usePathname() || "/";
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <nav className="mt-6 flex flex-col gap-1">
        <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[.2em] text-zinc-500">Production</p>
        {NAV.map(({ href, label, icon: Icon, match }) => {
          const on = match(path);
          return (
            <Link key={href} href={href} onClick={onNavigate}
              className={cn("group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition",
                on ? "bg-white/[.07] text-white" : "text-zinc-400 hover:bg-white/[.04] hover:text-white")}>
              {on && <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-gradient-to-b from-brand-2 to-brand" />}
              <Icon className={cn("h-[18px] w-[18px] transition", on ? "text-brand-2" : "text-zinc-500 group-hover:text-zinc-300")} />
              {label}
            </Link>
          );
        })}
      </nav>
      <div className="mt-auto space-y-3 pt-6">
        <Link href="/kunci" onClick={onNavigate}
          className={cn("flex items-center gap-3 rounded-xl border px-3 py-2.5 text-sm font-semibold transition",
            hasKey ? "border-emerald-400/20 bg-emerald-400/[.06] text-emerald-300 hover:bg-emerald-400/10" : "border-amber-400/30 bg-amber-400/[.08] text-amber-200 hover:bg-amber-400/15")}>
          <KeyRound className="h-[18px] w-[18px]" />
          <span className="flex-1">{hasKey ? "API key connected" : "Connect API key"}</span>
          <span className={cn("h-2 w-2 rounded-full", hasKey ? "bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,.9)]" : "bg-amber-300")} />
        </Link>
        <p className="px-3 text-[11px] text-zinc-600">© {new Date().getFullYear()} SWD Vid Pro</p>
      </div>
    </div>
  );
}

// Sidebar desktop + laci menu telefon
export default function AppSidebar({ hasKey }: { hasKey: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-white/[.06] bg-ink/80 px-3 py-5 backdrop-blur-xl lg:flex">
        <Brand />
        <NavList hasKey={hasKey} />
      </aside>
      <header className="sticky top-0 z-40 flex items-center justify-between border-b border-white/[.06] bg-ink/80 px-4 py-3 backdrop-blur-xl lg:hidden">
        <Brand />
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger className="rounded-xl border border-white/10 bg-white/[.04] p-2 text-zinc-200" aria-label="Open menu">
            <Menu className="h-5 w-5" />
          </SheetTrigger>
          <SheetContent className="px-3 py-5">
            <SheetTitle className="sr-only">Menu</SheetTitle>
            <div onClick={() => setOpen(false)}><Brand /></div>
            <NavList hasKey={hasKey} onNavigate={() => setOpen(false)} />
          </SheetContent>
        </Sheet>
      </header>
    </>
  );
}
