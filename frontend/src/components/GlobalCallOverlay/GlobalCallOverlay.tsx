import { useEffect, useRef, useState } from 'react';
import { useWebRTC } from '../../hooks/useWebRTC';
import IncomingCallModal from '../IncomingCallModal/IncomingCallModal';
import images from '../../assets/images';
import './GlobalCallOverlay.scss';

const safePlay = (element: HTMLMediaElement | null) => {
    if (!element) return;
    const playPromise = element.play();
    if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
            // Browser autoplay policy fallback; user interaction will resume playback.
        });
    }
};

const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

const GlobalCallOverlay = () => {
    const {
        localStream,
        remoteStream,
        receivingCall,
        isCalling,
        callerEnv,
        callAccepted,
        activeCallType,
        partnerName,
        partnerAvatar,
        isMuted,
        isCameraOff,
        isScreenSharing,
        isPartnerScreenSharing,
        answerCall,
        rejectCall,
        leaveCall,
        toggleAudio,
        toggleVideo,
        toggleScreenShare,
    } = useWebRTC();

    const localMediaRef = useRef<HTMLVideoElement | null>(null);
    const remoteMediaRef = useRef<HTMLVideoElement | null>(null);
    const remoteAudioRef = useRef<HTMLAudioElement | null>(null);

    const [isExpanded, setIsExpanded] = useState(false);
    const [elapsedSeconds, setElapsedSeconds] = useState(0);

    const isVideoCall = Boolean(
        activeCallType === 'video' ||
        callerEnv?.type === 'video' ||
        (localStream && localStream.getVideoTracks().length > 0) ||
        (remoteStream && remoteStream.getVideoTracks().length > 0)
    );

    const hasLocalVideo = Boolean(localStream && localStream.getVideoTracks().length > 0 && !isCameraOff);
    const hasRemoteVideo = Boolean(remoteStream && remoteStream.getVideoTracks().length > 0);

    // Call duration timer
    useEffect(() => {
        if (!callAccepted) {
            setElapsedSeconds(0);
            setIsExpanded(false);
            return;
        }
        const timer = setInterval(() => {
            setElapsedSeconds((prev) => prev + 1);
        }, 1000);
        return () => clearInterval(timer);
    }, [callAccepted]);

    // Always re-attach localStream when the <video> mounts (fixes black videoLocal race condition!)
    useEffect(() => {
        const videoEl = localMediaRef.current;
        if (videoEl) {
            videoEl.srcObject = localStream;
            if (localStream) {
                safePlay(videoEl);
            }
        }
    }, [localStream, callAccepted, isVideoCall, isExpanded]);

    // Always re-attach remoteStream to either <video> (video call) OR <audio> (audio-only call) — prevents double-audio echo!
    useEffect(() => {
        if (isVideoCall) {
            const remoteVideoEl = remoteMediaRef.current;
            if (remoteVideoEl) {
                remoteVideoEl.srcObject = remoteStream;
                if (remoteStream) {
                    safePlay(remoteVideoEl);
                }
            }
        } else {
            const remoteAudioEl = remoteAudioRef.current;
            if (remoteAudioEl) {
                remoteAudioEl.srcObject = remoteStream;
                if (remoteStream) {
                    safePlay(remoteAudioEl);
                }
            }
        }
    }, [remoteStream, callAccepted, isVideoCall, isExpanded]);

    const showCallDock = isCalling || callAccepted;

    return (
        <>
            <IncomingCallModal
                isVisible={Boolean(receivingCall && callerEnv && !callAccepted)}
                callerEnv={callerEnv}
                onAccept={() => void answerCall()}
                onReject={rejectCall}
            />

            {showCallDock && (
                <div
                    className={`globalCallDock ${isVideoCall && callAccepted ? 'videoMode' : 'audioMode'} ${
                        isExpanded ? 'expanded' : ''
                    } ${isPartnerScreenSharing ? 'screenShareMode' : ''}`}
                    role='dialog'
                    aria-label='Cuộc gọi đang diễn ra'
                >
                    <div className='globalCallHeader'>
                        <div className='callPartnerInfo'>
                            <img
                                src={partnerAvatar || callerEnv?.callerAvatar || images.avaFriend}
                                alt={partnerName || 'Người dùng'}
                                className='callPartnerAvatar'
                            />
                            <div className='callPartnerMeta'>
                                <span className='callPartnerName'>
                                    {partnerName || callerEnv?.callerName || 'Người dùng'}
                                </span>
                                <span className='callStateText'>
                                    {isCalling && !callAccepted ? (
                                        <>
                                            <span className='ringingDot' />
                                            Đang gọi {activeCallType === 'video' ? 'video' : 'thoại'}...
                                        </>
                                    ) : isScreenSharing ? (
                                        '🖥️ Bạn đang chia sẻ màn hình'
                                    ) : isPartnerScreenSharing ? (
                                        '🖥️ Đối phương đang chia sẻ màn hình'
                                    ) : (
                                        `Đang kết nối • ${formatDuration(elapsedSeconds)}`
                                    )}
                                </span>
                            </div>
                        </div>

                        {callAccepted && isVideoCall && (
                            <button
                                type='button'
                                className='expandToggleBtn'
                                onClick={() => setIsExpanded((prev) => !prev)}
                                title={isExpanded ? 'Thu nhỏ khung gọi' : 'Phóng to khung gọi'}
                                aria-label={isExpanded ? 'Thu nhỏ khung gọi' : 'Phóng to khung gọi'}
                            >
                                <i className={`fa-solid ${isExpanded ? 'fa-compress' : 'fa-expand'}`} />
                            </button>
                        )}
                    </div>

                    {callAccepted && isVideoCall && (
                        <div className={`videoCallPanel ${isPartnerScreenSharing ? 'screenShareMode' : ''}`}>
                            {isPartnerScreenSharing && (
                                <span className='screenShareBadge'>
                                    <i className='fa-solid fa-desktop' /> Đang chia sẻ màn hình
                                </span>
                            )}

                            <video
                                ref={remoteMediaRef}
                                autoPlay
                                playsInline
                                className={`videoRemote ${!hasRemoteVideo ? 'audioOnlyFallback' : ''}`}
                            />

                            {!hasRemoteVideo && (
                                <div className='remoteVideoPlaceholder'>
                                    <img
                                        src={partnerAvatar || callerEnv?.callerAvatar || images.avaFriend}
                                        alt={partnerName || 'Người dùng'}
                                    />
                                    <span>Đối phương đang tắt camera</span>
                                </div>
                            )}

                            <video
                                ref={localMediaRef}
                                autoPlay
                                playsInline
                                muted
                                className={`videoLocal ${!hasLocalVideo ? 'hiddenLocalVideo' : ''}`}
                            />
                        </div>
                    )}

                    {/* Audio element is only mounted for audio-only calls to prevent double-audio echo during video calls */}
                    {callAccepted && !isVideoCall && <audio ref={remoteAudioRef} autoPlay />}

                    <div className='globalCallControls'>
                        {callAccepted && (
                            <>
                                <button
                                    type='button'
                                    className={`callControlBtn ${isMuted ? 'toggledOff' : ''}`}
                                    onClick={toggleAudio}
                                    title={isMuted ? 'Bật micro' : 'Tắt micro'}
                                    aria-label={isMuted ? 'Bật micro' : 'Tắt micro'}
                                >
                                    <i className={`fa-solid ${isMuted ? 'fa-microphone-slash' : 'fa-microphone'}`} />
                                </button>

                                {isVideoCall && (
                                    <>
                                        <button
                                            type='button'
                                            className={`callControlBtn ${isCameraOff ? 'toggledOff' : ''}`}
                                            onClick={toggleVideo}
                                            title={isCameraOff ? 'Bật camera' : 'Tắt camera'}
                                            aria-label={isCameraOff ? 'Bật camera' : 'Tắt camera'}
                                        >
                                            <i className={`fa-solid ${isCameraOff ? 'fa-video-slash' : 'fa-video'}`} />
                                        </button>

                                        <button
                                            type='button'
                                            className={`callControlBtn ${isScreenSharing ? 'screenActive' : ''}`}
                                            onClick={toggleScreenShare}
                                            title={isScreenSharing ? 'Dừng chia sẻ màn hình' : 'Chia sẻ màn hình'}
                                            aria-label={isScreenSharing ? 'Dừng chia sẻ màn hình' : 'Chia sẻ màn hình'}
                                        >
                                            <i className='fa-solid fa-desktop' />
                                        </button>
                                    </>
                                )}
                            </>
                        )}

                        <button
                            type='button'
                            className='callControlBtn endCall'
                            onClick={leaveCall}
                            title={callAccepted ? 'Kết thúc cuộc gọi' : 'Hủy cuộc gọi'}
                            aria-label={callAccepted ? 'Kết thúc cuộc gọi' : 'Hủy cuộc gọi'}
                        >
                            <i className='fa-solid fa-phone-slash' />
                            <span>{callAccepted ? 'Kết thúc' : 'Hủy cuộc gọi'}</span>
                        </button>
                    </div>
                </div>
            )}
        </>
    );
};

export default GlobalCallOverlay;
