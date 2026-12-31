import { useContext } from 'react';
import { WebRTCContext, WebRTCContextValue } from '../contexts/webrtc/webrtcContextInstance';

export const useWebRTC = (): WebRTCContextValue => {
  const context = useContext(WebRTCContext);
  if (!context) {
    throw new Error('useWebRTC must be used within WebRTCProvider');
  }
  return context;
};
