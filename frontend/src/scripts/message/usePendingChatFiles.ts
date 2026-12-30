import { useState, useCallback } from 'react';

const MAX_CHAT_FILES = 5;
const MAX_CHAT_FILE_SIZE = 10 * 1024 * 1024;
const MAX_CHAT_VIDEO_SIZE = 25 * 1024 * 1024;

export interface PendingChatFile {
  file: File;
  isImage: boolean;
  isVideo: boolean;
  previewUrl?: string;
}

export const usePendingChatFiles = (onError: (message: string | null) => void) => {
  const [pendingFiles, setPendingFiles] = useState<PendingChatFile[]>([]);

  const handleFileSelect = useCallback(
    (files: FileList | null) => {
      if (!files || files.length === 0) return;
      onError(null);

      const incoming = Array.from(files);
      const remainingSlots = MAX_CHAT_FILES - pendingFiles.length;
      if (remainingSlots <= 0) {
        onError(`Chỉ có thể đính kèm tối đa ${MAX_CHAT_FILES} tệp mỗi tin nhắn.`);
        return;
      }

      const accepted: PendingChatFile[] = [];
      for (const file of incoming.slice(0, remainingSlots)) {
        const isImage = file.type.startsWith('image/');
        const isVideo = file.type.startsWith('video/');
        const maxAllowed = isVideo ? MAX_CHAT_VIDEO_SIZE : MAX_CHAT_FILE_SIZE;
        if (file.size > maxAllowed) {
          onError(
            isVideo
              ? `Video "${file.name}" vượt quá giới hạn 25MB.`
              : `Tệp "${file.name}" vượt quá giới hạn 10MB.`
          );
          continue;
        }
        accepted.push({
          file,
          isImage,
          isVideo,
          previewUrl: isImage || isVideo ? URL.createObjectURL(file) : undefined,
        });
      }

      if (accepted.length > 0) {
        setPendingFiles((prev) => [...prev, ...accepted]);
      }
    },
    [pendingFiles.length, onError]
  );

  const handleRemovePendingFile = useCallback(
    (index: number) => {
      setPendingFiles((prev) => {
        const target = prev[index];
        if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
        return prev.filter((_, i) => i !== index);
      });
      onError(null);
    },
    [onError]
  );

  const clearPendingFiles = useCallback(() => {
    setPendingFiles((prev) => {
      prev.forEach((item) => {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      });
      return [];
    });
    onError(null);
  }, [onError]);

  return {
    pendingFiles,
    handleFileSelect,
    handleRemovePendingFile,
    clearPendingFiles,
  };
};
