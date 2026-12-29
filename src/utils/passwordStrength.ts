export interface PasswordStrengthChecks {
  minLength: boolean;
  hasUpper: boolean;
  hasLower: boolean;
  hasNumber: boolean;
  hasSpecial: boolean;
}

export type PasswordStrengthLevel = 'Empty' | 'Weak' | 'Medium' | 'Strong';

export interface PasswordStrengthResult {
  checks: PasswordStrengthChecks;
  score: number;
  level: PasswordStrengthLevel;
  isStrong: boolean;
}

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const checks: PasswordStrengthChecks = {
    minLength: password.length >= 8,
    hasUpper: /[A-Z]/.test(password),
    hasLower: /[a-z]/.test(password),
    hasNumber: /[0-9]/.test(password),
    hasSpecial: /[^A-Za-z0-9]/.test(password),
  };

  const score = Object.values(checks).filter(Boolean).length;

  let level: PasswordStrengthLevel = 'Empty';
  if (password.length === 0) {
    level = 'Empty';
  } else if (score === 5) {
    level = 'Strong';
  } else if (score >= 3) {
    level = 'Medium';
  } else {
    level = 'Weak';
  }

  return {
    checks,
    score,
    level,
    isStrong: score === 5,
  };
}
