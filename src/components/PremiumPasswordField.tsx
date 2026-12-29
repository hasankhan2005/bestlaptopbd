import { useId, useMemo, useState } from 'react';
import { Check, Eye, EyeOff } from 'lucide-react';
import { evaluatePasswordStrength } from '../utils/passwordStrength';

interface PremiumPasswordFieldProps {
  value: string;
  onChange: (value: string) => void;
  label?: string;
  placeholder?: string;
  required?: boolean;
  autoComplete?: string;
  showStrengthMeter?: boolean;
  disabled?: boolean;
  name?: string;
  onFocus?: () => void;
  errorText?: string;
}

export function PremiumPasswordField({
  value,
  onChange,
  label = 'Password',
  placeholder = '••••••••••••',
  required = false,
  autoComplete,
  showStrengthMeter = true,
  disabled = false,
  name,
  onFocus,
  errorText,
}: PremiumPasswordFieldProps) {
  const inputId = useId();
  const [visible, setVisible] = useState(false);

  const strength = useMemo(() => evaluatePasswordStrength(value), [value]);

  const isEmpty = value.length === 0;
  const hasError = Boolean(errorText);

  const borderColorClass = hasError
    ? 'border-red-500 focus-within:border-red-600'
    : isEmpty
    ? 'border-slate-300 focus-within:border-[#3749BB]'
    : strength.level === 'Strong'
    ? 'border-emerald-500 focus-within:border-emerald-600'
    : strength.level === 'Medium'
    ? 'border-amber-500 focus-within:border-amber-600'
    : 'border-red-500 focus-within:border-red-600';

  const notchLabelColorClass = hasError
    ? 'text-red-600'
    : isEmpty
    ? 'text-slate-600'
    : strength.level === 'Strong'
    ? 'text-emerald-600'
    : strength.level === 'Medium'
    ? 'text-amber-600'
    : 'text-red-600';

  const strengthTextColorClass =
    strength.level === 'Strong'
      ? 'text-emerald-600'
      : strength.level === 'Medium'
      ? 'text-amber-600'
      : strength.level === 'Weak'
      ? 'text-red-600'
      : 'text-slate-400';

  const barColorClass =
    strength.level === 'Strong'
      ? 'bg-emerald-500'
      : strength.level === 'Medium'
      ? 'bg-amber-500'
      : 'bg-red-500';

  const barWidthPct = isEmpty ? 0 : Math.max(16, (strength.score / 5) * 100);

  const criteriaItems: { key: keyof typeof strength.checks; text: string }[] = [
    { key: 'minLength', text: '8 Chars' },
    { key: 'hasUpper', text: 'A-Z' },
    { key: 'hasLower', text: 'a-z' },
    { key: 'hasNumber', text: '123' },
    { key: 'hasSpecial', text: '@#$' },
  ];

  return (
    <div className="space-y-2.5">
      {/* Notched Floating-Label Border Box */}
      <div
        className={`relative rounded-xl border-2 bg-white transition-colors ${borderColorClass}`}
      >
        <label
          htmlFor={inputId}
          className={`absolute -top-2.5 left-3.5 px-1.5 bg-white text-xs font-semibold tracking-tight transition-colors select-none ${notchLabelColorClass}`}
        >
          {label}
          {required ? ' *' : ''}
        </label>

        <div className="flex items-center px-3.5 py-2.5">
          <input
            id={inputId}
            name={name}
            type={visible ? 'text' : 'password'}
            required={required}
            disabled={disabled}
            autoComplete={autoComplete}
            value={value}
            onFocus={onFocus}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            className="w-full bg-transparent text-sm sm:text-base text-slate-900 placeholder:text-slate-400 tracking-wide focus:outline-none disabled:opacity-60"
          />
          <button
            type="button"
            disabled={disabled}
            onClick={() => setVisible((v) => !v)}
            className="ml-2 p-1 text-slate-500 hover:text-slate-800 transition-colors cursor-pointer shrink-0"
            aria-label={visible ? 'Hide password' : 'Show password'}
          >
            {visible ? (
              <EyeOff className="w-5 h-5" />
            ) : (
              <Eye className="w-5 h-5" />
            )}
          </button>
        </div>
      </div>

      {showStrengthMeter && (
        <div className="space-y-2 px-0.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-slate-600">Password Strength</span>
            <span className={`font-bold ${strengthTextColorClass}`}>
              {strength.level === 'Empty' ? 'Required' : strength.level}
            </span>
          </div>

          {/* Progress Bar */}
          <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${barColorClass}`}
              style={{ width: `${barWidthPct}%` }}
            />
          </div>

          {/* 5 Criteria Checkmarks */}
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 pt-0.5">
            {criteriaItems.map((item) => {
              const passed = strength.checks[item.key];
              return (
                <div
                  key={item.key}
                  className={`inline-flex items-center gap-1 text-[11px] sm:text-xs font-medium transition-colors ${
                    passed ? 'text-emerald-600' : 'text-slate-400'
                  }`}
                >
                  <span
                    className={`w-3.5 h-3.5 rounded-full flex items-center justify-center transition-colors ${
                      passed
                        ? 'bg-emerald-500 text-white'
                        : 'bg-slate-200 text-slate-500'
                    }`}
                  >
                    <Check className="w-2.5 h-2.5 stroke-[3]" />
                  </span>
                  <span>{item.text}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {errorText && (
        <p className="text-xs text-red-600 font-medium">{errorText}</p>
      )}
    </div>
  );
}
