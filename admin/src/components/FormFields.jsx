import { useLayoutEffect, useRef } from "react";

// Các ô nhập dùng chung cho form admin, để class Tailwind không bị lặp lại khắp nơi

const inputClass =
  "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/30 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100";

const labelClass = "block text-sm font-medium text-slate-700 dark:text-slate-300";

function RequiredMark({ required }) {
  if (!required) {
    return null;
  }
  return <span className="text-rose-500"> *</span>;
}

export function FormSection({ title, children }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-6">
      <h2 className="mb-4 text-base font-semibold text-slate-800 dark:text-slate-100">
        {title}
      </h2>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {children}
      </div>
    </section>
  );
}

// ===== Ô nhập tiền =====
// Gõ tới đâu tự tách nhóm 3 số tới đó: 1000 → 1.000, 10500000 → 10.500.000 (dễ đọc, khỏi đếm số 0).
// Giá trị lưu trong form vẫn chỉ là dãy chữ số ("10500000"), nên server không cần sửa gì.

// Tối đa 12 chữ số (nghìn tỷ) để không gõ nhầm ra số khổng lồ
const MAX_MONEY_DIGITS = 12;

// "10500000" → "10.500.000"
function formatMoneyInput(digits) {
  if (!digits) {
    return "";
  }
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

// Bỏ mọi ký tự không phải chữ số: "10.500.000" → "10500000"
function onlyDigits(text) {
  return text.replace(/\D/g, "");
}

// Ô nhập tiền trơn (không nhãn). onValueChange(chuỗi chữ số) được gọi mỗi lần gõ.
export function MoneyInput({ value, onValueChange, name, required, placeholder, ariaLabel, className }) {
  const inputRef = useRef(null);
  // Vị trí con trỏ tính theo "đứng sau bao nhiêu chữ số", để chèn dấu chấm xong con trỏ không bị nhảy
  const caretDigitsRef = useRef(null);

  let digits = "";
  if (value !== undefined && value !== null) {
    digits = onlyDigits(String(value));
  }

  function handleChange(event) {
    const input = event.target;
    const textBeforeCaret = input.value.slice(0, input.selectionStart);
    caretDigitsRef.current = onlyDigits(textBeforeCaret).length;

    // Chỉ giữ chữ số, bỏ số 0 thừa ở đầu ("0050" → "50")
    let newDigits = onlyDigits(input.value).replace(/^0+(?=\d)/, "");
    if (newDigits.length > MAX_MONEY_DIGITS) {
      newDigits = newDigits.slice(0, MAX_MONEY_DIGITS);
    }
    onValueChange(newDigits);
  }

  // Sau khi hiện số mới (đã có dấu chấm), đặt lại con trỏ đúng sau chữ số vừa gõ
  useLayoutEffect(() => {
    const wanted = caretDigitsRef.current;
    const input = inputRef.current;
    if (wanted === null || !input || document.activeElement !== input) {
      return;
    }
    const text = input.value;
    let digitCount = 0;
    let position = 0;
    while (position < text.length && digitCount < wanted) {
      if (text[position] >= "0" && text[position] <= "9") {
        digitCount = digitCount + 1;
      }
      position = position + 1;
    }
    input.setSelectionRange(position, position);
    caretDigitsRef.current = null;
  });

  return (
    <span className="relative block">
      <input
        ref={inputRef}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        name={name}
        value={formatMoneyInput(digits)}
        onChange={handleChange}
        required={required}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className={className + " pr-8"}
      />
      {/* Đơn vị nằm trong ô, bên phải */}
      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate-400 dark:text-slate-500">
        ₫
      </span>
    </span>
  );
}

// Ô nhập tiền có nhãn, dùng như TextField. onChange nhận { target: { name, value } } giống ô thường,
// nên các form dùng chung được hàm handleChange sẵn có.
export function MoneyField({ label, name, value, onChange, required, placeholder, hint }) {
  function handleValueChange(digits) {
    onChange({ target: { name: name, value: digits, type: "text" } });
  }

  let hintText = null;
  if (hint) {
    hintText = (
      <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">
        {hint}
      </span>
    );
  }

  return (
    <label className={labelClass}>
      {label}
      <RequiredMark required={required} />
      <span className="mt-1 block">
        <MoneyInput
          name={name}
          value={value}
          onValueChange={handleValueChange}
          required={required}
          placeholder={placeholder}
          className={inputClass.replace("mt-1 ", "")}
        />
      </span>
      {hintText}
    </label>
  );
}

export function TextField({
  label,
  name,
  value,
  onChange,
  type,
  required,
  placeholder,
  hint,
  step,
  min,
}) {
  let inputType = "text";
  if (type) {
    inputType = type;
  }

  let hintText = null;
  if (hint) {
    hintText = (
      <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">
        {hint}
      </span>
    );
  }

  return (
    <label className={labelClass}>
      {label}
      <RequiredMark required={required} />
      <input
        type={inputType}
        name={name}
        value={value}
        onChange={onChange}
        required={required}
        placeholder={placeholder}
        step={step}
        min={min}
        className={inputClass}
      />
      {hintText}
    </label>
  );
}

export function TextAreaField({ label, name, value, onChange, rows }) {
  let rowCount = 4;
  if (rows) {
    rowCount = rows;
  }

  return (
    <label className={labelClass + " sm:col-span-2 lg:col-span-3"}>
      {label}
      <textarea
        name={name}
        value={value}
        onChange={onChange}
        rows={rowCount}
        className={inputClass}
      />
    </label>
  );
}

// options: mảng { value, label }
export function SelectField({ label, name, value, onChange, options, required }) {
  return (
    <label className={labelClass}>
      {label}
      <RequiredMark required={required} />
      <select
        name={name}
        value={value}
        onChange={onChange}
        required={required}
        className={inputClass}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function CheckboxField({ label, name, checked, onChange }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
      <input
        type="checkbox"
        name={name}
        checked={checked}
        onChange={onChange}
        className="h-4 w-4 accent-emerald-600"
      />
      {label}
    </label>
  );
}

// Thanh nút Lưu / Huỷ ở cuối form, dính đáy màn hình để form dài vẫn bấm được ngay
export function FormActions({ saving, saveLabel, savingLabel, cancelLabel, onCancel }) {
  let buttonText = saveLabel;
  if (saving) {
    buttonText = savingLabel;
  }

  return (
    <div className="sticky bottom-0 -mx-4 flex justify-end gap-2 border-t border-slate-200 bg-stone-50/95 px-4 py-3 backdrop-blur dark:border-slate-800 dark:bg-slate-950/95 sm:mx-0 sm:rounded-xl sm:border">
      <button
        type="button"
        onClick={onCancel}
        className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
      >
        {cancelLabel}
      </button>
      <button
        type="submit"
        disabled={saving}
        className="rounded-lg bg-emerald-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {buttonText}
      </button>
    </div>
  );
}

// Hộp báo lỗi màu đỏ, message rỗng thì không hiện gì
export function ErrorMessage({ message }) {
  if (!message) {
    return null;
  }
  return (
    <p
      role="alert"
      className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
    >
      {message}
    </p>
  );
}
