import { ChevronDown } from 'lucide-react';
import { useState, type ReactNode } from 'react';

interface InspectorSectionProps {
  title: string;
  meta?: string;
  defaultOpen?: boolean;
  icon?: ReactNode;
  children: ReactNode;
}

export function InspectorSection({
  title,
  meta,
  defaultOpen = true,
  icon,
  children,
}: InspectorSectionProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <section className="border-b border-white/[0.07] last:border-b-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full py-3.5 px-5 flex items-center justify-between gap-3 text-left hover:bg-white/[0.02] transition-colors cursor-pointer focus-visible:outline-none focus-visible:bg-white/[0.04]"
      >
        <div className="flex items-center gap-2 min-w-0">
          {icon}
          <h3 className="font-display text-xs font-semibold text-zinc-200 truncate">{title}</h3>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          {meta && (
            <span className="font-mono text-[11px] text-zinc-400 tabular-nums whitespace-nowrap">
              {meta}
            </span>
          )}
          <ChevronDown
            className={`w-3.5 h-3.5 text-zinc-500 transition-transform duration-150 ${
              open ? 'rotate-180' : ''
            }`}
          />
        </div>
      </button>

      {open && <div className="px-5 pb-5 space-y-3.5">{children}</div>}
    </section>
  );
}
