// Turns a failed AI request into words a person can act on, and the button that helps:
// 'retry', 'add-key' or 'check-key'.
const CONNECTION = { text: "Can't connect right now. Check your internet, then try again.", action: 'retry' };
const BAD_KEY = { text: "Your API key wasn't accepted. Check it in Settings.", action: 'check-key' };
const NO_CREDIT = { text: 'Your AI account has run out of credit. Top it up with your provider, then try again.', action: 'retry' };
const BUSY = { text: 'The AI service is busy. Wait a minute, then try again.', action: 'retry' };

export function explainError(error, fallback = 'Something went wrong. Please try again.') {
  const message = error?.message ?? '';
  const status = error?.status;
  // Browsers word a dropped connection differently: Chrome, Firefox, then Safari
  if (/failed to fetch|networkerror|load failed/i.test(message)) return CONNECTION;
  if (status === 402 || /credit/i.test(message)) return NO_CREDIT;
  if (status === 401 || status === 403) return BAD_KEY;
  if ([429, 502, 503, 529].includes(status)) return BUSY;
  return { text: fallback, action: 'retry' };
}

export const needsKey = (text) => ({ text, action: 'add-key' });

// An error that remembers the server's status code
export const httpError = (message, status) => Object.assign(new Error(message), { status });
