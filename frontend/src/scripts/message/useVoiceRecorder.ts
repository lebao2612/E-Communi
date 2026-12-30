import { useState, useRef, useCallback, useEffect } from 'react';
import { Socket } from 'socket.io-client';
import api from '../../api/axios';
import { User } from '../../types/user';
import { Message } from '../../types/message';
import { getApiErrorMessage } from '../../components/Post/postConstants';
import { getErrorName } from '../../contexts/webrtc/webrtcHelpers';

interface UseVoiceRecorderOptions {
  currentUser: User | null | undefined;
  userChoosen: User | undefined;
  activeGroupId?: string | null;
  isUploadingFiles: boolean;
  setIsUploadingFiles: (val: boolean) => void;
  setUploadError: (val: string | null) => void;
  replyingToMessage: Message | null;
  setReplyingToMessage: (msg: Message | null) => void;
  appendMessage: (friendId: string, msg: Message) => void;
  appendGroupMessage?: (groupId: string, msg: Message, isActiveRoom?: boolean) => void;
  socket: Socket | null;
  onVoiceSent: () => void;
}

export const useVoiceRecorder = ({
  currentUser,
  userChoosen,
  activeGroupId = null,
  isUploadingFiles,
  setIsUploadingFiles,
  setUploadError,
  replyingToMessage,
  setReplyingToMessage,
  appendMessage,
  appendGroupMessage,
  socket,
  onVoiceSent,
}: UseVoiceRecorderOptions) => {
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const voiceStreamRef = useRef<MediaStream | null>(null);
  const voiceChunksRef = useRef<Blob[]>([]);
  const voiceTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recordingSecondsRef = useRef(0);

  const cleanupVoiceRecorder = useCallback(() => {
    if (voiceTimerRef.current) {
      clearInterval(voiceTimerRef.current);
      voiceTimerRef.current = null;
    }
    if (voiceStreamRef.current) {
      voiceStreamRef.current.getTracks().forEach((t) => t.stop());
      voiceStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
    voiceChunksRef.current = [];
    recordingSecondsRef.current = 0;
    setIsRecordingVoice(false);
    setRecordingSeconds(0);
  }, []);

  const startVoiceRecording = useCallback(async () => {
    if ((!userChoosen && !activeGroupId) || !currentUser || isRecordingVoice || isUploadingFiles)
      return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setUploadError('Trình duyệt không hỗ trợ ghi âm tin nhắn thoại.');
      return;
    }

    setUploadError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      voiceStreamRef.current = stream;
      voiceChunksRef.current = [];

      const preferredMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          voiceChunksRef.current.push(event.data);
        }
      };

      recorder.start(250);
      mediaRecorderRef.current = recorder;
      recordingSecondsRef.current = 0;
      setRecordingSeconds(0);
      setIsRecordingVoice(true);

      voiceTimerRef.current = setInterval(() => {
        recordingSecondsRef.current += 1;
        setRecordingSeconds(recordingSecondsRef.current);
      }, 1000);
    } catch (err: unknown) {
      setUploadError(
        getErrorName(err) === 'NotAllowedError'
          ? 'Vui lòng cấp quyền Micro trên trình duyệt để ghi âm tin nhắn thoại.'
          : 'Không thể khởi động Micro để ghi âm.'
      );
      cleanupVoiceRecorder();
    }
  }, [
    userChoosen,
    activeGroupId,
    currentUser,
    isRecordingVoice,
    isUploadingFiles,
    setUploadError,
    cleanupVoiceRecorder,
  ]);

  const cancelVoiceRecording = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.onstop = null;
      try {
        recorder.stop();
      } catch {
        // Ignore stop race
      }
    }
    cleanupVoiceRecorder();
  }, [cleanupVoiceRecorder]);

  const sendVoiceRecording = useCallback(async () => {
    const recorder = mediaRecorderRef.current;
    if (!recorder || (!userChoosen && !activeGroupId) || !currentUser) {
      cleanupVoiceRecorder();
      return;
    }

    const durationSec = Math.max(1, recordingSecondsRef.current);
    const targetFriendId = userChoosen?._id || null;
    const targetGroupId = activeGroupId || null;
    const replyId = replyingToMessage?._id || null;

    await new Promise<void>((resolve) => {
      recorder.onstop = () => resolve();
      if (recorder.state !== 'inactive') recorder.stop();
      else resolve();
    });

    const mimeType = recorder.mimeType || 'audio/webm';
    const blob = new Blob(voiceChunksRef.current, { type: mimeType });
    cleanupVoiceRecorder();

    if (blob.size < 200) {
      setUploadError('Đoạn ghi âm quá ngắn. Vui lòng thử lại.');
      return;
    }

    setIsUploadingFiles(true);
    try {
      const ext = mimeType.includes('ogg') ? 'ogg' : mimeType.includes('mp4') ? 'm4a' : 'webm';
      const file = new File([blob], `voice-${Date.now()}.${ext}`, { type: mimeType });
      const formData = new FormData();
      formData.append('audio', file);

      const uploadRes = await api.post('/api/uploads/audio', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const uploadedAtt = uploadRes.data?.attachment;
      if (!uploadedAtt?.url) throw new Error('Audio upload failed');

      if (targetGroupId) {
        const res = await api.post(`/api/conversations/${targetGroupId}/messages`, {
          content: '',
          attachments: [{ ...uploadedAtt, duration: durationSec }],
          messageType: 'media',
          ...(replyId ? { replyTo: replyId } : {}),
        });
        appendGroupMessage?.(targetGroupId, res.data.data, true);
      } else if (targetFriendId) {
        const res = await api.post('/api/messages/send', {
          user2: targetFriendId,
          content: '',
          attachments: [{ ...uploadedAtt, duration: durationSec }],
          messageType: 'media',
          ...(replyId ? { replyTo: replyId } : {}),
        });

        const savedMessage = res.data.data;
        appendMessage(targetFriendId, savedMessage);
        if (socket) {
          socket.emit('sendMessage', {
            ...savedMessage,
            receiverId: targetFriendId,
          });
        }
      }
      setReplyingToMessage(null);
      onVoiceSent();
    } catch (err: unknown) {
      setUploadError(getApiErrorMessage(err, 'Không thể gửi tin nhắn thoại. Vui lòng thử lại.'));
    } finally {
      setIsUploadingFiles(false);
    }
  }, [
    userChoosen,
    activeGroupId,
    currentUser,
    replyingToMessage,
    cleanupVoiceRecorder,
    setUploadError,
    setIsUploadingFiles,
    appendMessage,
    appendGroupMessage,
    socket,
    setReplyingToMessage,
    onVoiceSent,
  ]);

  useEffect(() => {
    return () => cleanupVoiceRecorder();
  }, [cleanupVoiceRecorder]);

  return {
    isRecordingVoice,
    recordingSeconds,
    startVoiceRecording,
    cancelVoiceRecording,
    sendVoiceRecording,
  };
};
