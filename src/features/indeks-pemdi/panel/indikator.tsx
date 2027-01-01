import * as React from "react";
import Link from "next/link";
import { ArrowUpDown, ArrowUpRight, X } from "lucide-react";
import { AiBadge } from "@/components/ui";
import { Meter, Panel } from "@/components/viz";
import { DaftarBatang, Lintasan, Sementara } from "@/components/viz-indeks";
import { predikat } from "@/data/pemdi";
import { cn, fmtDec, fmtInt, fmtPct } from "@/lib/utils";
import { Kosong } from "../bagian";
import type { AspekTampil, DasborData, PerInd, Sort } from "../jenis";
import { pendek, pendekAspek, tombol, WARNA } from "../tampil";

export function TabIndikator({
  data,
  perInd,
  indikator,
  setIndikator,
  sort,
  setSort,
  aspekTampil,
}: {
  data: DasborData;
  perInd: PerInd[];
  indikator: string;
  setIndikator: (v: string) => void;
  sort: Sort;
  setSort: (s: Sort) => void;
  aspekTampil: AspekTampil[];
}) {
  const urut = [...perInd].sort((a, b) => {
    const v = (x: PerInd) => (sort.key === "butuh" ? (x.butuh ? x.terpenuhi / x.butuh : 0) : ((x[sort.key] as number | null) ?? -1));
    return (v(a) - v(b)) * sort.dir || a.no - b.no;
  });
  // Grouped under their aspect only in the natural order; any other sort is one flat list.
  const kelompok = sort.key === "no";
  const fokus = data.indikator.some((x) => x.no === Number(indikator)) ? (perInd.find((x) => x.no === Number(indikator)) ?? null) : null;

  const Th = ({ k, children, className }: { k: Sort["key"]; children: React.ReactNode; className?: string }) => (
    <th className={cn("px-2 py-2 font-medium", className)}>
      <button type="button" onClick={() => setSort({ key: k, dir: sort.key === k ? (sort.dir === 1 ? -1 : 1) : k === "no" ? 1 : -1 })} className={cn("inline-flex items-center gap-1 hover:text-foreground", sort.key === k && "text-foreground")}>
        {children} <ArrowUpDown className="size-3 opacity-60" />
      </button>
    </th>
  );

  const baris = (i: PerInd) => (
    <tr
      key={i.no}
      onClick={() => setIndikator(indikator === String(i.no) ? "" : String(i.no))}
      className={cn("cursor-pointer border-t border-border/40 transition-colors hover:bg-muted/40", indikator === String(i.no) && "bg-[color-mix(in_oklab,var(--viz-pemdi)_10%,transparent)]")}
    >
      <td className="py-2 pl-4 pr-2 tabular-nums text-muted-foreground">{i.no}</td>
      <td className="px-2 py-2 text-[13px] leading-5">{pendek(i.nama)}</td>
      <td className="px-2 py-2 text-right tabular-nums text-muted-foreground">{fmtPct(i.bobot)}</td>
      <td className="px-2 py-2 text-right tabular-nums text-muted-foreground">{i.temuan || "–"}</td>
      <td className="px-2 py-2 text-right tabular-nums text-muted-foreground">
        {i.terpenuhi}/{i.butuh}
      </td>
      <td className="px-2 py-2 text-right tabular-nums text-muted-foreground">{i.hilang == null ? "–" : fmtDec(i.hilang)}</td>
      <td className="py-2 pl-2 pr-4">
        <span className="flex items-center gap-2">
          <Lintasan nilai={i.nilai} warna={WARNA} className="w-24 shrink-0" />
          <span className="w-9 text-right text-[13px] font-semibold tabular-nums">{i.nilai == null ? "–" : fmtDec(i.nilai)}</span>
        </span>
      </td>
    </tr>
  );

  return (
    <div className="grid items-start gap-3 lg:grid-cols-12">
      <Panel
        className="lg:col-span-8"
        judul="Nilai per indikator"
        info="Skala 1–5; garis pada batang adalah batas predikat. Poin = bobot × jarak ke nilai 5. Klik judul kolom untuk mengurutkan, klik baris untuk rinciannya."
        bodyClassName="px-0 pb-1"
      >
        {urut.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-[11px] text-muted-foreground">
                  <Th k="no" className="pl-4">
                    No
                  </Th>
                  <th className="px-2 py-2 font-medium">Indikator</th>
                  <Th k="bobot" className="text-right">
                    Bobot
                  </Th>
                  <Th k="temuan" className="text-right">
                    Temuan
                  </Th>
                  <Th k="butuh" className="text-right">
                    Data
                  </Th>
                  <Th k="hilang" className="text-right">
                    Poin
                  </Th>
                  <Th k="nilai" className="pr-4 text-right">
                    Nilai
                  </Th>
                </tr>
              </thead>
              <tbody>
                {kelompok
                  ? aspekTampil
                      .filter((a) => urut.some((i) => i.aspek === a.no))
                      .map((a) => (
                        <React.Fragment key={a.no}>
                          <tr className="border-t border-border/60 bg-muted/40 text-[11px]">
                            <td colSpan={6} className="py-1.5 pl-4 pr-2 font-medium">
                              {a.no}. {pendekAspek(a.nama)} <span className="font-normal text-muted-foreground">· bobot {fmtPct(a.bobot)}</span>
                            </td>
                            <td className="py-1.5 pl-2 pr-4 text-right">
                              <span className="inline-flex items-center gap-1.5">
                                {a.tentatif ? <Sementara terisi={a.terisi} jumlah={a.jumlah} /> : null}
                                <span className="text-[13px] font-semibold tabular-nums">{a.nilai == null ? "–" : fmtDec(a.nilai)}</span>
                              </span>
                            </td>
                          </tr>
                          {urut.filter((i) => i.aspek === a.no).map(baris)}
                        </React.Fragment>
                      ))
                  : urut.map(baris)}
              </tbody>
            </table>
          </div>
        ) : (
          <Kosong>Tidak ada indikator untuk filter ini.</Kosong>
        )}
      </Panel>

      <div className="lg:sticky lg:top-32 lg:col-span-4">
        {fokus ? (
          <Panel
            judul={`Indikator ${fokus.no}`}
            info={fokus.nama}
            aksi={
              <button type="button" aria-label="Tutup" onClick={() => setIndikator("")} className="grid size-6 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground">
                <X className="size-3.5" />
              </button>
            }
          >
            <p className="text-sm font-medium leading-5">{pendek(fokus.nama)}</p>
            <div className="mt-3">
              <Meter nilai={fokus.nilai} warna={WARNA} label={fokus.nilai == null ? "belum dinilai" : predikat(fokus.nilai).nama} ukuran={180} />
            </div>
            <div className="mt-2 flex justify-center gap-1.5">{fokus.penilai === "AI" ? <AiBadge>Estimasi AI</AiBadge> : fokus.penilai ? <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">Manual</span> : null}</div>
            <div className="mt-3 grid grid-cols-4 gap-2 border-y border-border/60 py-2.5 text-center">
              {(
                [
                  [fmtPct(fokus.bobot), "bobot"],
                  [fmtInt(fokus.temuan), "temuan"],
                  [`${fokus.terpenuhi}/${fokus.butuh}`, "data"],
                  [fmtInt(fokus.jawaban), "survei"],
                ] as const
              ).map(([n, l]) => (
                <div key={l}>
                  <p className="text-base font-semibold tabular-nums">{n}</p>
                  <p className="text-[10px] text-muted-foreground">{l}</p>
                </div>
              ))}
            </div>
            {fokus.penjelasan ? (
              <div className="mt-3">
                <p className="text-[11px] font-medium text-muted-foreground">Dasar penilaian</p>
                <p className="mt-1 max-h-56 overflow-auto whitespace-pre-line text-xs leading-5 text-muted-foreground">{fokus.penjelasan}</p>
              </div>
            ) : null}
            <div className="mt-3 flex flex-wrap gap-2">
              <Link href={`/penilaian?i=${fokus.no}`} className={tombol}>
                Penilaian <ArrowUpRight className="size-3.5" />
              </Link>
              <Link href={`/temuan?indikator=${fokus.no}`} className={tombol}>
                Temuan <ArrowUpRight className="size-3.5" />
              </Link>
            </div>
          </Panel>
        ) : (
          <Panel judul="Sebaran predikat" info="Banyaknya indikator di tiap predikat Tabel 4. Pilih baris di tabel untuk melihat satu indikator.">
            <DaftarBatang
              warna={WARNA}
              lebarNama="6.5rem"
              data={["Kurang", "Cukup", "Baik", "Sangat Baik", "Memuaskan", "Belum dinilai"]
                .map((nama) => ({ kunci: nama, nama, nilai: perInd.filter((i) => (i.nilai == null ? "Belum dinilai" : predikat(i.nilai).nama) === nama).length }))
                .filter((r) => r.nilai || r.nama !== "Belum dinilai")
                .map((r) => ({ ...r, teks: fmtInt(r.nilai) }))}
            />
          </Panel>
        )}
      </div>
    </div>
  );
}
