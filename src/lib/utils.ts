import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { type Desimal, desimal, persenPecahan, ukuranByte } from "@/components/format";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const nf = new Intl.NumberFormat("id-ID");

export function fmtInt(n: number | null | undefined): string {
  return n == null || Number.isNaN(n) ? "–" : nf.format(n);
}

export function fmtDec(n: number | null | undefined, digits: Desimal = 2): string {
  return desimal(n, digits);
}

export function fmtPct(n: number | null | undefined, digits: Desimal = 0): string {
  return persenPecahan(n, digits);
}

export function fmtBytes(n: number): string {
  return ukuranByte(n);
}
