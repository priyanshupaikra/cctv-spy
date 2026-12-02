import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ClassView Admin",
  description: "School Class Live View Administration Panel",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
