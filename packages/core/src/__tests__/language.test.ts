import { describe, expect, it } from '@jest/globals';
import { languageInstruction } from '../llm/review.js';

describe('languageInstruction', () => {
  it('maps common codes', () => {
    expect(languageInstruction('ru')).toMatch(/Russian/);
    expect(languageInstruction('en')).toMatch(/English/);
    expect(languageInstruction('de')).toMatch(/German/);
  });

  it('passes through free-form names', () => {
    expect(languageInstruction('Italiano')).toMatch(/Italiano/);
  });
});
