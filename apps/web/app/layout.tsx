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

export const metadata: Metadata = {
  title: "luuup: agents that run your defi for you",
  description:
    "luuup lets you deploy autonomous agents that watch your defi positions and act the moment your conditions are met, across chains, without repeated sign-offs.",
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
