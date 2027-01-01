"use client";
import "./globals.css";
import { CrashPage } from "@/components/crash-page";
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  return <html lang="en"><body><CrashPage error={error} /></body></html>;
}
