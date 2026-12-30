export const CALL_TIMEOUT_MS = 40000;
export const ICE_FETCH_TIMEOUT_MS = 3500;

export const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

export const isValidIceServer = (value: unknown): value is RTCIceServer => {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as RTCIceServer;
  if (!candidate.urls) return false;
  return typeof candidate.urls === 'string' || Array.isArray(candidate.urls);
};

export const parseIceServers = (): RTCIceServer[] => {
  const raw = process.env.REACT_APP_WEBRTC_ICE_SERVERS;
  if (!raw) return DEFAULT_ICE_SERVERS;

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_ICE_SERVERS;
    const validIceServers = parsed.filter(isValidIceServer);
    return validIceServers.length > 0 ? validIceServers : DEFAULT_ICE_SERVERS;
  } catch {
    return DEFAULT_ICE_SERVERS;
  }
};

export const getTwilioIceServers = async (
  apiUrl: string,
  accessToken: string
): Promise<RTCIceServer[] | null> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ICE_FETCH_TIMEOUT_MS);

  try {
    const response = await fetch(`${apiUrl}/api/webrtc/ice-servers`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      signal: controller.signal,
    });

    if (!response.ok) return null;

    const data = (await response.json()) as { iceServers?: unknown[] };
    if (!Array.isArray(data?.iceServers)) return null;

    const validIceServers = data.iceServers.filter(isValidIceServer);
    return validIceServers.length > 0 ? validIceServers : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
};

export const parsePeerEndpoint = (realtimeUrl: string) => {
  const urlObj = new URL(realtimeUrl);
  const isSecureConnection = urlObj.protocol === 'https:';
  const peerPort = urlObj.port
    ? parseInt(urlObj.port, 10)
    : isSecureConnection
      ? 443
      : 80;
  return {
    peerHost: urlObj.hostname,
    peerPort,
    isSecureConnection,
  };
};

export const getErrorName = (err: unknown): string => {
  if (err && typeof err === 'object' && 'name' in err) {
    return String((err as { name?: unknown }).name || '');
  }
  return '';
};

export const acquireUserMediaWithFallback = async (
  video: boolean,
  onFallbackToAudioOnly: () => void
): Promise<{ stream: MediaStream | null; errorMessage?: string }> => {
  if (!navigator.mediaDevices?.getUserMedia) {
    return {
      stream: null,
      errorMessage: 'Trình duyệt không hỗ trợ gọi thoại/video (cần HTTPS hoặc localhost).',
    };
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video, audio: true });
    return { stream };
  } catch (err: unknown) {
    const errName = getErrorName(err);
    const isCameraBusyOrMissing =
      video &&
      [
        'NotReadableError',
        'NotFoundError',
        'OverconstrainedError',
        'AbortError',
        'TrackStartError',
      ].includes(errName);

    if (isCameraBusyOrMissing) {
      try {
        const audioOnlyStream = await navigator.mediaDevices.getUserMedia({
          video: false,
          audio: true,
        });
        onFallbackToAudioOnly();
        return { stream: audioOnlyStream };
      } catch (audioErr) {
        console.error('[WebRTC] Audio fallback also failed:', audioErr);
      }
    }

    console.error('[WebRTC] Failed to get media:', err);
    const errorMessage =
      errName === 'NotAllowedError'
        ? 'Bạn đã chặn quyền truy cập Micro/Camera. Vui lòng cấp quyền trên thanh địa chỉ trình duyệt.'
        : errName === 'NotFoundError'
          ? 'Không tìm thấy thiết bị Micro/Camera trên máy của bạn.'
          : 'Không thể truy cập Micro/Camera. Vui lòng kiểm tra thiết bị hoặc quyền trình duyệt.';
    return { stream: null, errorMessage };
  }
};
