import { describe, expect, it } from 'vitest';
import { explainError, httpError } from './aiErrors';

describe('explainError', () => {
  it.each(['Failed to fetch', 'NetworkError when attempting to fetch resource.', 'Load failed'])('explains a dropped connection: %s', (message) => {
    const { text, action } = explainError(new TypeError(message));
    expect(text).toMatch(/^Can't connect/);
    expect(action).toBe('retry');
  });

  it('sends a refused key to Settings', () => {
    expect(explainError(httpError('invalid x-api-key', 401)).action).toBe('check-key');
  });

  it('tells a busy service from an empty account', () => {
    expect(explainError(httpError('Overloaded', 529)).text).toMatch(/busy/);
    expect(explainError(httpError('Your credit balance is too low', 400)).text).toMatch(/credit/);
  });

  it('never shows the raw message', () => {
    expect(explainError(new Error('Unexpected token < in JSON'), "Coach couldn't reply.").text).toBe("Coach couldn't reply.");
  });
});
