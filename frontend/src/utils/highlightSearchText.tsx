import React from 'react';

export const removeVietnameseTones = (input: string): string => {
  if (!input) return '';
  return input
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .normalize('NFC');
};

/**
 * Finds accent-insensitive match ranges in the original string so Vietnamese
 * text like "Lê Bảo" is highlighted accurately when querying "le bao".
 */
export const findAccentInsensitiveRanges = (
  text: string,
  rawQuery: string
): Array<[number, number]> => {
  const cleanQuery = removeVietnameseTones(rawQuery.replace(/^[@#]+/, ''))
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
  if (!text || !cleanQuery) return [];

  // Map each normalized character back to its original character index
  const normalizedChars: string[] = [];
  const indexMap: number[] = [];

  for (let i = 0; i < text.length; i += 1) {
    const stripped = removeVietnameseTones(text[i]).toLowerCase();
    for (let j = 0; j < stripped.length; j += 1) {
      normalizedChars.push(stripped[j]);
      indexMap.push(i);
    }
  }

  const normalizedStr = normalizedChars.join('');
  const ranges: Array<[number, number]> = [];
  let cursor = 0;

  while (cursor <= normalizedStr.length - cleanQuery.length) {
    const idx = normalizedStr.indexOf(cleanQuery, cursor);
    if (idx === -1) break;
    const startOrig = indexMap[idx];
    const endOrig = indexMap[idx + cleanQuery.length - 1] + 1;
    ranges.push([startOrig, endOrig]);
    cursor = idx + cleanQuery.length;
  }

  return ranges;
};

export const highlightSearchText = (text: string, query: string): React.ReactNode => {
  if (!text || !query.trim()) return text;
  const ranges = findAccentInsensitiveRanges(text, query);
  if (ranges.length === 0) return text;

  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;

  ranges.forEach(([start, end], i) => {
    if (start > lastIndex) {
      nodes.push(text.slice(lastIndex, start));
    }
    nodes.push(
      <mark key={`hl-${i}-${start}`} className="search-highlight">
        {text.slice(start, end)}
      </mark>
    );
    lastIndex = end;
  });

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
};
