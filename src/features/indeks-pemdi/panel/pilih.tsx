
import * as React from "react";
import { Check, ChevronDown, X } from "lucide-react";
import { cn } from "@/lib/utils";

/** A dropdown filter pill. */
export function Pilih({ label, value, options, onChange, search }: { label: string; value: string; options: { value: string; label: string; hint?: string }[]; onChange: (v: string) => void; search?: boolean }) {
  const [open, setOpen] = React.useState(false);
  const [q, setQ] = React.useState("");
  const ref = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  const current = options.find((o) => o.value === value);
  const shown = options.filter((o) => !q || o.label.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className={cn(
          "inline-flex max-w-64 items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition-colors",
          value ? "border-primary/30 bg-primary/10 text-foreground" : "border-dashed border-border text-muted-foreground hover:bg-muted",
        )}
      >
        <span className="font-medium">{label}</span>
        {current && value ? <span className="truncate opacity-80">= {current.label}</span> : null}
        <ChevronDown className="size-3 shrink-0" />
      </button>
      {value ? (
        <button type="button" aria-label={`Hapus filter ${label}`} onClick={() => onChange("")} className="absolute -right-1 -top-1 grid size-4 place-items-center rounded-full border border-border bg-card text-muted-foreground hover:text-foreground">
          <X className="size-2.5" />
        </button>
      ) : null}
      {open ? (
        <div className="absolute left-0 top-full z-30 mt-1 w-72 rounded-lg border border-border bg-card p-1 shadow-xl">
          {search ? (
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari…" className="mb-1 h-8 w-full rounded-md border border-input bg-muted/40 px-2 text-sm outline-none focus:border-ring" />
          ) : null}
          <ul className="max-h-72 overflow-y-auto">
            {shown.map((o) => (
              <li key={o.value}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(o.value === value ? "" : o.value);
                    setOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted"
                >
                  <Check className={cn("size-3.5 shrink-0", o.value === value ? "opacity-100" : "opacity-0")} />
                  <span className="min-w-0 flex-1 truncate">{o.label}</span>
                  {o.hint ? <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{o.hint}</span> : null}
                </button>
              </li>
            ))}
            {shown.length === 0 ? <li className="px-2 py-3 text-center text-xs text-muted-foreground">Tidak ada.</li> : null}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
