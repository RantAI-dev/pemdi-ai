import type * as React from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { WARNA } from "./tampil";

export const Judul = ({ children }: { children: React.ReactNode }) => <p className="font-medium text-foreground">{children}</p>;
export const Baris = ({ k, v }: { k: string; v: React.ReactNode }) => (
  <p className="flex justify-between gap-4">
    <span className="text-muted-foreground">{k}</span>
    <span className="font-medium tabular-nums">{v}</span>
  </p>
);
export const Tautan = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <Link href={href} className="inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-xs font-medium hover:bg-muted" style={{ color: WARNA }}>
    {children} <ArrowUpRight className="size-3.5" />
  </Link>
);
export const Kosong = ({ children }: { children: React.ReactNode }) => <p className="py-10 text-center text-sm text-muted-foreground">{children}</p>;
