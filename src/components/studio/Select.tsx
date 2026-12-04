"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { Check, ChevronDown } from "lucide-react";

export interface SelectOption {
  value: string;
  label: string;
  hint?: string;
}

/**
 * A listbox-style select that matches the editor's theme. Native <select> menus are drawn by the
 * OS (on Windows: square corners and a bright system highlight), which clashes with the dark UI.
 */
export function Select({
  value,
  options,
  onChange,
  labelledBy,
}: {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  labelledBy?: string;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [dropUp, setDropUp] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const selectedIndex = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  const selected = options.find((o) => o.value === value);

  const show = () => {
    setActive(selectedIndex);
    setOpen(true);
  };
  const close = (refocus = true) => {
    setOpen(false);
    if (refocus) buttonRef.current?.focus();
  };
  const choose = (i: number) => {
    onChange(options[i].value);
    close();
  };

  // Open upward when there isn't room below (e.g. fields near the bottom of the inspector).
  useLayoutEffect(() => {
    if (!open || !rootRef.current || !listRef.current) return;
    const r = rootRef.current.getBoundingClientRect();
    const h = listRef.current.offsetHeight;
    setDropUp(r.bottom + h + 8 > window.innerHeight && r.top - h - 8 > 0);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    listRef.current?.focus();
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) close(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  useEffect(() => {
    if (open) listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  const onButtonKey = (e: KeyboardEvent) => {
    if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
      e.preventDefault();
      show();
    }
  };

  const onListKey = (e: KeyboardEvent) => {
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        setActive((i) => Math.min(options.length - 1, i + 1));
        break;
      case "ArrowUp":
        e.preventDefault();
        setActive((i) => Math.max(0, i - 1));
        break;
      case "Home":
        e.preventDefault();
        setActive(0);
        break;
      case "End":
        e.preventDefault();
        setActive(options.length - 1);
        break;
      case "Enter":
      case " ":
        e.preventDefault();
        choose(active);
        break;
      case "Escape":
        // Keep Escape from also clearing the canvas selection.
        e.preventDefault();
        e.stopPropagation();
        close();
        break;
      case "Tab":
        close(false);
        break;
      default: {
        // Type-ahead: jump to the next option starting with the typed letter.
        if (e.key.length !== 1) return;
        const k = e.key.toLowerCase();
        const n = options.length;
        for (let step = 1; step <= n; step++) {
          const i = (active + step) % n;
          if (options[i].label.toLowerCase().startsWith(k)) {
            setActive(i);
            break;
          }
        }
      }
    }
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-labelledby={labelledBy}
        onClick={() => (open ? close() : show())}
        onKeyDown={onButtonKey}
        className={`flex h-9 w-full items-center gap-2 rounded-lg border bg-panel-2 px-3 text-left text-[13px] text-text outline-none transition-colors ${
          open ? "border-line-strong bg-panel-3" : "border-line hover:border-line-strong"
        } focus-visible:border-[color-mix(in_oklab,var(--kind-ai)_60%,var(--line-strong))]`}
      >
        <span className="min-w-0 flex-1 truncate">{selected?.label ?? value}</span>
        <ChevronDown
          size={14}
          className={`shrink-0 text-faint transition-transform duration-150 ${open ? "rotate-180 text-muted" : ""}`}
        />
      </button>

      {open && (
        <ul
          ref={listRef}
          id={`${id}-list`}
          role="listbox"
          tabIndex={-1}
          aria-labelledby={labelledBy}
          aria-activedescendant={`${id}-opt-${active}`}
          onKeyDown={onListKey}
          className={`fade-up absolute inset-x-0 z-40 max-h-[280px] overflow-y-auto rounded-xl border border-line-strong bg-panel-2 p-1 shadow-[0_16px_40px_-12px_rgb(0_0_0/0.85)] outline-none ${
            dropUp ? "bottom-full mb-1.5" : "top-full mt-1.5"
          }`}
        >
          {options.map((o, i) => {
            const isSelected = o.value === value;
            return (
              <li
                key={o.value}
                id={`${id}-opt-${i}`}
                data-index={i}
                role="option"
                aria-selected={isSelected}
                onPointerMove={() => setActive(i)}
                onClick={() => choose(i)}
                className={`flex cursor-pointer items-start gap-2 rounded-lg px-2.5 py-2 text-[13px] ${
                  i === active ? "bg-panel-3" : ""
                }`}
              >
                <span className="min-w-0 flex-1">
                  <span className={`block leading-5 ${isSelected ? "text-text" : "text-muted"} ${i === active ? "text-text" : ""}`}>
                    {o.label}
                  </span>
                  {o.hint && <span className="block text-[11.5px] leading-4 text-faint">{o.hint}</span>}
                </span>
                <Check size={14} className={`mt-[3px] shrink-0 text-text ${isSelected ? "" : "invisible"}`} />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
