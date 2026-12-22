import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import AnimeSceneLoader from "@/components/anime-scene-loader";
import ClientTimerLoader from "@/components/client-timer-loader";
import ErrorCapture from "@/components/error-capture";
import ExtensionBridge from "@/components/extension-bridge";
import SyncAgent from "@/components/sync-agent";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: { default: "Toolbox", template: "%s · Toolbox" },
  description: "Small utilities for media, links, and formatting.",
};

// The app is dark only: built-in controls (scrollbars, selects…) are dark too.
export const viewport: Viewport = {
  colorScheme: "dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <ErrorCapture />
        <SyncAgent />
        <ExtensionBridge />
        <AnimeSceneLoader />
        <ClientTimerLoader />
        {children}
      </body>
    </html>
  );
}
