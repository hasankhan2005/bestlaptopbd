const QA_SUBMISSIONS_KEY = 'best_laptop_bd_qa_submissions_v1';
const COOLDOWN_MS = 45 * 1000;
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 3;
const DUPLICATE_WINDOW_MS = 24 * 60 * 60 * 1000;
const MIN_FORM_OPEN_MS = 2500;

interface StoredSubmission {
  at: number;
  productId: string;
  normalized: string;
}

export interface MathChallenge {
  a: number;
  b: number;
  answer: number;
}

export function createMathChallenge(): MathChallenge {
  const a = Math.floor(Math.random() * 8) + 2; // 2..9
  const b = Math.floor(Math.random() * 8) + 1; // 1..8
  return { a, b, answer: a + b };
}

function readRecentSubmissions(): StoredSubmission[] {
  try {
    const raw = localStorage.getItem(QA_SUBMISSIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const cutoff = Date.now() - DUPLICATE_WINDOW_MS;
    return parsed.filter(
      (item): item is StoredSubmission =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as StoredSubmission).at === 'number' &&
        (item as StoredSubmission).at >= cutoff &&
        typeof (item as StoredSubmission).productId === 'string' &&
        typeof (item as StoredSubmission).normalized === 'string'
    );
  } catch {
    return [];
  }
}

export function validateQuestionSubmission(params: {
  author: string;
  question: string;
  honeypot: string;
  formOpenedAt: number;
  mathExpected: number;
  mathInput: string;
  productId: string;
}): { ok: true } | { ok: false; error: string } {
  if (params.honeypot.trim().length > 0) {
    return { ok: false, error: 'Unable to submit your question right now.' };
  }

  if (Date.now() - params.formOpenedAt < MIN_FORM_OPEN_MS) {
    return {
      ok: false,
      error: 'Please take a moment before submitting your question.',
    };
  }

  const author = params.author.trim();
  if (author.length < 2) {
    return { ok: false, error: 'Please enter your name (at least 2 characters).' };
  }
  if (author.length > 120) {
    return { ok: false, error: 'Name must be 120 characters or fewer.' };
  }

  const question = params.question.trim();
  if (question.length < 10) {
    return {
      ok: false,
      error: 'Please write a clearer question (at least 10 characters).',
    };
  }
  if (question.length > 600) {
    return { ok: false, error: 'Question must be 600 characters or fewer.' };
  }

  if (/(https?:\/\/|www\.)/i.test(question)) {
    return { ok: false, error: 'Website links are not allowed inside questions.' };
  }

  if (/(.)\1{6,}/.test(question)) {
    return {
      ok: false,
      error: 'Please avoid repeating the same character many times.',
    };
  }

  const parsedMath = Number(params.mathInput.trim());
  if (!Number.isFinite(parsedMath) || parsedMath !== params.mathExpected) {
    return {
      ok: false,
      error: 'Incorrect math verification answer. Please try again.',
    };
  }

  const now = Date.now();
  const recent = readRecentSubmissions();
  const latest = recent[0];
  if (latest && now - latest.at < COOLDOWN_MS) {
    const waitSec = Math.ceil((COOLDOWN_MS - (now - latest.at)) / 1000);
    return {
      ok: false,
      error: `Please wait ${waitSec}s before asking another question.`,
    };
  }

  const inWindow = recent.filter((entry) => now - entry.at < WINDOW_MS);
  if (inWindow.length >= MAX_PER_WINDOW) {
    return {
      ok: false,
      error: 'Too many questions submitted recently. Please wait a few minutes.',
    };
  }

  const normalized = question.toLowerCase().replace(/\s+/g, ' ');
  const isDuplicate = recent.some(
    (entry) => entry.productId === params.productId && entry.normalized === normalized
  );
  if (isDuplicate) {
    return {
      ok: false,
      error: 'You have already asked this question for this product.',
    };
  }

  return { ok: true };
}

export function recordQuestionSubmission(productId: string, question: string): void {
  try {
    const normalized = question.trim().toLowerCase().replace(/\s+/g, ' ');
    const recent = readRecentSubmissions();
    const next: StoredSubmission[] = [
      { at: Date.now(), productId, normalized },
      ...recent,
    ].slice(0, 20);
    localStorage.setItem(QA_SUBMISSIONS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}
