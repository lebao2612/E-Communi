import { createContext } from 'react';
import { User } from '../../types/user';
import { CallData } from '../../stores/webrtcStore';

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

export const WebRTCContext = createContext<WebRTCContextValue | null>(null);
