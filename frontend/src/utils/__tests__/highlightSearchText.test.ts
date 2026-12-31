import { describe, expect, it } from 'vitest';
import { removeVietnameseTones, findAccentInsensitiveRanges } from '../highlightSearchText';

describe('highlightSearchText (Task A2 — Vietnamese accent-insensitive matching)', () => {
  it('strips Vietnamese tones and handles đ/Đ accurately', () => {
    expect(removeVietnameseTones('Lê Bảo — Đắk Lắk')).toBe('Le Bao — Dak Lak');
    expect(removeVietnameseTones('Bảng điểm tổng kết')).toBe('Bang diem tong ket');
  });

  it('finds exact original character ranges when querying without diacritics', () => {
    const text = 'Nguyễn Minh Khôi đang chia sẻ bảng điểm';
    const ranges = findAccentInsensitiveRanges(text, 'minh khoi');
    expect(ranges).toHaveLength(1);
    const [start, end] = ranges[0];
    expect(text.slice(start, end)).toBe('Minh Khôi');

    const ranges2 = findAccentInsensitiveRanges(text, 'bang diem');
    expect(ranges2).toHaveLength(1);
    expect(text.slice(ranges2[0][0], ranges2[0][1])).toBe('bảng điểm');
  });

  it('strips leading @ or # prefixes from query', () => {
    const text = 'Lê Bảo';
    const ranges = findAccentInsensitiveRanges(text, '@le bao');
    expect(ranges).toHaveLength(1);
    expect(text.slice(ranges[0][0], ranges[0][1])).toBe('Lê Bảo');
  });
});
