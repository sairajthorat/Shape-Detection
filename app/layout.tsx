import type { Metadata } from "next";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Antigravity Shape Detection | Real-time CV & Telemetry Studio",
  description:
    "An advanced client-side stroke recognizer and computer vision shape boundary analyzer. Uses Sobel edge gradients, mathematical templates, and distance clustering algorithms to deliver instant shape classification and vector exports.",
  keywords: [
    "Shape Detection",
    "Computer Vision",
    "Sobel Operator",
    "Gesture Recognizer",
    "DBSCAN clustering",
    "HTML5 Canvas Image Processing",
    "SVG Vector Export",
    "Client-side AI",
  ],
  authors: [{ name: "Antigravity Dev Team" }],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${plusJakartaSans.variable} ${jetbrainsMono.variable} h-full antialiased dark`}
      style={{ colorScheme: "dark" }}
    >
      <body className="min-h-full flex flex-col bg-zinc-950 text-zinc-50 font-sans selection:bg-cyan-500/30 selection:text-cyan-200">
        {children}
      </body>
    </html>
  );
}
