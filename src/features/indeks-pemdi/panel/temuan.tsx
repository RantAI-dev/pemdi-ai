import { Panel, PetaPanas, Tip } from "@/components/viz";
import { DaftarBatang } from "@/components/viz-indeks";
import { fmtInt } from "@/lib/utils";
import { Judul, Kosong } from "../bagian";
import type { DasborData } from "../jenis";
import { pendek, WARNA } from "../tampil";
import { KartuTemuan } from "../kartu-temuan";

export function TabTemuan({
  data,
  temuan,
  metrik,
  opd,
  setOpd,
  setIndikator,
}: {
  data: DasborData;
  temuan: DasborData["temuan"];
  metrik: DasborData["metrik"];
  opd: string;
  setOpd: (v: string) => void;
  setIndikator: (v: string) => void;
}) {
  const baris = data.indikator.filter((i) => temuan.some((t) => t.indikator === i.no));
  const hitung = (no: number, lv: number) => temuan.filter((t) => t.indikator === no && t.tingkat === lv).length;
  const perOpd = [...temuan.reduce((m, t) => m.set(t.opd, (m.get(t.opd) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]);
  const urut = [...temuan].sort((a, b) => b.tingkat - a.tingkat).slice(0, 80);

  return (
    <>
      <div className="grid gap-3 lg:grid-cols-12">
        <Panel className="lg:col-span-7" judul="Per indikator dan tingkat" info="Jumlah temuan menurut tingkat kematangan yang didukungnya. Makin pekat, makin banyak.">
          {baris.length ? (
            <PetaPanas
              baris={baris.map((i) => ({ nama: `${i.no}. ${pendek(i.nama)}`, info: i.nama }))}
              kolom={[1, 2, 3, 4, 5].map((n) => ({ nama: `Tk. ${n}`, warna: WARNA }))}
              nilai={(b, k) => hitung(baris[b].no, k + 1)}
              tip={(b, k) => (
                <>
                  <Judul>{pendek(baris[b].nama)}</Judul>
                  <p className="text-muted-foreground">
                    {hitung(baris[b].no, k + 1) || "Tidak ada"} temuan tingkat {k + 1}
                  </p>
                </>
              )}
            />
          ) : (
            <Kosong>Tidak ada temuan untuk filter ini.</Kosong>
          )}
        </Panel>
        <Panel className="lg:col-span-5" judul="Per OPD" info="15 OPD dengan temuan terbanyak. Klik batang untuk menyaring ke OPD itu.">
          {perOpd.length ? (
            <DaftarBatang
              warna={WARNA}
              lebarNama="14rem"
              onPilih={(b) => setOpd(opd === b.nama ? "" : b.nama)}
              data={perOpd.slice(0, 15).map(([nama, v]) => ({ kunci: nama, nama, nilai: v, teks: fmtInt(v), aktif: opd ? nama === opd : undefined, tip: nama.length > 34 ? nama : undefined }))}
            />
          ) : (
            <Kosong>Tidak ada.</Kosong>
          )}
        </Panel>
      </div>

      <div className="grid gap-3 lg:grid-cols-12">
        <Panel className="lg:col-span-7" judul="Temuan" info="Diurutkan dari tingkat kematangan tertinggi; 80 pertama. Arahkan kursor untuk kutipan dokumennya." bodyClassName="pb-2">
          {urut.length ? (
            <ul className="-my-1 max-h-[32rem] divide-y divide-border/60 overflow-auto pr-1">
              {urut.map((t, i) => (
                <KartuTemuan key={i} t={t} onIndikator={() => setIndikator(String(t.indikator))} onOpd={() => setOpd(t.opd)} />
              ))}
            </ul>
          ) : (
            <Kosong>Tidak ada temuan untuk filter ini.</Kosong>
          )}
        </Panel>
        <Panel className="lg:col-span-5" judul="Angka dari dokumen" info="Angka yang diekstrak AI; satuan dan periode mengikuti dokumennya. Arahkan kursor untuk nama berkasnya." bodyClassName="px-0 pb-2">
          {metrik.length ? (
            <ul className="max-h-[32rem] divide-y divide-border/60 overflow-auto px-4">
              {metrik.slice(0, 200).map((m, i) => (
                <li key={i}>
                  <Tip
                    className="flex w-full items-baseline gap-3 py-2"
                    isi={
                      <>
                        <Judul>{m.nama}</Judul>
                        <p className="text-muted-foreground">
                          {m.opd}
                          {m.periode ? ` · ${m.periode}` : ""}
                        </p>
                        <p className="mt-1 border-t border-border pt-1 text-muted-foreground">{m.berkas}</p>
                      </>
                    }
                  >
                    <span className="line-clamp-2 min-w-0 flex-1 text-[13px] leading-5">{m.nama}</span>
                    <span className="shrink-0 text-right text-[13px] font-semibold tabular-nums">
                      {m.nilai} <span className="text-[11px] font-normal text-muted-foreground">{m.satuan}</span>
                    </span>
                  </Tip>
                </li>
              ))}
            </ul>
          ) : (
            <Kosong>Tidak ada angka untuk filter ini.</Kosong>
          )}
        </Panel>
      </div>
    </>
  );
}
