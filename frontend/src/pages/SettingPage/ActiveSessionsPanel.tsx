import { useState } from 'react';
import api from '../../api/axios';
import { toast } from '../../stores/toastStore';
import { getApiErrorMessage } from '../../utils/errorUtils';

export interface ActiveSessionItem {
  sessionId: string;
  deviceName: string;
  ip: string;
  createdAt: string;
  lastActiveAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

interface ActiveSessionsPanelProps {
  onCurrentSessionRevoked: () => void | Promise<void>;
}

const formatRelativeTime = (isoDate: string): string => {
  const ts = new Date(isoDate).getTime();
  if (!Number.isFinite(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Vừa hoạt động';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} phút trước`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} giờ trước`;
  const days = Math.floor(diffSec / 86400);
  if (days < 7) return `${days} ngày trước`;
  return new Date(ts).toLocaleDateString('vi-VN');
};

const pickDeviceIcon = (deviceName: string): string => {
  if (/iPhone|Android/i.test(deviceName)) return 'fa-mobile-screen-button';
  if (/iPad/i.test(deviceName)) return 'fa-tablet-screen-button';
  return 'fa-desktop';
};

const ActiveSessionsPanel = ({ onCurrentSessionRevoked }: ActiveSessionsPanelProps) => {
  const [expanded, setExpanded] = useState(false);
  const [sessions, setSessions] = useState<ActiveSessionItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [revokingOthers, setRevokingOthers] = useState(false);

  const loadSessions = async () => {
    setLoading(true);
    try {
      const res = await api.get('/api/users/sessions');
      setSessions(Array.isArray(res.data?.sessions) ? res.data.sessions : []);
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Không thể tải danh sách thiết bị đang đăng nhập.'));
    } finally {
      setLoading(false);
    }
  };

  const handleToggle = () => {
    const nextOpen = !expanded;
    setExpanded(nextOpen);
    if (nextOpen) {
      void loadSessions();
    }
  };

  const handleRevokeOne = async (session: ActiveSessionItem) => {
    setRevokingId(session.sessionId);
    try {
      const res = await api.delete(`/api/users/sessions/${encodeURIComponent(session.sessionId)}`);
      if (res.data?.isCurrentRevoked || session.isCurrent) {
        toast.info('Đã đăng xuất phiên hiện tại.');
        await onCurrentSessionRevoked();
        return;
      }
      setSessions((prev) => prev.filter((item) => item.sessionId !== session.sessionId));
      toast.success(`Đã đăng xuất khỏi ${session.deviceName}.`);
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Không thể đăng xuất thiết bị này.'));
    } finally {
      setRevokingId(null);
    }
  };

  const handleRevokeAllOthers = async () => {
    setRevokingOthers(true);
    try {
      const res = await api.delete('/api/users/sessions');
      setSessions((prev) => prev.filter((item) => item.isCurrent));
      toast.success(res.data?.message || 'Đã đăng xuất tất cả thiết bị khác.');
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Không thể đăng xuất các thiết bị khác.'));
    } finally {
      setRevokingOthers(false);
    }
  };

  const otherDevicesCount = sessions.filter((s) => !s.isCurrent).length;

  return (
    <>
      <div className={`settingItem ${expanded ? 'expanded' : ''}`} onClick={handleToggle}>
        <div className="itemInfo">
          <span className="itemTitle">Thiết bị đang đăng nhập</span>
          <span className="itemDesc">
            Xem danh sách thiết bị hoạt động và đăng xuất từ xa từng máy
          </span>
        </div>
        <i className={`fa-solid ${expanded ? 'fa-chevron-down' : 'fa-chevron-right'}`}></i>
      </div>

      {expanded && (
        <div className="sessionsPanelBox">
          {loading ? (
            <p className="safetyEmptyText">Đang tải danh sách thiết bị...</p>
          ) : sessions.length === 0 ? (
            <p className="safetyEmptyText">Chưa ghi nhận phiên thiết bị nào.</p>
          ) : (
            <>
              <div className="sessionsList">
                {sessions.map((session) => (
                  <div
                    className={`sessionRow ${session.isCurrent ? 'current' : ''}`}
                    key={session.sessionId}
                  >
                    <div className="sessionIdentity">
                      <div className="sessionDeviceIcon">
                        <i className={`fa-solid ${pickDeviceIcon(session.deviceName)}`}></i>
                      </div>
                      <div className="sessionMeta">
                        <div className="sessionTitleRow">
                          <strong>{session.deviceName}</strong>
                          {session.isCurrent && <span className="currentBadge">Thiết bị này</span>}
                        </div>
                        <span className="sessionSubtext">
                          {formatRelativeTime(session.lastActiveAt)}
                          {session.ip ? ` · IP ${session.ip}` : ''}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      className={`sessionRevokeBtn ${session.isCurrent ? 'muted' : ''}`}
                      disabled={revokingId === session.sessionId}
                      onClick={() => void handleRevokeOne(session)}
                    >
                      {revokingId === session.sessionId ? 'Đang xử lý...' : 'Đăng xuất'}
                    </button>
                  </div>
                ))}
              </div>

              {otherDevicesCount > 0 && (
                <div className="sessionsFooter">
                  <button
                    type="button"
                    className="revokeAllOthersBtn"
                    disabled={revokingOthers}
                    onClick={() => void handleRevokeAllOthers()}
                  >
                    <i className="fa-solid fa-shield-halved"></i>
                    <span>
                      {revokingOthers
                        ? 'Đang thu hồi...'
                        : `Đăng xuất tất cả ${otherDevicesCount} thiết bị khác`}
                    </span>
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </>
  );
};

export default ActiveSessionsPanel;
