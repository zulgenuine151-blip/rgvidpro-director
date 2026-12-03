import "./globals.css";
import Link from "next/link";
import { Plus_Jakarta_Sans, Sora } from "next/font/google";
import { userKey } from "@/lib/userkey";

const sans = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-sans" });
const display = Sora({ subsets: ["latin"], weight: ["600", "700", "800"], variable: "--font-display" });

export const metadata = {
  title: "RG Vid Pro Director — Make AI videos without writing prompts",
  description: "Pick a template, fill in a few details, and get a finished AI video.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const hasKey = !!userKey();
  return (
    <html lang="en" className={`${sans.variable} ${display.variable}`}>
      <body className="min-h-screen font-sans">
        <header className="sticky top-0 z-40 border-b border-white/5 bg-ink/70 backdrop-blur-xl">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
            <Link href="/" className="font-display text-xl font-extrabold tracking-tight">
              RG<span className="text-brand">Vid</span>Pro <span className="ml-1 rounded-md bg-white/5 px-2 py-0.5 text-xs font-medium text-muted">Director</span>
            </Link>
            <nav className="flex items-center gap-1 text-sm">
              {[["/", "Template"], ["/filem", "Long Film"], ["/edit", "Slot Editing"], ["/projects", "My Projects"], ["/sambung", "Connect AI"]].map(([h, l]) => (
                <Link key={h} href={h} className="rounded-lg px-3 py-2 text-muted transition hover:bg-white/5 hover:text-white">{l}</Link>
              ))}
              <Link href="/kunci" className={`ml-1 rounded-lg border px-3 py-2 font-semibold transition ${hasKey ? "border-emerald-400/30 text-emerald-300 hover:bg-emerald-400/10" : "border-amber-400/40 text-amber-200 hover:bg-amber-400/10"}`}>
                {hasKey ? "● API Key" : "🔑 Connect key"}
              </Link>
            </nav>
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-5 pb-20">{children}</main>
        <footer className="border-t border-white/5 py-8 text-center text-sm text-muted">© {new Date().getFullYear()} RG Vid Pro</footer>
      </body>
    </html>
  );
}
