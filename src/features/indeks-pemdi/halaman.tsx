"use client";

/**
 * The Indeks Pemdi pages (/indeks, /indikator, /temuan) in the Dashboard Pemdi
 * idiom: a number, a name, a chart. Explanations live in the (i) tooltips.
 */
import * as React from "react";
import { useRouter } from "next/navigation";
import { Download, RotateCcw, Search } from "lucide-react";
import { Notice } from "@/components/ui";
import { InfoTip } from "@/components/viz";
import { nilaiTampil } from "@/lib/nilai-tampil";
import { hitungIndeks, predikat } from "@/data/pemdi";
import { fmtDec, fmtInt, fmtPct } from "@/lib/utils";
import type { DasborData, Sort, Tab } from "./jenis";
import { JUDUL, pendek, pendekAspek, tombol } from "./tampil";
import { Pilih } from "./panel/pilih";
import { Ringkasan } from "./panel/ringkasan";
import { TabIndikator } from "./panel/indikator";
import { TabTemuan } from "./panel/temuan";

export type { DasborData, Tab } from "./jenis";

export function Dasbor({ data, tab, awal }: { data: DasborData; tab: Tab; awal?: { aspek?: number; opd?: string; indikator?: number } }) {
  const router = useRouter();
  const [aspek, setAspek] = React.useState(awal?.aspek ? String(awal.aspek) : "");
  const [opd, setOpd] = React.useState(awal?.opd ?? "");
  const [indikator, setIndikator] = React.useState(awal?.indikator ? String(awal.indikator) : "");
  const [tingkat, setTingkat] = React.useState("");
  const [q, setQ] = React.useState("");
  const [sort, setSort] = React.useState<Sort>({ key: "no", dir: 1 });
  const aktif = [aspek, opd, indikator, tingkat, q].filter(Boolean).length;
  const reset = () => {
    setAspek("");
    setOpd("");
    setIndikator("");
    setTingkat("");
    setQ("");
  };

  const aspekOf = React.useMemo(() => new Map(data.indikator.map((i) => [i.no, i.aspek])), [data.indikator]);
  const cari = q.trim().toLowerCase();

  // One predicate per record kind; filters narrow every panel of the tab.
  const okInd = (no: number) => (!aspek || aspekOf.get(no) === Number(aspek)) && (!indikator || no === Number(indikator));
  const temuan = data.temuan.filter(
    (t) => okInd(t.indikator) && (!opd || t.opd === opd) && (!tingkat || t.tingkat === Number(tingkat)) && (!cari || `${t.pernyataan} ${t.kutipan} ${t.opd} ${t.nama}`.toLowerCase().includes(cari)),
  );
  const metrik = data.metrik.filter((m) => (!opd || m.opd === opd) && (m.indikator == null ? !aspek && !indikator : okInd(m.indikator)) && (!cari || `${m.nama} ${m.opd}`.toLowerCase().includes(cari)));

  // The index is a kabupaten-level number, whatever the filters.
  const hasil = hitungIndeks(data.indikator.filter((i) => i.nilai != null).map((i) => ({ indikator: i.no, nilai: i.nilai! })));
  const utama = nilaiTampil(hasil.indeks, hasil.sementara);
  const aspekTampil = hasil.aspek.map((a) => ({ ...a, ...nilaiTampil(a.indeks, a.sementara) }));
  const adaAi = data.indikator.some((i) => i.penilai === "AI");

  const perInd = data.indikator.map((i) => {
    const butuh = data.kebutuhan.filter((k) => k.indikator === i.no);
    return {
      ...i,
      temuan: data.temuan.filter((t) => t.indikator === i.no).length,
      butuh: butuh.length,
      terpenuhi: butuh.filter((k) => k.status === "terpenuhi").length,
      // Index points this indicator still leaves on the table: weight x distance to the top of the scale.
      hilang: i.nilai == null ? null : i.bobot * (5 - i.nilai),
    };
  });

  function unduh() {
    const rows = [["no", "indikator", "aspek", "bobot", "nilai", "predikat", "penilai", "temuan", "kebutuhan_terpenuhi", "kebutuhan_total"]];
    for (const i of perInd) rows.push([i.no, i.nama, i.aspek, i.bobot, i.nilai ?? "", i.nilai == null ? "" : predikat(i.nilai).nama, i.penilai ?? "", i.temuan, i.terpenuhi, i.butuh].map(String));
    const csv = rows.map((r) => r.map((c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = "indeks-pemdi-tbb.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-end justify-between gap-4 px-1">
        <div>
          <p className="text-xs text-muted-foreground">Kab. Tulang Bawang Barat</p>
          <div className="flex items-center gap-1.5">
            <h1 className="text-2xl font-semibold tracking-[-0.03em]">{JUDUL[tab].judul}</h1>
            <InfoTip isi={JUDUL[tab].info} />
          </div>
        </div>
        <div className="flex items-end gap-6 sm:gap-8">
          <dl className="flex gap-6 sm:gap-8">
            {(
              [
                [`${hasil.terisi}/${hasil.jumlah}`, "indikator dinilai"],
                [fmtInt(tab === "temuan" ? temuan.length : data.temuan.length), "temuan"],
                ...(tab === "temuan" ? ([[fmtInt(metrik.length), "angka"]] as const) : []),
              ] as const
            ).map(([n, l]) => (
              <div key={l} className="text-right">
                <dd className="text-2xl font-semibold tabular-nums tracking-[-0.03em]">{n}</dd>
                <dt className="text-[11px] text-muted-foreground">{l}</dt>
              </div>
            ))}
          </dl>
          <button type="button" onClick={unduh} className={tombol}>
            <Download className="size-3.5" /> CSV
          </button>
        </div>
      </header>

      {!data.lakehouse ? <Notice tone="warning">Lakehouse belum dapat dibaca. Jalankan <code>scripts/lakehouse.sh up</code> lalu <code>bun run seed</code>.</Notice> : null}
      {!data.llm ? <Notice tone="warning"><span className="font-medium">AI belum aktif.</span> Temuan dan nilai indikator belum dapat dihasilkan.</Notice> : null}

      {tab !== "ringkasan" ? (
        <div className="sticky top-16 z-10 flex flex-wrap items-center gap-2 rounded-xl border border-border/70 bg-card/95 px-3 py-2 shadow-sm backdrop-blur">
          <Pilih label="Aspek" value={aspek} onChange={(v) => (setAspek(v), setIndikator(""))} options={data.aspek.map((a) => ({ value: String(a.no), label: `${a.no}. ${pendekAspek(a.nama)}`, hint: fmtPct(a.bobot) }))} />
          <Pilih
            label="Indikator"
            value={indikator}
            onChange={setIndikator}
            search
            options={data.indikator.filter((i) => !aspek || i.aspek === Number(aspek)).map((i) => ({ value: String(i.no), label: `${i.no}. ${pendek(i.nama)}`, hint: i.nilai == null ? "–" : fmtDec(i.nilai) }))}
          />
          {tab === "temuan" ? (
            <>
              <Pilih label="OPD" value={opd} onChange={setOpd} search options={[...new Set(data.temuan.map((t) => t.opd))].sort().map((o) => ({ value: o, label: o, hint: String(data.temuan.filter((t) => t.opd === o).length) }))} />
              <Pilih label="Tingkat" value={tingkat} onChange={setTingkat} options={[1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: `Tingkat ${n}`, hint: String(data.temuan.filter((t) => t.tingkat === n).length) }))} />
            </>
          ) : null}
          <label className="relative ml-auto min-w-44 flex-1 sm:max-w-64">
            <Search className="pointer-events-none absolute left-2.5 top-1.5 size-4 text-muted-foreground" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari" className="h-7 w-full rounded-full border border-input bg-muted/40 pl-8 pr-2 text-xs outline-none focus:border-ring" />
          </label>
          {aktif ? (
            <button type="button" onClick={reset} className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs text-muted-foreground hover:bg-muted hover:text-foreground">
              <RotateCcw className="size-3" /> Reset ({aktif})
            </button>
          ) : null}
        </div>
      ) : null}

      {tab === "ringkasan" ? <Ringkasan data={data} hasil={hasil} utama={utama} aspekTampil={aspekTampil} perInd={perInd} adaAi={adaAi} onPilih={(href) => router.push(href)} /> : null}
      {tab === "indikator" ? (
        <TabIndikator data={data} perInd={perInd.filter((i) => (!aspek || i.aspek === Number(aspek)) && (!cari || i.nama.toLowerCase().includes(cari)))} indikator={indikator} setIndikator={setIndikator} sort={sort} setSort={setSort} aspekTampil={aspekTampil} />
      ) : null}
      {tab === "temuan" ? <TabTemuan data={data} temuan={temuan} metrik={metrik} opd={opd} setOpd={setOpd} setIndikator={setIndikator} /> : null}
    </div>
  );
}
