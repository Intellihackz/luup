import type { Metadata } from "next";
import { Geist_Mono } from "next/font/google";
import localFont from "next/font/local";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";

import { TooltipProvider } from "@/components/ui/tooltip";
import { WalletConnectionProvider } from "@/components/wallet/wallet-provider";
import { XLayerWalletProvider } from "@/components/wallet/xlayer-wallet-provider";

const chillax = localFont({
  src: "../public/fonts/chillax/Chillax-Variable.woff2",
  variable: "--font-sans",
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
});

const title = "luuprs: deploy mini agents for your defi tasks";
const description =
  "luuprs lets you deploy luupers, named mini agents that watch a condition and run your defi workflows the moment it's met: swap, repay before liquidation, top up, rotate yield. Chained actions across chains, no repeated sign-offs.";

export const metadata: Metadata = {
  title,
  description,
  // TODO(domain): set metadataBase to the confirmed luuprs domain once it
  // exists so the OG/twitter image URLs resolve absolutely.
  openGraph: {
    title,
    description,
    siteName: "luuprs",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${chillax.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <TooltipProvider>
          <WalletConnectionProvider>
            <XLayerWalletProvider>{children}</XLayerWalletProvider>
          </WalletConnectionProvider>
        </TooltipProvider>
        <Analytics />
      </body>
    </html>
  );
}
