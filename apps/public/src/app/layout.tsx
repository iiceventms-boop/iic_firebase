import type { Metadata } from "next";
import { AuthProvider } from "@/contexts/AuthContext";

// ── Global CSS (migrated verbatim from existing project) ─────────────────────
import "@/styles/variables.css";
import "@/styles/base.css";
import "@/styles/components.css";
import "@/styles/layout.css";
import "@/styles/pages.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "IIC Events — VIT Innovation Council",
  description:
    "Discover and register for innovation events at VIT Vellore. Hackathons, workshops, talks, and more.",
  keywords: "IIC, VIT Vellore, innovation events, hackathon, workshop",
  openGraph: {
    title: "IIC Events — VIT Innovation Council",
    description: "Discover innovation events at VIT Vellore",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Poppins:wght@300;400;500;600;700&family=Rajdhani:wght@400;500;600;700&family=Bebas+Neue&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
