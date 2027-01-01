import Link from "next/link";
import { AiBadge } from "@/components/ui";
import { Meter, Panel, Tip } from "@/components/viz";
import { DaftarBatang, Sementara, SkalaPredikat } from "@/components/viz-indeks";
import { predikat } from "@/data/pemdi";
import { fmtDec, fmtInt, fmtPct } from "@/lib/utils";
import { Baris, Judul, Kosong, Tautan } from "../bagian";
import type { AspekTampil, DasborData, Hasil, PerInd } from "../jenis";
import { pendek, pendekAspek, STATUS, WARNA } from "../tampil";
import { KartuTemuan } from "../kartu-temuan";

export function Ringkasan({
  data,
  hasil,
  utama,
  aspekTampil,
  perInd,
  adaAi,
  onPilih,
}: {
  data: DasborData;
  hasil: Hasil;
  utama: { nilai: number | null; tentatif: boolean };
  aspekTampil: AspekTampil[];
  perInd: PerInd[];
  adaAi: boolean;
  onPilih: (href: string) => void;
}) {
  const pred = utama.nilai == null ? null : predikat(utama.nilai);
  const poin = perInd.filter((i) => i.hilang != null).sort((a, b) => b.hilang! - a.hilang!);
  const kurang = data.kebutuhan.filter((k) => k.status !== "terpenuhi");
  const perStatus = STATUS.map((s) => ({ ...s, n: data.kebutuhan.filter((k) => k.status === s.key).length }));
  const total = data.kebutuhan.length;
  const teratas = [...data.temuan].sort((a, b) => b.tingkat - a.tingkat).slice(0, 3);

  return (
    <>
      <div className="grid gap-3 lg:grid-cols-12">
        <Panel
          className="lg:col-span-4"
          judul="Indeks Pemdi"
          info={`Skala 1–5, tingkat kabupaten. ${hasil.terisi} dari ${hasil.jumlah} indikator sudah dinilai.${adaAi ? " Sebagian nilai masih estimasi AI." : ""}`}
          aksi={adaAi ? <AiBadge>Estimasi AI</AiBadge> : null}
          bodyClassName="flex flex-col justify-center gap-6"
        >
          <div className="pt-2">
            <Meter nilai={utama.nilai} warna={WARNA} label={pred ? `${pred.nama} · ${pred.label.split(" / ")[0]}` : "belum dinilai"} ukuran={220} />
            {utama.tentatif ? (
              <div className="mt-2 flex justify-center">
                <Sementara terisi={hasil.terisi} jumlah={hasil.jumlah} />
              </div>
            ) : null}
          </div>
          <SkalaPredikat nilai={utama.nilai} warna={WARNA} />
        </Panel>

        <Panel className="lg:col-span-8" judul="Indeks per aspek" info="Skala 1–5. Arahkan kursor untuk bobot dan sumbangannya ke indeks; klik untuk melihat indikatornya." aksi={<Tautan href="/indikator">Indikator</Tautan>}>
          <DaftarBatang
            skala
            warna={WARNA}
            lebarNama="13rem"
            onPilih={(b) => onPilih(`/indikator?aspek=${b.kunci}`)}
            data={aspekTampil.map((a) => ({
              kunci: a.no,
              nama: `${a.no}. ${pendekAspek(a.nama)}`,
              nilai: a.nilai,
              tip: (
                <>
                  <Judul>{a.nama}</Judul>
                  <div className="mt-1 min-w-48">
                    <Baris k="Indeks" v={a.nilai == null ? "belum dinilai" : `${fmtDec(a.nilai)} · ${predikat(a.nilai).nama}`} />
                    <Baris k="Bobot" v={fmtPct(a.bobot)} />
                    <Baris k="Sumbangan ke indeks" v={a.nilai == null ? "–" : fmtDec(a.bobot * a.nilai, 3)} />
                    <Baris k="Indikator dinilai" v={`${a.terisi}/${a.jumlah}`} />
                  </div>
                  {a.tentatif ? <p className="mt-1 border-t border-border pt-1 text-muted-foreground">Nilai sementara, belum semua indikatornya dinilai.</p> : null}
                </>
              ),
            }))}
          />
        </Panel>
      </div>

      <div className="grid gap-3 lg:grid-cols-12">
        <Panel
          className="lg:col-span-7"
          judul="Poin yang bisa diraih"
          info="Bobot indikator × jaraknya ke nilai 5. Makin panjang batangnya, makin besar kenaikan indeks bila indikator itu diperbaiki. Klik untuk melihat indikatornya."
        >
          {poin.length ? (
            <DaftarBatang
              warna={WARNA}
              lebarNama="15rem"
              onPilih={(b) => onPilih(`/indikator?indikator=${b.kunci}`)}
              data={poin.slice(0, 12).map((i) => ({
                kunci: i.no,
                nama: `${i.no}. ${pendek(i.nama)}`,
                nilai: i.hilang,
                teks: fmtDec(i.hilang),
                tip: (
                  <>
                    <Judul>{i.nama}</Judul>
                    <div className="mt-1 min-w-48">
                      <Baris k="Poin yang bisa diraih" v={fmtDec(i.hilang, 3)} />
                      <Baris k="Nilai kini" v={fmtDec(i.nilai)} />
                      <Baris k="Bobot" v={fmtPct(i.bobot)} />
                    </div>
                  </>
                ),
              }))}
            />
          ) : (
            <Kosong>Belum ada indikator yang dinilai.</Kosong>
          )}
        </Panel>

        <div className="flex min-w-0 flex-col gap-3 lg:col-span-5">
          <Panel judul="Data yang masih kurang" info="Butir kebutuhan data yang belum terpenuhi. Rinciannya di halaman Kebutuhan Data." aksi={<Tautan href="/kebutuhan">Kebutuhan</Tautan>}>
            <Link href="/kebutuhan" className="group block">
              <div className="flex items-baseline gap-1.5">
                <p className="text-4xl font-semibold tabular-nums tracking-[-0.04em]">{fmtInt(kurang.length)}</p>
                <p className="text-xs text-muted-foreground">dari {fmtInt(total)} butir data</p>
              </div>
              <div className="mt-3 grid h-2 gap-0.5 overflow-hidden rounded-full" style={{ gridTemplateColumns: perStatus.filter((s) => s.n).map((s) => `${s.n}fr`).join(" ") }}>
                {perStatus
                  .filter((s) => s.n)
                  .map((s) => (
                    <Tip key={s.key} isi={`${s.nama}: ${fmtInt(s.n)} butir`} className="block h-full">
                      <span className="block h-full w-full" style={{ background: s.warna }} />
                    </Tip>
                  ))}
              </div>
            </Link>
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
              {perStatus.map((s) => (
                <span key={s.key} className="flex items-center gap-1.5">
                  <span className="size-2 rounded-full" style={{ background: s.warna }} />
                  {s.nama} <span className="font-medium tabular-nums text-foreground">{fmtInt(s.n)}</span>
                </span>
              ))}
            </div>
          </Panel>

          <Panel className="flex-1" judul="Temuan dokumen" info="Fakta kondisi saat ini yang diekstrak AI dari dokumen OPD; yang mendukung tingkat kematangan tertinggi di atas. Arahkan kursor untuk kutipannya." aksi={<Tautan href="/temuan">Semua</Tautan>}>
            {teratas.length ? (
              <ul className="-my-1 divide-y divide-border/60">
                {teratas.map((t, i) => (
                  <KartuTemuan key={i} t={t} />
                ))}
              </ul>
            ) : (
              <Kosong>Belum ada temuan.</Kosong>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
