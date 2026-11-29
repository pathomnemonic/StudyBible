import { describe, expect, it } from 'vitest';
import { questionTerms } from '../src/study/ask';

describe('asking the Catechism', () => {
  it('keeps -ss words whole so their look-alike words are found ("confess", not "confes")', () => {
    expect(questionTerms('Why do Catholics confess to a priest?')).toEqual(['confess', 'priest']);
    expect(questionTerms('What is a pass?')).toContain('pass');
    expect(questionTerms('What do priests do?')).toContain('priest');
  });
});
