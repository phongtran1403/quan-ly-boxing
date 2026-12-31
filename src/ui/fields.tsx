import { useId, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { formatMoney, parseMoney } from '../domain/money';
import { hasMarks } from '../domain/text';

interface FieldProps {
  label: string;
  hint?: ReactNode;
  children(id: string): ReactNode;
}

export function Field({ label, hint, children }: FieldProps) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children(id)}
      {hint && <p className="hint">{hint}</p>}
    </div>
  );
}

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'id'>;

interface TextFieldProps extends InputProps {
  label: string;
  hint?: ReactNode;
  value: string;
  onChange(value: string): void;
}

export function TextField({ label, hint, value, onChange, ...input }: TextFieldProps) {
  return (
    <Field label={label} hint={hint}>
      {(id) => (
        <input
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          {...input}
        />
      )}
    </Field>
  );
}

/** Ô cho email và mật khẩu, những thứ không được có dấu. */
export function PlainField({ value, hint, ...field }: TextFieldProps) {
  const warning = hasMarks(value) && (
    <strong className="warning" role="alert">
      Đang có chữ bị thêm dấu, hãy sửa lại.
    </strong>
  );
  return <TextField value={value} hint={warning || hint} {...field} />;
}

export function TextArea({
  label,
  value,
  onChange,
  hint,
  rows = 2,
}: {
  label: string;
  value: string;
  onChange(value: string): void;
  hint?: ReactNode;
  rows?: number;
}) {
  return (
    <Field label={label} hint={hint}>
      {(id) => (
        <textarea
          id={id}
          rows={rows}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </Field>
  );
}

export function DateField({
  label,
  value,
  onChange,
  hint,
  required,
}: {
  label: string;
  value: string | null;
  onChange(value: string | null): void;
  hint?: ReactNode;
  required?: boolean;
}) {
  return (
    <Field label={label} hint={hint}>
      {(id) => (
        <input
          id={id}
          type="date"
          required={required}
          value={value ?? ''}
          onChange={(event) => onChange(event.target.value || null)}
        />
      )}
    </Field>
  );
}

interface NumberFieldProps {
  label: string;
  value: number | null;
  onChange(value: number | null): void;
  hint?: ReactNode;
  suffix?: string;
  placeholder?: string;
  max?: number;
}

function parseDecimal(text: string): number | null {
  const cleaned = text.replace(',', '.').replace(/[^\d.]/g, '');
  const value = Number(cleaned);
  return cleaned && Number.isFinite(value) ? value : null;
}

/** Ô số không âm, nhận cả dấu phẩy thập phân kiểu Việt Nam ("22,5"). */
export function NumberField({
  label,
  value,
  onChange,
  hint,
  suffix,
  placeholder,
  max,
}: NumberFieldProps) {
  // Giữ nguyên chữ đang gõ ("22,") cho tới khi giá trị bị đổi từ nơi khác.
  const [typed, setTyped] = useState<string | null>(null);
  const shown =
    typed !== null && (parseDecimal(typed) ?? 0) === (value ?? 0)
      ? typed
      : value === null
        ? ''
        : String(value).replace('.', ',');
  return (
    <Field label={label} hint={hint}>
      {(id) => (
        <div className="input-suffix">
          <input
            id={id}
            inputMode="decimal"
            autoComplete="off"
            placeholder={placeholder}
            value={shown}
            onChange={(event) => {
              const parsed = parseDecimal(event.target.value);
              const next = parsed !== null && max !== undefined ? Math.min(parsed, max) : parsed;
              setTyped(event.target.value);
              onChange(next);
            }}
          />
          {suffix && <span aria-hidden>{suffix}</span>}
        </div>
      )}
    </Field>
  );
}

/** Ô tiền, tự chấm phần nghìn khi gõ. */
export function MoneyField({
  label,
  value,
  onChange,
  hint,
}: {
  label: string;
  value: number | null;
  onChange(value: number | null): void;
  hint?: ReactNode;
}) {
  return (
    <Field label={label} hint={hint}>
      {(id) => (
        <div className="input-suffix">
          <input
            id={id}
            inputMode="numeric"
            autoComplete="off"
            placeholder="0"
            value={value === null ? '' : formatMoney(Math.abs(value)).replace(/\s*đ$/, '')}
            onChange={(event) => onChange(parseMoney(event.target.value.replace(/^\s*-/, '')))}
          />
          <span aria-hidden>đ</span>
        </div>
      )}
    </Field>
  );
}

export function Toggle({
  label,
  hint,
  checked,
  onChange,
  disabled = false,
}: {
  label: string;
  hint?: ReactNode;
  checked: boolean;
  onChange(checked: boolean): void;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="toggle">
      <label htmlFor={id}>
        {label}
        {hint && <span className="hint">{hint}</span>}
      </label>
      <input
        id={id}
        type="checkbox"
        role="switch"
        disabled={disabled}
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
    </div>
  );
}

export function Chips<T extends string | number>({
  label,
  options,
  selected,
  onSelect,
  even = false,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  selected: readonly T[];
  onSelect(value: T): void;
  /** Dàn đều các lựa chọn trên một hàng. */
  even?: boolean;
}) {
  return (
    <div className={even ? 'chips even' : 'chips'} role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className="chip"
          aria-pressed={selected.includes(option.value)}
          onClick={() => onSelect(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
