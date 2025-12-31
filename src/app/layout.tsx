import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "./providers";
import { Next13NProgress } from "nextjs13-progress";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "Dashboard",
  description: "Fluent UI Dashboard",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
        <Next13NProgress color="#0b4c82" height={7} />
      </body>
    </html>
  );
}
