import type { Metadata } from "next";
import { Suspense } from "react";
import "@/styles/globals.css";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { PageNavigationLoader } from "@/components/page-navigation-loader";
import { PopupProvider } from "@/components/ui/modal-popup";
import { SiteMaintenanceGuard } from "@/components/site-maintenance-guard";
import { GlobalMagicalBackground } from "@/components/global-magical-background";
import { siteConfig, quizConfig } from "@/config/site";

export const metadata: Metadata = {
  title: quizConfig.eventName,
  description: `${quizConfig.eventName} - ${quizConfig.concept} organized by ${quizConfig.department}, ${quizConfig.institution}, ${quizConfig.location}.`,
  icons: {
    icon: [
      { url: "/icon.png" },
      { url: "/favicon.ico" },
      { url: "/hp-assets/debugging-gold-logo.png" },
    ],
    shortcut: "/icon.png",
    apple: "/icon.png",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#06070a] text-slate-100 flex flex-col antialiased selection:bg-[#c5a059] selection:text-[#06070a] relative">
        {/* Hogwarts Global Magical Background Animation (All pages except /exam) */}
        <GlobalMagicalBackground />
        <PopupProvider>
          <Suspense fallback={null}>
            <PageNavigationLoader />
          </Suspense>
          <Navbar />
          <SiteMaintenanceGuard>
            <main className="flex-1 flex flex-col relative z-10">{children}</main>
          </SiteMaintenanceGuard>
          <Footer />
        </PopupProvider>
      </body>
    </html>
  );
}
