import React, { createContext, useContext, useEffect, useRef, useCallback, useMemo } from 'react';
import Peer, { MediaConnection } from 'peerjs';
import { User } from '../types/user';
import { useAuth } from './AuthContext';
import { CallData, useWebRTCStore } from '../stores/webrtcStore';
import { useRealtimeStore } from '../stores/realtimeStore';
import { useToastStore } from '../stores/toastStore';
import {
  acquireUserMediaWithFallback,
  CALL_TIMEOUT_MS,
  getErrorName,
  parseIceServers,
  parsePeerEndpoint,
} from './webrtc/webrtcHelpers';
import { usePeerSession } from './webrtc/usePeerSession';

export interface WebRTCContextValue {
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  receivingCall: boolean;
  isCalling: boolean;
  callerEnv: CallData | null;
  callAccepted: boolean;
  activeCallType: 'audio' | 'video' | null;
  partnerName: string | null;
  partnerAvatar: string | null;
  callStatusMessage: string | null;
  isMuted: boolean;
  isCameraOff: boolean;
  isScreenSharing: boolean;
  isPartnerScreenSharing: boolean;
  isPeerReady: boolean;
  callUser: (receiver: User, type: 'audio' | 'video') => Promise<void>;
  answerCall: () => Promise<void>;
  rejectCall: () => void;
  leaveCall: () => void;
  toggleAudio: () => void;
  toggleVideo: () => void;
  toggleScreenShare: () => void;
}

const WebRTCContext = createContext<WebRTCContextValue | null>(null);

export const WebRTCProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user: currentUser, isLoggedIn } = useAuth();
  const socket = useRealtimeStore((state) => state.socket);
  const addToast = useToastStore((state) => state.addToast);

  const localStream = useWebRTCStore((state) => state.localStream);
  const remoteStream = useWebRTCStore((state) => state.remoteStream);
  const receivingCall = useWebRTCStore((state) => state.receivingCall);
  const isCalling = useWebRTCStore((state) => state.isCalling);
  const callerEnv = useWebRTCStore((state) => state.callerEnv);
  const callAccepted = useWebRTCStore((state) => state.callAccepted);
  const activeCallType = useWebRTCStore((state) => state.activeCallType);
  const currentPartnerId = useWebRTCStore((state) => state.currentPartnerId);
  const partnerName = useWebRTCStore((state) => state.partnerName);
  const partnerAvatar = useWebRTCStore((state) => state.partnerAvatar);
  const callStatusMessage = useWebRTCStore((state) => state.callStatusMessage);
  const isMuted = useWebRTCStore((state) => state.isMuted);
  const isCameraOff = useWebRTCStore((state) => state.isCameraOff);
  const isScreenSharing = useWebRTCStore((state) => state.isScreenSharing);
  const isPartnerScreenSharing = useWebRTCStore((state) => state.isPartnerScreenSharing);

  const setLocalStream = useWebRTCStore((state) => state.setLocalStream);
  const setRemoteStream = useWebRTCStore((state) => state.setRemoteStream);
  const setIncomingCall = useWebRTCStore((state) => state.setIncomingCall);
  const setOutgoingCall = useWebRTCStore((state) => state.setOutgoingCall);
  const setCallAccepted = useWebRTCStore((state) => state.setCallAccepted);
  const setCallStatusMessage = useWebRTCStore((state) => state.setCallStatusMessage);
  const setIsMuted = useWebRTCStore((state) => state.setIsMuted);
  const setIsCameraOff = useWebRTCStore((state) => state.setIsCameraOff);
  const setIsScreenSharing = useWebRTCStore((state) => state.setIsScreenSharing);
  const setIsPartnerScreenSharing = useWebRTCStore((state) => state.setIsPartnerScreenSharing);
  const resetCallState = useWebRTCStore((state) => state.resetCallState);

  const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000';
  const REALTIME_URL = process.env.REACT_APP_REALTIME_URL || API_URL;

  const { peerHost, peerPort, isSecureConnection } = useMemo(
    () => parsePeerEndpoint(REALTIME_URL),
    [REALTIME_URL]
  );
  const fallbackIceServers = useMemo(() => parseIceServers(), []);

  const peerRef = useRef<Peer | null>(null);
  const currentCallRef = useRef<MediaConnection | null>(null);
  const pendingIncomingCallRef = useRef<MediaConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const cameraVideoTrackRef = useRef<MediaStreamTrack | null>(null);
  const callTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const statusClearTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const socketRef = useRef(socket);
  const currentUserId = currentUser?._id || null;

  useEffect(() => {
    socketRef.current = socket;
  }, [socket]);

  const clearCallTimeout = useCallback(() => {
    if (callTimeoutRef.current) {
      clearTimeout(callTimeoutRef.current);
      callTimeoutRef.current = null;
    }
  }, []);

  const showTransientStatus = useCallback(
    (message: string) => {
      if (statusClearTimerRef.current) clearTimeout(statusClearTimerRef.current);
      setCallStatusMessage(message);
      statusClearTimerRef.current = setTimeout(() => {
        setCallStatusMessage(null);
        statusClearTimerRef.current = null;
      }, 5000);
    },
    [setCallStatusMessage]
  );

  const endCallLocally = useCallback(
    (statusMessage: string | null = null) => {
      clearCallTimeout();
      socketRef.current?.off('call_accepted');
      pendingIncomingCallRef.current = null;

      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((track) => track.stop());
        screenStreamRef.current = null;
      }
      cameraVideoTrackRef.current = null;

      if (currentCallRef.current) {
        const callToClose = currentCallRef.current;
        currentCallRef.current = null;
        try {
          callToClose.close();
        } catch {
          // Ignore already closed call
        }
      }
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => track.stop());
        localStreamRef.current = null;
      }

      resetCallState(statusMessage);
      if (statusMessage) showTransientStatus(statusMessage);
    },
    [clearCallTimeout, resetCallState, showTransientStatus]
  );

  const endCallLocallyRef = useRef(endCallLocally);
  useEffect(() => {
    endCallLocallyRef.current = endCallLocally;
  }, [endCallLocally]);

  const attachMediaConnectionListeners = useCallback(
    (call: MediaConnection) => {
      call.on('stream', (remoteMediaStream) => setRemoteStream(remoteMediaStream));
      call.on('close', () => {
        if (currentCallRef.current === call) endCallLocallyRef.current();
      });
      call.on('error', (err) => {
        console.error('[WebRTC] MediaConnection error:', err);
        if (currentCallRef.current === call) {
          endCallLocallyRef.current('Kết nối cuộc gọi bị gián đoạn.');
        }
      });
    },
    [setRemoteStream]
  );

  const isPeerReady = usePeerSession({
    isLoggedIn,
    currentUserId,
    apiUrl: API_URL,
    peerHost,
    peerPort,
    isSecureConnection,
    fallbackIceServers,
    peerRef,
    currentCallRef,
    pendingIncomingCallRef,
    localStreamRef,
    endCallLocallyRef,
    attachMediaConnectionListeners,
    addToast,
  });

  useEffect(() => {
    if (!socket) return;

    const handleIncomingCall = (data: CallData) => setIncomingCall(data);
    const handleCallRejected = () => {
      endCallLocallyRef.current('Đối phương đã từ chối cuộc gọi.');
      addToast('Đối phương đã từ chối cuộc gọi.', 'info');
    };
    const handleCallEnded = () => endCallLocallyRef.current();
    const handleCallUnavailable = (data: { message?: string }) => {
      const msg = data?.message || 'Người dùng hiện không thể nhận cuộc gọi.';
      endCallLocallyRef.current(msg);
      addToast(msg, 'warning');
    };
    const handleCallMissed = (data: { callerId?: string }) => {
      const isCaller = Boolean(currentUserId && data?.callerId === currentUserId);
      const msg = isCaller
        ? 'Không có phản hồi — Cuộc gọi đã tự kết thúc sau 40 giây.'
        : 'Bạn có một cuộc gọi nhỡ.';
      endCallLocallyRef.current(msg);
      addToast(msg, 'info');
    };
    const handlePartnerScreenShareStarted = () => setIsPartnerScreenSharing(true);
    const handlePartnerScreenShareStopped = () => setIsPartnerScreenSharing(false);

    socket.on('incoming_call', handleIncomingCall);
    socket.on('call_rejected', handleCallRejected);
    socket.on('call_ended', handleCallEnded);
    socket.on('call_unavailable', handleCallUnavailable);
    socket.on('call_missed', handleCallMissed);
    socket.on('partner_screen_share_started', handlePartnerScreenShareStarted);
    socket.on('partner_screen_share_stopped', handlePartnerScreenShareStopped);

    return () => {
      socket.off('incoming_call', handleIncomingCall);
      socket.off('call_rejected', handleCallRejected);
      socket.off('call_ended', handleCallEnded);
      socket.off('call_unavailable', handleCallUnavailable);
      socket.off('call_missed', handleCallMissed);
      socket.off('partner_screen_share_started', handlePartnerScreenShareStarted);
      socket.off('partner_screen_share_stopped', handlePartnerScreenShareStopped);
    };
  }, [socket, currentUserId, setIncomingCall, setIsPartnerScreenSharing, addToast]);

  useEffect(() => {
    return () => {
      clearCallTimeout();
      if (statusClearTimerRef.current) clearTimeout(statusClearTimerRef.current);
    };
  }, [clearCallTimeout]);

  const getMedia = useCallback(
    async (video: boolean) => {
      const { stream, errorMessage } = await acquireUserMediaWithFallback(video, () => {
        setIsCameraOff(true);
        addToast(
          'Camera đang bận hoặc không khả dụng — tiếp tục cuộc gọi chỉ với âm thanh.',
          'warning'
        );
      });
      if (!stream) {
        if (errorMessage) {
          showTransientStatus(errorMessage);
          addToast(errorMessage, 'error');
        }
        return null;
      }
      setLocalStream(stream);
      localStreamRef.current = stream;
      cameraVideoTrackRef.current = stream.getVideoTracks()[0] || null;
      return stream;
    },
    [setLocalStream, setIsCameraOff, showTransientStatus, addToast]
  );

  const callUser = useCallback(
    async (receiver: User, type: 'audio' | 'video') => {
      if (!currentUser || !socket) {
        addToast('Kết nối máy chủ chưa sẵn sàng. Vui lòng thử lại.', 'warning');
        return;
      }

      const state = useWebRTCStore.getState();
      if (state.isCalling || state.callAccepted || state.receivingCall) {
        addToast('Bạn đang có một cuộc gọi khác đang diễn ra.', 'warning');
        return;
      }

      const activePeer = peerRef.current;
      if (!activePeer || activePeer.destroyed || !activePeer.open) {
        if (activePeer && !activePeer.destroyed && activePeer.disconnected) {
          try {
            activePeer.reconnect();
          } catch {
            // Ignore reconnect race
          }
        }
        const msg = 'Đang khởi tạo kết nối cuộc gọi, vui lòng thử lại sau 1–2 giây...';
        showTransientStatus(msg);
        addToast(msg, 'info');
        return;
      }

      const stream = await getMedia(type === 'video');
      if (!stream) return;

      setOutgoingCall(receiver._id, type, receiver.fullname, receiver.avatar || '');
      socket.off('call_accepted');
      socket.emit('request_call', {
        callerName: currentUser.fullname,
        callerAvatar: currentUser.avatar || '',
        receiverId: receiver._id,
        type,
      });

      clearCallTimeout();
      callTimeoutRef.current = setTimeout(() => {
        endCallLocallyRef.current('Không có phản hồi — Cuộc gọi đã tự kết thúc sau 40 giây.');
      }, CALL_TIMEOUT_MS + 1500);

      socket.once('call_accepted', () => {
        clearCallTimeout();
        setCallAccepted(true);

        const peerNow = peerRef.current;
        if (!peerNow || peerNow.destroyed) {
          endCallLocallyRef.current('Kết nối WebRTC bị gián đoạn.');
          return;
        }

        const call = peerNow.call(receiver._id, stream);
        if (!call) {
          endCallLocallyRef.current('Không thể thiết lập kênh truyền âm thanh/video.');
          return;
        }

        currentCallRef.current = call;
        attachMediaConnectionListeners(call);
      });
    },
    [
      currentUser,
      socket,
      getMedia,
      setOutgoingCall,
      clearCallTimeout,
      setCallAccepted,
      attachMediaConnectionListeners,
      showTransientStatus,
      addToast,
    ]
  );

  const answerCall = useCallback(async () => {
    if (!callerEnv || !socket) return;

    const stream = await getMedia(callerEnv.type === 'video');
    if (!stream) {
      socket.emit('reject_call', { callerId: callerEnv.callerId });
      endCallLocallyRef.current();
      return;
    }

    setCallAccepted(true);
    if (pendingIncomingCallRef.current) {
      const pendingCall = pendingIncomingCallRef.current;
      pendingIncomingCallRef.current = null;
      pendingCall.answer(stream);
    }

    socket.emit('accept_call', {
      callerId: callerEnv.callerId,
      type: callerEnv.type,
    });
  }, [callerEnv, socket, getMedia, setCallAccepted]);

  const rejectCall = useCallback(() => {
    if (!callerEnv || !socket || !currentUser) return;
    socket.emit('reject_call', { callerId: callerEnv.callerId });
    endCallLocallyRef.current();
  }, [callerEnv, socket, currentUser]);

  const leaveCall = useCallback(() => {
    if (socket && currentPartnerId) {
      if (isScreenSharing) {
        socket.emit('screen_share_stopped', { toUserId: currentPartnerId });
      }
      socket.emit('end_call', { toUserId: currentPartnerId });
    }
    endCallLocallyRef.current();
  }, [socket, currentPartnerId, isScreenSharing]);

  const toggleAudio = useCallback(() => {
    if (!localStreamRef.current) return;
    const tracks = localStreamRef.current.getAudioTracks();
    if (tracks.length === 0) return;
    const nextEnabled = !tracks[0].enabled;
    tracks.forEach((track) => {
      track.enabled = nextEnabled;
    });
    setIsMuted(!nextEnabled);
  }, [setIsMuted]);

  const toggleVideo = useCallback(() => {
    if (!localStreamRef.current) return;
    const tracks = localStreamRef.current.getVideoTracks();
    if (tracks.length === 0) {
      addToast('Không có camera khả dụng trong cuộc gọi này.', 'info');
      return;
    }
    const nextEnabled = !tracks[0].enabled;
    tracks.forEach((track) => {
      track.enabled = nextEnabled;
    });
    setIsCameraOff(!nextEnabled);
  }, [setIsCameraOff, addToast]);

  const stopScreenShare = useCallback(async () => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((track) => track.stop());
      screenStreamRef.current = null;
    }

    const cameraTrack = cameraVideoTrackRef.current;
    const pc = currentCallRef.current?.peerConnection;
    if (pc && cameraTrack) {
      const videoSender = pc.getSenders().find((s) => s.track?.kind === 'video');
      if (videoSender) {
        try {
          await videoSender.replaceTrack(cameraTrack);
        } catch (err) {
          console.error('Failed to restore camera track:', err);
        }
      }
    }

    if (localStreamRef.current) {
      const audioTracks = localStreamRef.current.getAudioTracks();
      const restoredStream = new MediaStream(
        cameraTrack ? [...audioTracks, cameraTrack] : audioTracks
      );
      localStreamRef.current = restoredStream;
      setLocalStream(restoredStream);
    }

    setIsScreenSharing(false);
    if (socket && currentPartnerId) {
      socket.emit('screen_share_stopped', { toUserId: currentPartnerId });
    }
  }, [currentPartnerId, setIsScreenSharing, setLocalStream, socket]);

  const startScreenShare = useCallback(async () => {
    if (!currentCallRef.current?.peerConnection || !navigator.mediaDevices?.getDisplayMedia) {
      showTransientStatus('Trình duyệt không hỗ trợ chia sẻ màn hình.');
      return;
    }

    try {
      const screenStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      const screenTrack = screenStream.getVideoTracks()[0];
      if (!screenTrack) return;

      screenStreamRef.current = screenStream;
      const pc = currentCallRef.current.peerConnection;
      const videoSender = pc.getSenders().find((s) => s.track?.kind === 'video');
      if (videoSender) await videoSender.replaceTrack(screenTrack);

      const audioTracks = localStreamRef.current ? localStreamRef.current.getAudioTracks() : [];
      const combinedPreview = new MediaStream([...audioTracks, screenTrack]);
      localStreamRef.current = combinedPreview;
      setLocalStream(combinedPreview);

      screenTrack.onended = () => void stopScreenShare();
      setIsScreenSharing(true);
      if (socket && currentPartnerId) {
        socket.emit('screen_share_started', { toUserId: currentPartnerId });
      }
    } catch (err: unknown) {
      if (getErrorName(err) !== 'NotAllowedError') {
        console.error('Screen share failed:', err);
        showTransientStatus('Không thể bắt đầu chia sẻ màn hình.');
      }
    }
  }, [
    currentPartnerId,
    setIsScreenSharing,
    setLocalStream,
    showTransientStatus,
    socket,
    stopScreenShare,
  ]);

  const toggleScreenShare = useCallback(() => {
    if (isScreenSharing) void stopScreenShare();
    else void startScreenShare();
  }, [isScreenSharing, startScreenShare, stopScreenShare]);

  const value = useMemo<WebRTCContextValue>(
    () => ({
      localStream,
      remoteStream,
      receivingCall,
      isCalling,
      callerEnv,
      callAccepted,
      activeCallType,
      partnerName,
      partnerAvatar,
      callStatusMessage,
      isMuted,
      isCameraOff,
      isScreenSharing,
      isPartnerScreenSharing,
      isPeerReady,
      callUser,
      answerCall,
      rejectCall,
      leaveCall,
      toggleAudio,
      toggleVideo,
      toggleScreenShare,
    }),
    [
      localStream,
      remoteStream,
      receivingCall,
      isCalling,
      callerEnv,
      callAccepted,
      activeCallType,
      partnerName,
      partnerAvatar,
      callStatusMessage,
      isMuted,
      isCameraOff,
      isScreenSharing,
      isPartnerScreenSharing,
      isPeerReady,
      callUser,
      answerCall,
      rejectCall,
      leaveCall,
      toggleAudio,
      toggleVideo,
      toggleScreenShare,
    ]
  );

  return <WebRTCContext.Provider value={value}>{children}</WebRTCContext.Provider>;
};

export const useWebRTCContext = (): WebRTCContextValue => {
  const context = useContext(WebRTCContext);
  if (!context) {
    throw new Error('useWebRTC must be used within WebRTCProvider');
  }
  return context;
};
