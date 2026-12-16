import { describe, expect, it } from 'vitest';
import { parseCommand } from '../../src/platform/voice';

describe('voice commands', () => {
  it('parses Turkish commands', () => {
    expect(parseCommand('Başla')).toBe('start');
    expect(parseCommand('egzersizi başlat')).toBe('start');
    expect(parseCommand('DUR')).toBe('pause');
    expect(parseCommand('biraz bekle')).toBe('pause');
    expect(parseCommand('devam et')).toBe('resume');
    expect(parseCommand('bitir')).toBe('finish');
    expect(parseCommand('tekrar anlat')).toBe('repeat');
    expect(parseCommand('sonraki egzersiz')).toBe('next');
    expect(parseCommand('yardım')).toBe('help');
    expect(parseCommand('merhaba')).toBeNull();
  });
  it('prefers resume over pause for "devam"', () => {
    expect(parseCommand('devam')).toBe('resume');
  });
});
