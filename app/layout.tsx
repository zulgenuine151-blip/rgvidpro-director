import "./globals.css";
import { Inter, Sora, JetBrains_Mono } from "next/font/google";
import { userKey } from "@/lib/userkey";
import AppSidebar from "@/components/shell/AppSidebar";
import CreditToasts from "@/components/CreditToasts";

const sans = Inter({ subsets: ["latin"], variable: "--font-sans" });
const display = Sora({ subsets: ["latin"], weight: ["600", "700", "800"], variable: "--font-display" });
const mono = JetBrains_Mono({ subsets: ["latin"], weight: ["400", "600"], variable: "--font-mono" });

export const metadata = {
  title: "SWD Vid Pro Director — Make AI videos without writing prompts",
  description: "Pick a template, fill in a few details, and get a finished AI video.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const hasKey = !!userKey();
  return (
    <html lang="en" className={`${sans.variable} ${display.variable} ${mono.variable}`}>
      <body className="min-h-screen font-sans">
        <AppSidebar hasKey={hasKey} />
        <div className="lg:pl-64">
          <main className="mx-auto max-w-6xl px-5 pb-20 sm:px-8">{children}</main>
        </div>
        {hasKey && <CreditToasts />}
      </body>
    </html>
  );
}
