import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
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
  title: {
    default: "Open Break Surf - Know before you go",
    template: "%s | Open Break Surf",
  },
  description:
    "Virginia Beach surf forecasting on open public data: transparent Swell Scope scores, buoy-checked forecasts, session logging, and gear-aware recommendations.",
  openGraph: {
    title: "Open Break Surf - Know before you go",
    description: "Virginia Beach surf forecasting on open public data. Every number shows its source.",
    images: [{ url: "/og/og-image.png", width: 1200, height: 630 }],
  },
  icons: {
    apple: "/icons/apple-touch-icon.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
