// Shared pieces of the phone screens, on even-toolkit tokens (bg, surface, text, text-dim, accent).
// The retro touch stays small: section headers are monospace, uppercase and prefixed with `>`
// (the prompt is decorative, so screen readers read only the label). Accessibility: one h1 per
// screen, labelled switches and radios, announced status text, dialogs with role="dialog".
import { Button, ConfirmDialog, Toggle } from 'even-toolkit/web';
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

export function ScreenTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="mt-4 mb-1">
      <h1 tabIndex={-1} className="text-[24px] tracking-[-0.72px] font-normal outline-none">
        {title}
      </h1>
      {subtitle && <p className="text-[13px] tracking-[-0.13px] text-text-dim mt-0.5">{subtitle}</p>}
    </div>
  );
}

/** `> LABEL` section header (h2). The accessible name is the label alone. */
export function SectionTitle({ children, id }: { children: ReactNode; id?: string }) {
  return (
    <h2 id={id} className="mt-6 mb-2 font-mono text-[13px] uppercase tracking-[0.08em] text-text-dim">
      <span aria-hidden="true">{'> '}</span>
      {children}
    </h2>
  );
}

/** Polite live region (result of an action). */
export function Status({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <p role="status" aria-live="polite" className={`text-[13px] tracking-[-0.13px] text-text-dim ${className}`}>
      {children}
    </p>
  );
}

/** Grouped rows on a surface, separated by hairlines (even-toolkit settings-group look). */
export function Group({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`flex flex-col gap-px overflow-hidden rounded-[6px] bg-border ${className}`}>{children}</div>;
}

/**
 * A labelled switch: the even-toolkit Toggle is a <button role="switch" aria-checked>; wrapping it
 * in a <label> gives it the visible label as its accessible name. The hint stays outside the label
 * (so the name stays short) and becomes the switch's description: the Toggle forwards no extra
 * props, so its button gets aria-describedby from here.
 */
export function SwitchRow({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (on: boolean) => void }) {
  const hintId = useId();
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const button = row.current?.querySelector('[role="switch"]');
    if (!button) return;
    if (hint) button.setAttribute('aria-describedby', hintId);
    else button.removeAttribute('aria-describedby');
  }, [hint, hintId]);
  return (
    <div ref={row} className="bg-surface px-4 py-3">
      <label className="flex items-center gap-3 cursor-pointer min-h-9">
        <span className="flex-1 min-w-0 text-[15px] tracking-[-0.15px] text-text">{label}</span>
        <Toggle checked={checked} onChange={onChange} />
      </label>
      {hint && (
        <p id={hintId} className="text-[13px] tracking-[-0.13px] text-text-dim mt-1">
          {hint}
        </p>
      )}
    </div>
  );
}

/**
 * Segmented control (even-toolkit SegmentedControl look) as an ARIA radio group: its buttons carry
 * the checked state, roving tabindex, and Arrow keys / Home / End move selection and focus.
 */
export function RadioRow<T extends string | number>({
  label,
  options,
  value,
  onChange,
  testId,
}: {
  label: string;
  options: ReadonlyArray<{ value: T; label: string }>;
  value: T | undefined;
  onChange: (value: T) => void;
  testId?: string;
}) {
  const checkedIndex = options.findIndex((o) => o.value === value);
  const focusIndex = checkedIndex < 0 ? 0 : checkedIndex;
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const n = options.length;
    let next: number;
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        next = (focusIndex + 1) % n;
        break;
      case 'ArrowLeft':
      case 'ArrowUp':
        next = (focusIndex - 1 + n) % n;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = n - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    onChange(options[next].value);
    event.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')[next]?.focus();
  };
  return (
    <div
      role="radiogroup"
      aria-label={label}
      data-testid={testId}
      onKeyDown={onKeyDown}
      className="flex w-full items-stretch rounded-[6px] bg-surface-lighter p-0.5 min-h-9"
    >
      {options.map((option, i) => {
        const checked = i === checkedIndex;
        return (
          <button
            key={String(option.value)}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={i === focusIndex ? 0 : -1}
            onClick={() => onChange(option.value)}
            className={`flex-1 flex items-center justify-center rounded-[4px] px-3 py-1 text-[15px] tracking-[-0.15px] cursor-pointer transition-all ${
              checked ? 'bg-surface text-text shadow-[0_1px_3px_rgba(0,0,0,0.12),0_1px_2px_rgba(0,0,0,0.06)]' : 'text-text-dim hover:text-text'
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/** Label / value rows as a description list. Values are tabular monospace numbers. */
export function DataList({ rows, label }: { rows: ReadonlyArray<{ key: string; label: string; value: ReactNode }>; label?: string }) {
  return (
    <dl aria-label={label} className="flex flex-col gap-px overflow-hidden rounded-[6px] bg-border">
      {rows.map((row) => (
        <div key={row.key} className="flex items-center justify-between gap-3 bg-surface px-4 py-2.5" data-testid={`row-${row.key}`}>
          <dt className="text-[15px] tracking-[-0.15px] text-text">{row.label}</dt>
          <dd className="font-mono text-[15px] tabular-nums text-text">{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * A button that asks first (even-toolkit ConfirmDialog). The dialog gets role="dialog", its title
 * as name and its body as description; focus moves into it on open, Tab / Shift+Tab stay on its
 * two buttons while it is open, and focus returns to the trigger on close. The trigger and the
 * dialog share one wrapper, so a flex parent spaces each ConfirmAction once.
 */
export function ConfirmAction({
  label,
  title,
  description,
  confirmLabel,
  cancelLabel,
  onConfirm,
  testId,
}: {
  label: string;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  testId?: string;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const focused = useRef(false);
  const retried = useRef(false);
  const [, rerender] = useState(0);
  const descriptionId = useId();
  // Runs after every render. The toolkit dialog mounts its buttons one render after `open`, so
  // the first pass asks for one more render (batched with the dialog's own update).
  useEffect(() => {
    // The toolkit renders the body as a <p> without an id; give it one for aria-describedby.
    const body = open ? dialog.current?.querySelector('p') : null;
    if (body && body.id !== descriptionId) body.id = descriptionId;
    if (open && !focused.current) {
      const first = dialog.current?.querySelector<HTMLButtonElement>('button');
      if (first) {
        first.focus();
        focused.current = true;
      } else if (!retried.current) {
        retried.current = true;
        rerender((x) => x + 1);
      }
    } else if (!open && (focused.current || retried.current)) {
      if (focused.current) trigger.current?.focus();
      focused.current = false;
      retried.current = false;
    }
  });
  // Focus trap: the toolkit dialog does not keep Tab inside, so the page behind (tab bar,
  // settings) would be reachable under the overlay.
  const trapTab = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!open || event.key !== 'Tab') return;
    const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button'));
    const first = buttons[0];
    const last = buttons[buttons.length - 1];
    if (!first || !last) return;
    const active = document.activeElement;
    if (event.shiftKey && active === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  };
  return (
    <div>
      <Button ref={trigger} variant="danger" className="w-full" onClick={() => setOpen(true)} data-testid={testId}>
        {label}
      </Button>
      <div
        ref={dialog}
        onKeyDown={trapTab}
        {...(open ? { role: 'dialog', 'aria-modal': true, 'aria-label': title, 'aria-describedby': descriptionId } : {})}
      >
        <ConfirmDialog
          open={open}
          onClose={() => setOpen(false)}
          onConfirm={onConfirm}
          title={title}
          description={description}
          confirmLabel={confirmLabel}
          cancelLabel={cancelLabel}
          variant="danger"
        />
      </div>
    </div>
  );
}
