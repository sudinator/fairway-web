"use client";
import { CrashPage } from "@/components/crash-page";
export default function Error({ error }: { error: Error & { digest?: string } }) { return <CrashPage error={error} />; }
