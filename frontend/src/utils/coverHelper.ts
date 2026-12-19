const LEGACY_DEFAULT_COVER_PATTERN = 'flaticon.com/512/149/149071';

export const hasCustomCoverImage = (coverImage?: string | null): boolean => {
  if (!coverImage || typeof coverImage !== 'string') return false;
  const trimmed = coverImage.trim();
  if (!trimmed) return false;
  if (trimmed.includes(LEGACY_DEFAULT_COVER_PATTERN)) return false;
  return true;
};
