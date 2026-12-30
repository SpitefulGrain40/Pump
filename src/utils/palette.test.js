// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { PALETTE, fade } from './palette';

const css = readFileSync('src/styles/satis-tokens.css', 'utf8');
const kebab = (name) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

describe('palette', () => {
  it('matches the colours in satis-tokens.css', () => {
    for (const [name, hex] of Object.entries(PALETTE)) {
      expect(css).toContain(`--satis-${kebab(name)}: ${hex};`);
    }
  });
  it('fades a colour', () => {
    expect(fade('#88aa99', 0.1)).toBe('rgba(136,170,153,0.1)');
  });
});
