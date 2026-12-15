import { Tip } from "@/components/viz";
import { cn } from "@/lib/utils";
import type { DasborData } from "./jenis";

/** One finding: the statement, its quote on hover, and where it came from. */
export function KartuTemuan({ t, onIndikator, onOpd }: { t: DasborData["temuan"][number]; onIndikator?: () => void; onOpd?: () => void }) {
  const meta = "shrink-0 whitespace-nowrap rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-muted-foreground";
  return (
    <li className="py-2.5">
      <Tip className="block" isi={t.kutipan ? <p className="italic">“{t.kutipan}”</p> : null}>
        <p className="line-clamp-2 text-[13px] leading-5">{t.pernyataan}</p>
      </Tip>
      <p className="mt-1 flex min-w-0 items-center gap-1.5 text-[11px] text-muted-foreground">
        {onIndikator ? (
          <button type="button" onClick={onIndikator} className={cn(meta, "hover:text-foreground")}>
            Ind. {t.indikator}
          </button>
        ) : (
          <span className={meta}>Ind. {t.indikator}</span>
        )}
        <span className={meta}>Tk. {t.tingkat}</span>
        <Tip className="min-w-0" isi={t.nama}>
          {onOpd ? (
            <button type="button" onClick={onOpd} className="truncate hover:text-foreground">
              {t.opd}
            </button>
          ) : (
            <span className="truncate">{t.opd}</span>
          )}
        </Tip>
      </p>
    </li>
  );
}
