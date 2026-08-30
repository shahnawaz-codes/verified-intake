import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Verified Email-to-CRM Intake Agent",
  description: "An agentic intake pipeline that verifies extraction confidence before committing records to CRM.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased min-h-screen bg-slate-50 text-slate-900">
        {children}
      </body>
    </html>
  );
}
