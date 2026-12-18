import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { CommandPalette } from "@/components/command-palette";
import { MotionProvider } from "@/components/motion-provider";
import { QueryProvider } from "@/components/query-provider";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { AuthProvider } from "@/lib/auth/auth-provider";
import { CartProvider } from "@/lib/cart/cart-provider";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin", "vietnamese"],
  weight: ["300", "400", "500", "600"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500"],
});

export const metadata: Metadata = {
  title: "TechNest",
  description: "Cửa hàng đồ công nghệ chính hãng",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="vi"
      suppressHydrationWarning
      className={`${inter.variable} ${jetbrainsMono.variable} h-full`}
    >
      <body className="min-h-full flex flex-col bg-background text-foreground antialiased selection:bg-primary/15 selection:text-foreground">
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          <MotionProvider>
            <QueryProvider>
              <AuthProvider>
                <CartProvider>
                  <SiteHeader />
                  <div className="flex-1">{children}</div>
                  <SiteFooter />
                  <CommandPalette />
                  <Toaster />
                </CartProvider>
              </AuthProvider>
            </QueryProvider>
          </MotionProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
