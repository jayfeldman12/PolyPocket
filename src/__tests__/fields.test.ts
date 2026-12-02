import {
  ageOn,
  daysInMonth,
  fieldActions,
  formatFieldValue,
  isEmptyValue,
  isValidDate,
  parseFieldValue,
  prettyHost,
} from '@/lib/fields';

describe('dates', () => {
  it('allows Feb 29 when the year is unknown', () => {
    expect(daysInMonth(2)).toBe(29);
    expect(isValidDate({ month: 2, day: 29 })).toBe(true);
    expect(isValidDate({ month: 2, day: 29, year: 2023 })).toBe(false);
    expect(isValidDate({ month: 2, day: 29, year: 2024 })).toBe(true);
    expect(isValidDate({ month: 4, day: 31 })).toBe(false);
  });

  it('computes age only when the year is known', () => {
    const today = new Date(2026, 10, 27); // Nov 27 2026
    expect(ageOn({ month: 11, day: 27, year: 1995 }, today)).toBe(31);
    expect(ageOn({ month: 11, day: 28, year: 1995 }, today)).toBe(30);
    expect(ageOn({ month: 3, day: 4 }, today)).toBeUndefined();
    expect(ageOn({ month: 3, day: 4, year: 2030 }, today)).toBeUndefined();
  });

  it('formats birthdays with and without year', () => {
    expect(formatFieldValue('date', { month: 3, day: 4 })).toBe('March 4');
    // The age is deliberately not shown.
    expect(formatFieldValue('date', { month: 3, day: 4, year: 1995 })).toBe('March 4, 1995');
  });
});

describe('values', () => {
  it('treats blank values as empty', () => {
    expect(isEmptyValue('text', { text: '   ' })).toBe(true);
    expect(isEmptyValue('phone', { phone: '555' })).toBe(false);
    expect(isEmptyValue('number', { number: NaN })).toBe(true);
    expect(isEmptyValue('number', { number: 0 })).toBe(false);
    expect(isEmptyValue('email', { wrong: 'shape' })).toBe(true);
  });

  it('parses stored JSON defensively', () => {
    expect(parseFieldValue('phone', '{"phone":"123"}')).toEqual({ phone: '123' });
    expect(parseFieldValue('phone', 'not json')).toBeNull();
    expect(parseFieldValue('date', '{"month":13,"day":1}')).toBeNull();
  });
});

describe('actions', () => {
  it('builds call and text links from formatted numbers', () => {
    expect(fieldActions('phone', { phone: '+1 (555) 010-2030' })).toEqual([
      { kind: 'call', url: 'tel:+15550102030' },
      { kind: 'text', url: 'sms:+15550102030' },
    ]);
  });

  it('adds a scheme to bare URLs', () => {
    expect(fieldActions('url', { url: 'example.com/wish' })).toEqual([
      { kind: 'open', url: 'https://example.com/wish' },
    ]);
    expect(prettyHost('https://www.example.com/')).toBe('example.com');
  });

  it('encodes addresses for maps', () => {
    expect(fieldActions('address', { address: '1 Main St\nSpringfield' })).toEqual([
      { kind: 'map', url: '1%20Main%20St%0ASpringfield' },
    ]);
  });

  it('offers nothing for empty values', () => {
    expect(fieldActions('phone', { phone: '' })).toEqual([]);
    expect(fieldActions('text', { text: 'hi' })).toEqual([]);
  });
});
