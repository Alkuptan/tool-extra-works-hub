import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Toaster } from "sonner";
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
  title: "Extra Works Hub",
  description: "Register of El Gouna extra-works cases",
  // added to a phone's home screen it opens like an app, without the browser's bars (plan 081)
  appleWebApp: { capable: true, title: "Extra Works", statusBarStyle: "default" },
};

// the screen runs under the iPhone's notch and home indicator; the shell pads for them
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#ffffff",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        {children}
        {/* One Toaster app-wide — every client component just calls toast.*() */}
        <Toaster richColors position="top-center" />
      </body>
    </html>
  );
}
