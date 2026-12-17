import type { ReactNode } from "react";
import { Minus, Plus } from "lucide-react";
import { Ico } from "../../phone-ui.js";
import { bump, cleanNum } from "./logic.js";

/** A segmented level bar. Each fill is 0-1 for one segment. */
export function Segs({ fills, tone, thin }: { fills: number[]; tone?: "win" | "loss"; thin?: boolean }) {
  return (
    <span className={`mh-segs${tone ? ` ${tone}` : ""}${thin ? " thin" : ""}`} aria-hidden>
      {fills.map((f, i) => (
        <i key={i}>
          <b style={{ width: `${f * 100}%` }} />
        </i>
      ))}
    </span>
  );
}

/** − [typed number] + in one rounded field. Empty means 0. */
export function NumField({
  value,
  onChange,
  step,
  unit,
  label,
  decimals,
  max,
  len = 5,
  placeholder = "0",
}: {
  value: string;
  onChange: (v: string) => void;
  step: number;
  unit: ReactNode;
  label: string;
  decimals?: boolean;
  max: number;
  len?: number;
  placeholder?: string;
}) {
  const n = Number(value) || 0;
  return (
    <span className="mh-num" role="group" aria-label={label}>
      <button aria-label={`Less ${label}`} disabled={n <= 0} onClick={() => onChange(bump(value, -step, max))}>
        <Ico I={Minus} size={18} />
      </button>
      <label className="mh-num-v">
        <input
          className="m-num"
          inputMode={decimals ? "decimal" : "numeric"}
          value={value}
          placeholder={placeholder}
          aria-label={label}
          style={{ width: `${Math.max(1, (value || placeholder).length) + 0.2}ch` }}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => onChange(cleanNum(e.target.value, !!decimals, len))}
        />
        <span>{unit}</span>
      </label>
      <button aria-label={`More ${label}`} disabled={n >= max} onClick={() => onChange(bump(value, step, max))}>
        <Ico I={Plus} size={18} />
      </button>
    </span>
  );
}

/** An iOS switch on a full-width row. */
export function SwitchRow({
  on,
  onChange,
  disabled,
  children,
}: {
  on: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <label className={`mh-switchrow${disabled ? " off" : ""}`}>
      <span className="mh-switchtxt">{children}</span>
      <input
        type="checkbox"
        role="switch"
        className="mh-switch"
        checked={on}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
    </label>
  );
}
