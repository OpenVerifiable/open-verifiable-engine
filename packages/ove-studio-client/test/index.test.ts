import { describe, expect, it } from 'vitest';
import { addNumbers } from '../src/index';

describe('addNumbers', () => {
  it('adds two positive numbers', () => {
    expect(addNumbers(2, 3)).toBe(5);
  });

  it('handles negatives', () => {
    expect(addNumbers(-2, 3)).toBe(1);
    expect(addNumbers(-2, -3)).toBe(-5);
  });
});


