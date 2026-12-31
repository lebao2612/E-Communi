export const insertEmojiAtCursor = (
  inputEl: HTMLInputElement | HTMLTextAreaElement | null,
  currentValue: string,
  emoji: string,
  setValue: (next: string) => void
) => {
  if (!inputEl) {
    setValue(currentValue + emoji);
    return;
  }

  const start = inputEl.selectionStart ?? currentValue.length;
  const end = inputEl.selectionEnd ?? currentValue.length;
  const nextValue = currentValue.slice(0, start) + emoji + currentValue.slice(end);
  setValue(nextValue);

  const nextCursorPos = start + emoji.length;
  requestAnimationFrame(() => {
    inputEl.focus();
    inputEl.setSelectionRange(nextCursorPos, nextCursorPos);
  });
};
