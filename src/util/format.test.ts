import { describe, expect, it } from 'vitest';
import { truncate } from './format.js';

describe('truncate', () => {
  it('returns short strings unchanged', () => {
    expect(truncate('hello', 10)).toBe('hello');
  });

  it('returns strings exactly at the limit unchanged', () => {
    expect(truncate('12345', 5)).toBe('12345');
  });

  it('truncates long strings with an ellipsis, staying within the limit', () => {
    const result = truncate('123456789', 5);
    expect(result).toBe('1234…');
    expect(result.length).toBe(5);
  });
});
