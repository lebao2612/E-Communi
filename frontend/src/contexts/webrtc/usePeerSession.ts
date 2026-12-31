import { MutableRefObject, useEffect, useState } from 'react';
import Peer, { MediaConnection } from 'peerjs';
import { getAccessToken } from '../../api/axios';
import { getTwilioIceServers } from './webrtcHelpers';

interface UsePeerSessionOptions {
  isLoggedIn: boolean;
  currentUserId: string | null;
  apiUrl: string;
  peerHost: string;
  peerPort: number;
  isSecureConnection: boolean;
  fallbackIceServers: RTCIceServer[];
  peerRef: MutableRefObject<Peer | null>;
  currentCallRef: MutableRefObject<MediaConnection | null>;
  pendingIncomingCallRef: MutableRefObject<MediaConnection | null>;
  localStreamRef: MutableRefObject<MediaStream | null>;
  endCallLocallyRef: MutableRefObject<(statusMessage?: string | null) => void>;
  attachMediaConnectionListeners: (call: MediaConnection) => void;
  addToast: (message: string, variant?: 'success' | 'error' | 'info' | 'warning') => void;
}

export const usePeerSession = ({
  isLoggedIn,
  currentUserId,
  apiUrl,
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
}: UsePeerSessionOptions) => {
  const [readyUserId, setReadyUserId] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoggedIn || !currentUserId) {
      if (peerRef.current) {
        peerRef.current.destroy();
        peerRef.current = null;
      }
      return;
    }

    const accessToken = getAccessToken();
    if (!accessToken) return;

    let mounted = true;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let retryCount = 0;

    const createPeerInstance = (iceServers: RTCIceServer[]) => {
      if (!mounted) return;

      if (peerRef.current && !peerRef.current.destroyed) {
        peerRef.current.destroy();
      }

      const newPeer = new Peer(currentUserId, {
        host: peerHost,
        port: peerPort,
        secure: isSecureConnection,
        path: '/peerjs',
        config: { iceServers },
      });

      peerRef.current = newPeer;

      newPeer.on('open', () => {
        if (!mounted) return;
        retryCount = 0;
        setReadyUserId(currentUserId);
      });

      newPeer.on('disconnected', () => {
        if (!mounted) return;
        setReadyUserId(null);
        if (!newPeer.destroyed) {
          setTimeout(() => {
            if (
              mounted &&
              peerRef.current === newPeer &&
              !newPeer.destroyed &&
              newPeer.disconnected
            ) {
              try {
                newPeer.reconnect();
              } catch {
                // Ignore reconnect race
              }
            }
          }, 1000);
        }
      });

      newPeer.on('close', () => {
        if (mounted && peerRef.current === newPeer) {
          setReadyUserId(null);
        }
      });

      newPeer.on('error', (err: { type?: string; message?: string }) => {
        const errType = err?.type;
        console.warn('[WebRTC] PeerJS error:', errType, err?.message || err);

        if (errType === 'unavailable-id' && mounted && retryCount < 3) {
          retryCount += 1;
          setReadyUserId(null);
          retryTimer = setTimeout(() => {
            createPeerInstance(iceServers);
          }, 1200 * retryCount);
          return;
        }

        if (errType === 'peer-unavailable') {
          endCallLocallyRef.current('Đối phương hiện chưa sẵn sàng nhận cuộc gọi.');
          addToast('Đối phương hiện chưa sẵn sàng nhận cuộc gọi.', 'warning');
        }
      });

      newPeer.on('call', (call) => {
        currentCallRef.current = call;
        attachMediaConnectionListeners(call);

        if (localStreamRef.current) {
          call.answer(localStreamRef.current);
        } else {
          pendingIncomingCallRef.current = call;
        }
      });
    };

    const bootstrapPeer = async () => {
      const twilioIceServers = await getTwilioIceServers(apiUrl, accessToken);
      createPeerInstance(twilioIceServers || fallbackIceServers);
    };

    void bootstrapPeer();

    return () => {
      mounted = false;
      if (retryTimer) clearTimeout(retryTimer);
      if (peerRef.current) {
        peerRef.current.destroy();
        peerRef.current = null;
      }
    };
  }, [
    isLoggedIn,
    currentUserId,
    apiUrl,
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
  ]);

  return Boolean(isLoggedIn && currentUserId && readyUserId === currentUserId);
};
