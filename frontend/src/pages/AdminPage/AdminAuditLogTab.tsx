import React, { useEffect, useState } from 'react';
import api from '../../api/axios';
import images from '../../assets/images';
import { toast } from '../../stores/toastStore';
import { getApiErrorMessage } from '../../utils/errorUtils';

interface AuditLogEntry {
  _id: string;
  action: string;
  targetType: string;
  targetId: string;
  reason?: string;
  createdAt: string;
  actor?: {
    _id: string;
    username: string;
    fullname: string;
    avatar?: string;
  } | null;
}

const ACTION_LABELS: Record<string, string> = {
  delete_post: 'Xóa bài viết',
  suspend_user: 'Khóa tài khoản',
  unsuspend_user: 'Mở khóa tài khoản',
  verify_user: 'Cấp tích xanh',
  unverify_user: 'Gỡ tích xanh',
  resolve_report: 'Đóng báo cáo',
  dismiss_report: 'Bỏ qua báo cáo',
};

const AdminAuditLogTab: React.FC = () => {
  const [actionFilter, setActionFilter] = useState('all');
  const [logsState, setLogsState] = useState<{ key: string; items: AuditLogEntry[] }>({
    key: '',
    items: [],
  });

  const requestKey = `logs:${actionFilter}`;
  const isLoading = logsState.key !== requestKey;
  const logs = isLoading ? [] : logsState.items;

  useEffect(() => {
    let cancelled = false;
    void api
      .get('/api/admin/audit-logs', { params: { action: actionFilter, limit: 60 } })
      .then((res) => {
        if (!cancelled) {
          setLogsState({
            key: requestKey,
            items: Array.isArray(res.data?.logs) ? res.data.logs : [],
          });
        }
      })
      .catch((err) => {
        if (!cancelled) {
          toast.error(getApiErrorMessage(err, 'Không thể tải nhật ký kiểm duyệt.'));
          setLogsState({ key: requestKey, items: [] });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [requestKey, actionFilter]);

  return (
    <div className="adminReportsSection">
      <div className="reportFilterRow">
        {[
          { key: 'all', label: 'Tất cả' },
          { key: 'delete_post', label: 'Xóa bài' },
          { key: 'suspend_user', label: 'Khóa TK' },
          { key: 'verify_user', label: 'Tích xanh' },
          { key: 'resolve_report', label: 'Báo cáo' },
        ].map((item) => (
          <button
            key={item.key}
            type="button"
            className={actionFilter === item.key ? 'active' : ''}
            onClick={() => setActionFilter(item.key)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <p className="adminEmpty">Đang tải nhật ký kiểm duyệt...</p>
      ) : logs.length === 0 ? (
        <p className="adminEmpty">Chưa có bản ghi kiểm duyệt nào.</p>
      ) : (
        <div className="adminUsersList">
          {logs.map((entry) => (
            <div className="adminUserRow auditLogRow" key={entry._id}>
              <div className="adminUserIdentity">
                <img
                  src={entry.actor?.avatar || images.avatar}
                  alt={entry.actor?.fullname || 'Admin'}
                />
                <div>
                  <strong>
                    {entry.actor?.fullname || 'Admin'}{' '}
                    <span className="roleTag">{ACTION_LABELS[entry.action] || entry.action}</span>
                  </strong>
                  <span>
                    @{entry.actor?.username || 'admin'} • Đối tượng: {entry.targetType} (
                    {entry.targetId.slice(-6)}) •{' '}
                    {new Date(entry.createdAt).toLocaleString('vi-VN')}
                  </span>
                  {entry.reason && <span className="auditReasonLine">Lý do: {entry.reason}</span>}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default AdminAuditLogTab;
