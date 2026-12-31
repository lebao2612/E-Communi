import { Message as MessageItem, ReplyPreviewMessage } from '../../../types/message';

export const QUICK_REACTIONS = ['❤️', '😂', '😮', '😢', '😡', '👍'];

export const decodeDisplayFilename = (rawName?: string | null): string => {
  const value = (rawName || '').trim();
  if (!value) return 'Tệp đính kèm';
  // Repair legacy Latin-1-decoded UTF-8 filenames (e.g. "Bang Ã‘iá»ƒm.pdf" -> "Bang điểm.pdf")
  if (/[ÃÂÄÆÅ]/.test(value)) {
    try {
      const bytes = Uint8Array.from(value, (ch) => ch.charCodeAt(0) & 0xff);
      const decoded = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
      if (decoded && !decoded.includes('\uFFFD')) {
        return decoded;
      }
    } catch {
      // Keep original filename
    }
  }
  return value;
};

export const summarizeMessageText = (
  msg: ReplyPreviewMessage | MessageItem | null | undefined
): string => {
  if (!msg) return '';
  if (msg.isDeleted) return 'Tin nhắn đã được thu hồi';
  if (msg.content && msg.content.trim()) return msg.content.trim();
  const firstAtt = msg.attachments?.[0];
  if (firstAtt?.type === 'image') return '📷 Hình ảnh';
  if (firstAtt?.type === 'video') return '🎬 Video';
  if (firstAtt?.type === 'audio') return '🎙️ Tin nhắn thoại';
  if (firstAtt?.type === 'file') return `📎 ${decodeDisplayFilename(firstAtt.name)}`;
  return 'Tin nhắn';
};

export const formatFileSize = (bytes = 0): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

export const handleDownloadAttachment = async (url: string, filename = 'attachment') => {
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error('Download failed');
    const blob = await response.blob();
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
  } catch {
    const downloadUrl = url.includes('/upload/')
      ? url.replace('/upload/', '/upload/fl_attachment/')
      : url;
    window.open(downloadUrl, '_blank', 'noopener,noreferrer');
  }
};
