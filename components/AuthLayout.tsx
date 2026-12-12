import Link from "next/link";
import { cookies } from "next/headers";
import { Logo } from "./Brand";
import { ThemeToggle } from "./ThemeToggle";
import { parseTheme, THEME_COOKIE } from "@/lib/theme";

const COPY = {
  "sign-in": { title: "Welcome to EventMart Business", subtitle: "Sign in to manage your bookings, calendar and business." },
  "sign-up": { title: "Create your business account", subtitle: "List your business on EventMart and start receiving bookings." },
} as const;

/**
 * Centered auth screen (reference: single-column "Welcome" card with Sign In / Sign Up tabs).
 * The Clerk form inside is restyled by the `.auth-clerk` rules in globals.css (theme-aware).
 */
export async function AuthLayout({ mode, children }: { mode: "sign-in" | "sign-up"; children: React.ReactNode }) {
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  const copy = COPY[mode];
  return (
    <div className="flex min-h-screen flex-col items-center px-4">
      <header className="flex w-full max-w-6xl items-center justify-between pt-6">
        <Logo subtitle="Business" />
        <ThemeToggle initial={theme} className="h-11 w-11 rounded-full border border-line bg-white/[0.04] text-fg hover:bg-white/10" />
      </header>

      <main className="flex w-full flex-1 items-center justify-center py-10">
        <div className="w-full max-w-[460px]">
          <h1 className="text-center text-[30px] font-medium tracking-tight text-white sm:text-[34px]">{copy.title}</h1>
          <p className="mx-auto mt-3 max-w-sm text-center text-base leading-relaxed text-muted">{copy.subtitle}</p>

          <nav aria-label="Account" className="mt-8 grid grid-cols-2 gap-1 rounded-2xl border border-line bg-card p-1.5 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
            {(["sign-in", "sign-up"] as const).map((m) => (
              <Link
                key={m}
                href={`/${m}`}
                aria-current={m === mode ? "page" : undefined}
                className={`flex h-12 items-center justify-center rounded-xl text-base transition-colors ${
                  m === mode ? "bg-card-2 font-medium text-white shadow-[inset_0_0_0_1px_var(--color-line)]" : "text-muted hover:text-white"
                }`}
              >
                {m === "sign-in" ? "Sign In" : "Sign Up"}
              </Link>
            ))}
          </nav>

          <div className="auth-clerk mt-8">{children}</div>

          <p className="mt-8 text-center text-xs leading-relaxed text-muted">
            This business account is separate from your EventMart app account, even if you use the same email.
          </p>
        </div>
      </main>

      <footer className="flex w-full max-w-6xl flex-wrap items-center justify-center gap-x-3 gap-y-1 pb-6 text-sm text-muted">
        <span>© {new Date().getFullYear()} EventMart. All rights reserved.</span>
        <span aria-hidden className="hidden text-line sm:inline">|</span>
        <span>Looking to book an event? Use the EventMart app.</span>
      </footer>
    </div>
  );
}
