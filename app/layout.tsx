import type { Metadata, Viewport } from "next";
import { AuthProvider } from "@/components/auth-provider";
import "./globals.css";

export const metadata: Metadata = {
  title: "KHAM Cairo",
  description: "KHAM Cairo commerce admin dashboard",
  icons: {
    icon: [
      { url: "/brand/kham-cairo-favicon.ico", sizes: "any" },
      { url: "/brand/kham-cairo-favicon.png", type: "image/png" },
    ],
    shortcut: "/brand/kham-cairo-favicon.ico",
    apple: "/brand/kham-cairo-favicon.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#2A3128",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
