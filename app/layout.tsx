import { NavTracker } from "@/components/BackButton";
import type { Metadata } from "next";
import { Outfit } from "next/font/google";
import { ClerkProvider } from "@clerk/nextjs";
import { cookies } from "next/headers";
import { parseTheme, THEME_BOOT_SCRIPT, THEME_COOKIE } from "@/lib/theme";
import "./globals.css";

const outfit = Outfit({ variable: "--font-outfit", subsets: ["latin"], weight: ["300", "400", "500", "600", "700"] });

export const metadata: Metadata = {
  title: { default: "EventMart Vendor", template: "%s · EventMart Vendor" },
  description: "Manage your EventMart business: orders, calendar, packages and storefront.",
  robots: { index: false, follow: false },
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const pref = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  return (
    <ClerkProvider
      // Separate "EventMart Business" Clerk app (vendor accounts), not the customer app's.
      localization={{
        signIn: {
          start: {
            title: "Sign in to EventMart Business",
            titleCombined: "Sign in to EventMart Business",
            subtitle: "Manage your bookings, calendar and business",
            subtitleCombined: "Manage your bookings, calendar and business",
          },
        },
        dividerText: "Or continue with",
        signUp: {
          start: {
            title: "Create your business account",
            titleCombined: "Create your business account",
            subtitle: "Separate from your EventMart app account",
            subtitleCombined: "Separate from your EventMart app account",
          },
        },
      }}
      appearance={{
        options: { socialButtonsPlacement: "bottom", socialButtonsVariant: "iconButton" },
        variables: {
          colorPrimary: "#A4243B",
          colorPrimaryForeground: "#FFFFFF",
          // Theme tokens, so the Clerk forms follow light / dark (globals.css).
          colorBackground: "var(--color-card)",
          colorForeground: "var(--color-fg)",
          colorMutedForeground: "var(--color-muted)",
          colorInput: "var(--color-card-2)",
          colorInputForeground: "var(--color-fg)",
          colorNeutral: "var(--color-fg)",
          colorRing: "#E5628A",
          borderRadius: "14px",
          fontFamily: "var(--font-outfit)",
        },
      }}
    >
      <html
        lang="en"
        className={`${outfit.variable} h-full antialiased`}
        data-theme={pref === "system" ? undefined : pref}
        data-theme-pref={pref}
        suppressHydrationWarning
      >
        <head>
          {/* light/dark are known on the server; "system" is resolved before paint */}
          <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
        </head>
        <body className="min-h-full font-sans">
          <NavTracker />
          {children}
        </body>
      </html>
    </ClerkProvider>
  );
}
