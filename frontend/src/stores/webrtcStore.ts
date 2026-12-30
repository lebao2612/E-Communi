import { create } from 'zustand';

export interface CallData {
  callerId: string;
  callerName: string;
  callerAvatar: string;
  receiverId: string;
  type: 'audio' | 'video';
}

interface WebRTCStoreState {
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  receivingCall: boolean;
  isCalling: boolean;
  callerEnv: CallData | null;
  callAccepted: boolean;
  activeCallType: 'audio' | 'video' | null;
  currentPartnerId: string | null;
  partnerName: string | null;
  partnerAvatar: string | null;
  callStatusMessage: string | null;
  isMuted: boolean;
  isCameraOff: boolean;
  isScreenSharing: boolean;
  isPartnerScreenSharing: boolean;
  setLocalStream: (stream: MediaStream | null) => void;
  setRemoteStream: (stream: MediaStream | null) => void;
  setIncomingCall: (callData: CallData) => void;
  setOutgoingCall: (
    partnerId: string,
    type: 'audio' | 'video',
    partnerName?: string,
    partnerAvatar?: string
  ) => void;
  setCallAccepted: (accepted: boolean) => void;
  setCurrentPartnerId: (partnerId: string | null) => void;
  setCallStatusMessage: (msg: string | null) => void;
  setIsMuted: (muted: boolean) => void;
  setIsCameraOff: (cameraOff: boolean) => void;
  setIsScreenSharing: (sharing: boolean) => void;
  setIsPartnerScreenSharing: (sharing: boolean) => void;
  resetCallState: (statusMessage?: string | null) => void;
}

export const useWebRTCStore = create<WebRTCStoreState>((set) => ({
  localStream: null,
  remoteStream: null,
  receivingCall: false,
  isCalling: false,
  callerEnv: null,
  callAccepted: false,
  activeCallType: null,
  currentPartnerId: null,
  partnerName: null,
  partnerAvatar: null,
  callStatusMessage: null,
  isMuted: false,
  isCameraOff: false,
  isScreenSharing: false,
  isPartnerScreenSharing: false,

  setLocalStream: (stream) => set({ localStream: stream }),

  setRemoteStream: (stream) => set({ remoteStream: stream }),

  setIncomingCall: (callData) =>
    set({
      receivingCall: true,
      isCalling: false,
      callerEnv: callData,
      activeCallType: callData.type,
      currentPartnerId: callData.callerId,
      partnerName: callData.callerName || 'Người dùng',
      partnerAvatar: callData.callerAvatar || null,
      callStatusMessage: null,
    }),

  setOutgoingCall: (partnerId, type, partnerName, partnerAvatar) =>
    set({
      isCalling: true,
      receivingCall: false,
      activeCallType: type,
      currentPartnerId: partnerId,
      partnerName: partnerName || 'Người dùng',
      partnerAvatar: partnerAvatar || null,
      callStatusMessage: null,
    }),

  setCallAccepted: (accepted) =>
    set({
      callAccepted: accepted,
      isCalling: false,
      receivingCall: false,
    }),

  setCurrentPartnerId: (partnerId) => set({ currentPartnerId: partnerId }),

  setCallStatusMessage: (msg) => set({ callStatusMessage: msg }),

  setIsMuted: (muted) => set({ isMuted: muted }),

  setIsCameraOff: (cameraOff) => set({ isCameraOff: cameraOff }),

  setIsScreenSharing: (sharing) => set({ isScreenSharing: sharing }),

  setIsPartnerScreenSharing: (sharing) => set({ isPartnerScreenSharing: sharing }),

  resetCallState: (statusMessage = null) =>
    set({
      localStream: null,
      remoteStream: null,
      receivingCall: false,
      isCalling: false,
      callerEnv: null,
      callAccepted: false,
      activeCallType: null,
      currentPartnerId: null,
      partnerName: null,
      partnerAvatar: null,
      isMuted: false,
      isCameraOff: false,
      isScreenSharing: false,
      isPartnerScreenSharing: false,
      callStatusMessage: statusMessage,
    }),
}));
