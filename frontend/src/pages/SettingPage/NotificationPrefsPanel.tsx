import { useState } from 'react';
import api from '../../api/axios';
import { toast } from '../../stores/toastStore';
import { NotificationPreferences } from '../../types/notification';
import { getApiErrorMessage } from '../../utils/errorUtils';

const PREF_ROWS: Array<{ key: keyof NotificationPreferences; label: string; desc: string }> = [
  { key: 'likes', label: 'Lượt thích bài viết', desc: 'Khi có người thả tim bài viết của bạn' },
  {
    key: 'comments',
    label: 'Bình luận & Đăng lại',
    desc: 'Bình luận mới, trả lời bình luận và repost bài viết',
  },
  {
    key: 'follows',
    label: 'Theo dõi & Yêu cầu theo dõi',
    desc: 'Khi có người theo dõi hoặc gửi yêu cầu theo dõi',
  },
  {
    key: 'mentions',
    label: 'Lượt nhắc đến (@mention)',
    desc: 'Khi được nhắc tên trong bài viết hoặc nhóm chat',
  },
  {
    key: 'stories',
    label: 'Cảm xúc tin 24h',
    desc: 'Khi có người thả cảm xúc vào Story 24h của bạn',
  },
  { key: 'groups', label: 'Nhóm trò chuyện', desc: 'Khi bạn được mời thêm vào nhóm mới' },
];

const DEFAULT_PREFS: NotificationPreferences = {
  likes: true,
  comments: true,
  follows: true,
  mentions: true,
  stories: true,
  groups: true,
};

const NotificationPrefsPanel = () => {
  const [expanded, setExpanded] = useState(false);
  const [prefs, setPrefs] = useState<NotificationPreferences>(DEFAULT_PREFS);
  const [loading, setLoading] = useState(false);
  const [savingKey, setSavingKey] = useState<string | null>(null);

  const loadPrefs = async () => {
    setLoading(true);
    try {
      const res = await api.get('/api/users/notification-preferences');
      if (res.data?.preferences) {
        setPrefs({ ...DEFAULT_PREFS, ...res.data.preferences });
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể tải cài đặt thông báo.'));
    } finally {
      setLoading(false);
    }
  };

  const handleToggleOpen = () => {
    const next = !expanded;
    setExpanded(next);
    if (next) void loadPrefs();
  };

  const handleTogglePref = async (key: keyof NotificationPreferences) => {
    const previous = prefs[key];
    const nextVal = !previous;
    setPrefs((prev) => ({ ...prev, [key]: nextVal }));
    setSavingKey(key);
    try {
      const res = await api.patch('/api/users/notification-preferences', { [key]: nextVal });
      if (res.data?.preferences) {
        setPrefs({ ...DEFAULT_PREFS, ...res.data.preferences });
      }
    } catch (err) {
      setPrefs((prev) => ({ ...prev, [key]: previous }));
      toast.error(getApiErrorMessage(err, 'Không thể lưu tùy chọn thông báo.'));
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <>
      <div className={`settingItem ${expanded ? 'expanded' : ''}`} onClick={handleToggleOpen}>
        <div className="itemInfo">
          <span className="itemTitle">Tùy chỉnh loại thông báo</span>
          <span className="itemDesc">
            Bật hoặc tắt thông báo theo từng nhóm (thích, bình luận, nhắc đến, story, nhóm)
          </span>
        </div>
        <i className={`fa-solid ${expanded ? 'fa-chevron-down' : 'fa-chevron-right'}`}></i>
      </div>

      {expanded && (
        <div className="sessionsPanelBox">
          {loading ? (
            <p className="safetyEmptyText">Đang tải cài đặt thông báo...</p>
          ) : (
            <div className="sessionsList">
              {PREF_ROWS.map((row) => {
                const enabled = prefs[row.key];
                return (
                  <div className="sessionRow" key={row.key}>
                    <div className="sessionIdentity">
                      <div className="sessionMeta">
                        <div className="sessionTitleRow">
                          <strong>{row.label}</strong>
                        </div>
                        <span className="sessionSubtext">{row.desc}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={enabled}
                      aria-label={row.label}
                      disabled={savingKey === row.key}
                      className={`settingToggleSwitch ${enabled ? 'isOn' : ''}`}
                      onClick={() => void handleTogglePref(row.key)}
                    >
                      <span className="toggleKnob" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </>
  );
};

export default NotificationPrefsPanel;
