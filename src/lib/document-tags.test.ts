import { describe, expect, it } from 'vitest';
import { MAX_TAGS, MAX_TAG_LENGTH, normalizeTags, parseTags } from './document-tags';

describe('normalizeTags', () => {
  it('splits, trims, lowercases and dedupes', () => {
    expect(normalizeTags(' Grants, NIH ,grants,,  Foreign   Component ')).toEqual(['grants', 'nih', 'foreign component']);
  });
  it('accepts arrays and ignores non-strings', () => {
    expect(normalizeTags(['SOP', 3, null, 'sop'])).toEqual(['sop']);
    expect(normalizeTags(undefined)).toEqual([]);
  });
  it('bounds the count and length', () => {
    expect(normalizeTags(Array.from({ length: 20 }, (_, i) => `t${i}`))).toHaveLength(MAX_TAGS);
    expect(normalizeTags('x'.repeat(100))[0]).toHaveLength(MAX_TAG_LENGTH);
  });
});

describe('parseTags', () => {
  it('reads stored JSON and tolerates bad data', () => {
    expect(parseTags('["grants","nih"]')).toEqual(['grants', 'nih']);
    expect(parseTags('not json')).toEqual([]);
    expect(parseTags(null)).toEqual([]);
  });
});
