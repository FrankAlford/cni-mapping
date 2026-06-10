import type { Metadata } from "next";
import { Libre_Franklin } from "next/font/google";
import { withBasePath } from "@/lib/base-path";
import "./globals.css";

const libreFranklin = Libre_Franklin({
  variable: "--font-libre-franklin",
  subsets: ["latin"],
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3002";
const iconPath = withBasePath("/icon.png");
const iconUrl = new URL(iconPath, siteUrl).toString();

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "Choice Neighborhoods Initiative Data Toolkit",
  description:
    "Interactive map and comparative metrics for Choice Neighborhoods Initiative implementation grant neighborhoods and their surrounding metro areas.",
  icons: {
    icon: iconPath,
  },
  openGraph: {
    title: "Choice Neighborhoods Initiative Data Toolkit",
    description:
      "Explore health, climate, socioeconomic, and infrastructure indicators across 36 CNI implementation grant sites.",
    images: [
      {
        url: iconUrl,
        width: 512,
        height: 512,
        alt: "Choice Neighborhoods Initiative Data Toolkit",
      },
    ],
  },
  twitter: {
    card: "summary",
    title: "Choice Neighborhoods Initiative Data Toolkit",
    description:
      "Interactive map and comparative metrics for CNI implementation grant neighborhoods and their metro areas.",
    images: [iconUrl],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${libreFranklin.variable} h-full antialiased`}>
      <body className="min-h-full bg-[var(--background)] text-[var(--foreground)]">
        {children}
      </body>
    </html>
  );
}
