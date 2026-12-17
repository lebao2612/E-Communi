import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import Peer, { MediaConnection } from 'peerjs';
import { User } from '../types/user';
import { useAuth } from '../contexts/AuthContext';
import { getAccessToken } from '../api/axios';
import { CallData, useWebRTCStore } from '../stores/webrtcStore';
import { useRealtimeStore } from '../stores/realtimeStore';

const CALL_TIMEOUT_MS = 40000; // 40 seconds timeout (Task 3.3)

const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
];

const isValidIceServer = (value: unknown): value is RTCIceServer => {
    if (!value || typeof value !== 'object') return false;

    const candidate = value as RTCIceServer;
    if (!candidate.urls) return false;

    return typeof candidate.urls === 'string' || Array.isArray(candidate.urls);
};

const parseIceServers = (): RTCIceServer[] => {
    const raw = process.env.REACT_APP_WEBRTC_ICE_SERVERS;
    if (!raw) return DEFAULT_ICE_SERVERS;

    try {
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return DEFAULT_ICE_SERVERS;

        const validIceServers = parsed.filter(isValidIceServer);
        return validIceServers.length > 0 ? validIceServers : DEFAULT_ICE_SERVERS;
    } catch {
        console.warn('Invalid REACT_APP_WEBRTC_ICE_SERVERS format. Falling back to default STUN servers.');
        return DEFAULT_ICE_SERVERS;
    }
};

const getTwilioIceServers = async (apiUrl: string, accessToken: string): Promise<RTCIceServer[] | null> => {
    try {
        const response = await fetch(`${apiUrl}/api/webrtc/ice-servers`, {
            method: 'GET',
            headers: {
                Authorization: `Bearer ${accessToken}`,
            },
        });

        if (!response.ok) {
            return null;
        }

        const data = await response.json();
        if (!Array.isArray(data?.iceServers)) {
            return null;
        }

        const validIceServers = data.iceServers.filter(isValidIceServer);
        return validIceServers.length > 0 ? validIceServers : null;
    } catch {
        console.warn('Failed to load Twilio ICE servers. Falling back to local ICE config.');
        return null;
    }
};

export const useWebRTC = () => {
    const { user: currentUser } = useAuth();
    const socket = useRealtimeStore((state) => state.socket);
    const [peer, setPeer] = useState<Peer | null>(null);

    const localStream = useWebRTCStore((state) => state.localStream);
    const remoteStream = useWebRTCStore((state) => state.remoteStream);
    const receivingCall = useWebRTCStore((state) => state.receivingCall);
    const isCalling = useWebRTCStore((state) => state.isCalling);
    const callerEnv = useWebRTCStore((state) => state.callerEnv);
    const callAccepted = useWebRTCStore((state) => state.callAccepted);
    const activeCallType = useWebRTCStore((state) => state.activeCallType);
    const currentPartnerId = useWebRTCStore((state) => state.currentPartnerId);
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

    const API_URL = process.env.REACT_APP_API_URL || "http://localhost:5000";

    const urlObj = new URL(API_URL);
    const peerHost = urlObj.hostname;
    const peerPort = urlObj.port ? parseInt(urlObj.port, 10) : undefined;
    const isSecureConnection = urlObj.protocol === 'https:';
    const fallbackIceServers = useMemo(() => parseIceServers(), []);

    const currentCall = useRef<MediaConnection | null>(null);
    const localStreamRef = useRef<MediaStream | null>(null);
    const screenStreamRef = useRef<MediaStream | null>(null);
    const cameraVideoTrackRef = useRef<MediaStreamTrack | null>(null);
    const callTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const statusClearTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const clearCallTimeout = useCallback(() => {
        if (callTimeoutRef.current) {
            clearTimeout(callTimeoutRef.current);
            callTimeoutRef.current = null;
        }
    }, []);

    const showTransientStatus = useCallback((message: string) => {
        if (statusClearTimerRef.current) {
            clearTimeout(statusClearTimerRef.current);
        }
        setCallStatusMessage(message);
        statusClearTimerRef.current = setTimeout(() => {
            setCallStatusMessage(null);
            statusClearTimerRef.current = null;
        }, 5000);
    }, [setCallStatusMessage]);

    const endCallLocally = useCallback((statusMessage: string | null = null) => {
        clearCallTimeout();
        socket?.off('call_accepted');

        if (screenStreamRef.current) {
            screenStreamRef.current.getTracks().forEach(track => track.stop());
            screenStreamRef.current = null;
        }
        cameraVideoTrackRef.current = null;

        if (currentCall.current) {
            currentCall.current.close();
            currentCall.current = null;
        }
        if (localStreamRef.current) {
            localStreamRef.current.getTracks().forEach(track => track.stop());
            localStreamRef.current = null;
        }

        resetCallState(statusMessage);

        if (statusMessage) {
            showTransientStatus(statusMessage);
        }
    }, [clearCallTimeout, resetCallState, showTransientStatus, socket]);

    // Initialize Peer
    useEffect(() => {
        if (!currentUser) return;

        const accessToken = getAccessToken();
        if (!accessToken) return;

        let mounted = true;
        let newPeer: Peer | null = null;

        const bootstrapRealtime = async () => {
            const twilioIceServers = await getTwilioIceServers(API_URL, accessToken);
            const activeIceServers = twilioIceServers || fallbackIceServers;

            if (!mounted) return;

            newPeer = new Peer(currentUser._id, {
                host: peerHost,
                ...(peerPort ? { port: peerPort } : {}),
                secure: isSecureConnection,
                path: '/peerjs',
                config: {
                    iceServers: activeIceServers,
                },
            });
            setPeer(newPeer);

            newPeer.on('call', (call) => {
                currentCall.current = call;

                if (localStreamRef.current) {
                    call.answer(localStreamRef.current);
                }

                call.on('stream', (userVideoStream) => {
                    setRemoteStream(userVideoStream);
                });
                call.on('close', () => {
                    endCallLocally();
                });
            });
        };

        void bootstrapRealtime();

        return () => {
            mounted = false;
            newPeer?.destroy();
        };
    }, [
        currentUser,
        API_URL,
        peerHost,
        peerPort,
        isSecureConnection,
        fallbackIceServers,
        endCallLocally,
        setRemoteStream,
    ]);

    // Socket call & screen-sharing signaling listeners
    useEffect(() => {
        if (!socket) return;

        const handleIncomingCall = (data: CallData) => {
            setIncomingCall(data);
        };

        const handleCallRejected = () => {
            endCallLocally('Đối phương đã từ chối cuộc gọi.');
        };

        const handleCallEnded = () => {
            endCallLocally();
        };

        const handleCallMissed = (data: { callerId?: string }) => {
            const isCaller = currentUser && data?.callerId === currentUser._id;
            endCallLocally(
                isCaller
                    ? 'Không có phản hồi — Cuộc gọi đã tự kết thúc sau 40 giây.'
                    : 'Bạn có một cuộc gọi nhỡ.'
            );
        };

        const handlePartnerScreenShareStarted = () => {
            setIsPartnerScreenSharing(true);
        };

        const handlePartnerScreenShareStopped = () => {
            setIsPartnerScreenSharing(false);
        };

        socket.on('incoming_call', handleIncomingCall);
        socket.on('call_rejected', handleCallRejected);
        socket.on('call_ended', handleCallEnded);
        socket.on('call_missed', handleCallMissed);
        socket.on('partner_screen_share_started', handlePartnerScreenShareStarted);
        socket.on('partner_screen_share_stopped', handlePartnerScreenShareStopped);

        return () => {
            socket.off('incoming_call', handleIncomingCall);
            socket.off('call_rejected', handleCallRejected);
            socket.off('call_ended', handleCallEnded);
            socket.off('call_missed', handleCallMissed);
            socket.off('partner_screen_share_started', handlePartnerScreenShareStarted);
            socket.off('partner_screen_share_stopped', handlePartnerScreenShareStopped);
        };
    }, [socket, currentUser, setIncomingCall, endCallLocally, setIsPartnerScreenSharing]);

    // Cleanup timers on unmount
    useEffect(() => {
        return () => {
            clearCallTimeout();
            if (statusClearTimerRef.current) {
                clearTimeout(statusClearTimerRef.current);
            }
        };
    }, [clearCallTimeout]);

    const getMedia = useCallback(async (video: boolean) => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ video, audio: true });
            setLocalStream(stream);
            localStreamRef.current = stream;
            cameraVideoTrackRef.current = stream.getVideoTracks()[0] || null;
            return stream;
        } catch (err) {
            console.error("Failed to get media", err);
            showTransientStatus('Không thể truy cập Micro/Camera. Vui lòng kiểm tra quyền trình duyệt.');
            return null;
        }
    }, [setLocalStream, showTransientStatus]);

    const callUser = async (receiver: User, type: 'audio' | 'video') => {
        if (!currentUser || !socket || !peer) return;

        const stream = await getMedia(type === 'video');
        if (!stream) return;

        setOutgoingCall(receiver._id, type);

        // Clear any stale call_accepted listener before attaching a new one
        socket.off('call_accepted');

        socket.emit('request_call', {
            callerName: currentUser.fullname,
            callerAvatar: currentUser.avatar || '',
            receiverId: receiver._id,
            type,
        });

        // Client-side 40s fallback timeout (synced with server 40s timeout)
        clearCallTimeout();
        callTimeoutRef.current = setTimeout(() => {
            endCallLocally('Không có phản hồi — Cuộc gọi đã tự kết thúc sau 40 giây.');
        }, CALL_TIMEOUT_MS + 1500);

        socket.once('call_accepted', () => {
            clearCallTimeout();
            setCallAccepted(true);
            const call = peer.call(receiver._id, stream);
            currentCall.current = call;

            call.on('stream', (userVideoStream) => {
                setRemoteStream(userVideoStream);
            });

            call.on('close', () => {
                endCallLocally();
            });
        });
    };

    const answerCall = async () => {
        if (!callerEnv || !socket) return;

        const stream = await getMedia(callerEnv.type === 'video');
        if (!stream) return;

        setCallAccepted(true);

        socket.emit('accept_call', {
            callerId: callerEnv.callerId,
        });
    };

    const rejectCall = () => {
        if (!callerEnv || !socket || !currentUser) return;
        socket.emit('reject_call', {
            callerId: callerEnv.callerId,
        });
        endCallLocally();
    };

    const leaveCall = () => {
        if (socket && currentPartnerId) {
            if (isScreenSharing) {
                socket.emit('screen_share_stopped', { toUserId: currentPartnerId });
            }
            socket.emit('end_call', {
                toUserId: currentPartnerId,
            });
        }
        endCallLocally();
    };

    const toggleAudio = () => {
        if (localStreamRef.current) {
            const tracks = localStreamRef.current.getAudioTracks();
            if (tracks.length === 0) return;
            const nextEnabled = !tracks[0].enabled;
            tracks.forEach(track => {
                track.enabled = nextEnabled;
            });
            setIsMuted(!nextEnabled);
            setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
        }
    };

    const toggleVideo = () => {
        if (localStreamRef.current) {
            const tracks = localStreamRef.current.getVideoTracks();
            if (tracks.length === 0) return;
            const nextEnabled = !tracks[0].enabled;
            tracks.forEach(track => {
                track.enabled = nextEnabled;
            });
            setIsCameraOff(!nextEnabled);
            setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
        }
    };

    // Task 3.4: Screen Sharing using RTCRtpSender.replaceTrack (zero call interruption)
    const stopScreenShare = useCallback(async () => {
        if (screenStreamRef.current) {
            screenStreamRef.current.getTracks().forEach(track => track.stop());
            screenStreamRef.current = null;
        }

        const cameraTrack = cameraVideoTrackRef.current;
        const pc = currentCall.current?.peerConnection;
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
        if (!currentCall.current?.peerConnection || !navigator.mediaDevices?.getDisplayMedia) {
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

            const pc = currentCall.current.peerConnection;
            const videoSender = pc.getSenders().find((s) => s.track?.kind === 'video');
            if (videoSender) {
                await videoSender.replaceTrack(screenTrack);
            }

            const audioTracks = localStreamRef.current ? localStreamRef.current.getAudioTracks() : [];
            const combinedPreview = new MediaStream([...audioTracks, screenTrack]);
            localStreamRef.current = combinedPreview;
            setLocalStream(combinedPreview);

            screenTrack.onended = () => {
                void stopScreenShare();
            };

            setIsScreenSharing(true);
            if (socket && currentPartnerId) {
                socket.emit('screen_share_started', { toUserId: currentPartnerId });
            }
        } catch (err: any) {
            if (err?.name !== 'NotAllowedError') {
                console.error('Screen share failed:', err);
                showTransientStatus('Không thể bắt đầu chia sẻ màn hình.');
            }
        }
    }, [currentPartnerId, setIsScreenSharing, setLocalStream, showTransientStatus, socket, stopScreenShare]);

    const toggleScreenShare = useCallback(() => {
        if (isScreenSharing) {
            void stopScreenShare();
        } else {
            void startScreenShare();
        }
    }, [isScreenSharing, startScreenShare, stopScreenShare]);

    return {
        localStream,
        remoteStream,
        receivingCall,
        isCalling,
        callerEnv,
        callAccepted,
        activeCallType,
        callStatusMessage,
        isMuted,
        isCameraOff,
        isScreenSharing,
        isPartnerScreenSharing,
        callUser,
        answerCall,
        rejectCall,
        leaveCall,
        toggleAudio,
        toggleVideo,
        toggleScreenShare,
    };
};
