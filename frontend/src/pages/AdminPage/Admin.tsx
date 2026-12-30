import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../api/axios';
import { useAuth } from '../../contexts/AuthContext';
import NotFoundState from '../../components/NotFoundState/NotFoundState';
import VerifiedBadge from '../../components/VerifiedBadge/VerifiedBadge';
import { toast } from '../../stores/toastStore';
import images from '../../assets/images';
import { getApiErrorMessage } from '../../utils/errorUtils';
import './Admin.scss';

type AdminTab = 'overview' | 'reports' | 'users';

interface OverviewStats {
    totalUsers: number;
    totalPosts: number;
    totalComments: number;
    totalMessages: number;
    pendingReports: number;
    verifiedUsers: number;
    suspendedUsers: number;
}

interface DailyPoint {
    key: string;
    label: string;
    users: number;
    posts: number;
}

interface AdminReport {
    _id: string;
    targetType: 'post' | 'user';
    targetId: string;
    reason: string;
    details?: string;
    status: 'pending' | 'reviewed' | 'resolved' | 'dismissed';
    createdAt: string;
    reporter?: { username: string; fullname: string; avatar?: string };
    targetPreview?: {
        content?: string;
        quoteText?: string;
        user?: { username?: string; fullname?: string };
        username?: string;
        fullname?: string;
        isSuspended?: boolean;
        authorUsername?: string;
        deleted?: boolean;
    } | null;
}

interface AdminUserRow {
    _id: string;
    username: string;
    fullname: string;
    email?: string;
    avatar?: string;
    role?: 'user' | 'admin';
    isVerifiedBadge?: boolean;
    isSuspended?: boolean;
    createdAt?: string;
}

const REASON_LABELS: Record<string, string> = {
    spam: 'Spam / Quảng cáo',
    harassment: 'Quấy rối / Bắt nạt',
    hate_speech: 'Ngôn từ thù ghét',
    inappropriate: 'Nội dung nhạy cảm',
    misinformation: 'Thông tin sai lệch',
    other: 'Lý do khác',
};

const Admin: React.FC = () => {
    const { user } = useAuth();
    const navigate = useNavigate();

    const [activeTab, setActiveTab] = useState<AdminTab>('overview');
    const [overview, setOverview] = useState<OverviewStats | null>(null);
    const [dailyActivity, setDailyActivity] = useState<DailyPoint[]>([]);
    const [reports, setReports] = useState<AdminReport[]>([]);
    const [reportStatusFilter, setReportStatusFilter] = useState<string>('pending');
    const [adminUsers, setAdminUsers] = useState<AdminUserRow[]>([]);
    const [userSearch, setUserSearch] = useState('');
    const [isLoading, setIsLoading] = useState(false);

    const isAdmin = user?.role === 'admin';

    const fetchOverview = useCallback(async () => {
        if (!isAdmin) return;
        setIsLoading(true);
        try {
            const res = await api.get('/api/admin/stats');
            setOverview(res.data?.overview || null);
            setDailyActivity(res.data?.dailyActivity || []);
        } catch (err: unknown) {
            toast.error(getApiErrorMessage(err, 'Không thể tải thống kê quản trị.'));
        } finally {
            setIsLoading(false);
        }
    }, [isAdmin]);

    const fetchReports = useCallback(async (statusFilter: string) => {
        if (!isAdmin) return;
        setIsLoading(true);
        try {
            const res = await api.get('/api/admin/reports', { params: { status: statusFilter, limit: 50 } });
            setReports(res.data?.reports || []);
        } catch (err: unknown) {
            toast.error(getApiErrorMessage(err, 'Không thể tải danh sách báo cáo.'));
        } finally {
            setIsLoading(false);
        }
    }, [isAdmin]);

    const fetchUsers = useCallback(async (q: string) => {
        if (!isAdmin) return;
        setIsLoading(true);
        try {
            const res = await api.get('/api/admin/users', { params: { q, limit: 50 } });
            setAdminUsers(res.data?.users || []);
        } catch (err: unknown) {
            toast.error(getApiErrorMessage(err, 'Không thể tải danh sách người dùng.'));
        } finally {
            setIsLoading(false);
        }
    }, [isAdmin]);

    useEffect(() => {
        if (!isAdmin) return;
        if (activeTab === 'overview') void fetchOverview();
        if (activeTab === 'reports') void fetchReports(reportStatusFilter);
        if (activeTab === 'users') void fetchUsers(userSearch);
    }, [isAdmin, activeTab, reportStatusFilter, fetchOverview, fetchReports, fetchUsers]);

    if (!isAdmin) {
        return (
            <NotFoundState
                type="page"
                title="Không có quyền truy cập"
                description="Khu vực quản trị này chỉ dành cho tài khoản Quản trị viên (Admin)."
            />
        );
    }

    const handleResolveReport = async (reportId: string, action: 'delete_post' | 'suspend_user' | 'dismiss') => {
        try {
            const res = await api.patch(`/api/admin/reports/${reportId}`, { action });
            toast.success(res.data?.message || 'Đã xử lý báo cáo.');
            void fetchReports(reportStatusFilter);
            void fetchOverview();
        } catch (err: unknown) {
            toast.error(getApiErrorMessage(err, 'Xử lý báo cáo thất bại.'));
        }
    };

    const handleToggleVerified = async (targetUserId: string) => {
        try {
            const res = await api.patch(`/api/admin/users/${targetUserId}/verify`);
            setAdminUsers((prev) =>
                prev.map((u) =>
                    u._id === targetUserId ? { ...u, isVerifiedBadge: res.data?.user?.isVerifiedBadge } : u
                )
            );
            toast.success(res.data?.message || 'Đã cập nhật tích xanh.');
        } catch (err: unknown) {
            toast.error(getApiErrorMessage(err, 'Không thể cập nhật tích xanh.'));
        }
    };

    const handleToggleSuspend = async (targetUserId: string) => {
        try {
            const res = await api.patch(`/api/admin/users/${targetUserId}/suspend`);
            setAdminUsers((prev) =>
                prev.map((u) =>
                    u._id === targetUserId ? { ...u, isSuspended: res.data?.user?.isSuspended } : u
                )
            );
            toast.warning(res.data?.message || 'Đã cập nhật trạng thái tài khoản.');
        } catch (err: unknown) {
            toast.error(getApiErrorMessage(err, 'Không thể cập nhật trạng thái tài khoản.'));
        }
    };

    const maxBarValue = Math.max(
        1,
        ...dailyActivity.map((d) => Math.max(d.users, d.posts))
    );

    return (
        <div className="adminPage">
            <div className="adminContainer">
                <div className="adminHeader">
                    <div>
                        <span className="adminBadge">
                            <i className="fa-solid fa-shield-halved" /> Quản trị hệ thống
                        </span>
                        <h1>Bảng điều khiển Kiểm duyệt BChat</h1>
                    </div>
                    <button type="button" className="adminBackBtn" onClick={() => navigate('/')}>
                        <i className="fa-solid fa-arrow-left" /> Về bảng tin
                    </button>
                </div>

                <div className="adminTabs">
                    <button
                        type="button"
                        className={`adminTabBtn ${activeTab === 'overview' ? 'active' : ''}`}
                        onClick={() => setActiveTab('overview')}
                    >
                        <i className="fa-solid fa-chart-column" /> Tổng quan
                    </button>
                    <button
                        type="button"
                        className={`adminTabBtn ${activeTab === 'reports' ? 'active' : ''}`}
                        onClick={() => setActiveTab('reports')}
                    >
                        <i className="fa-regular fa-flag" /> Báo cáo vi phạm
                        {overview && overview.pendingReports > 0 && (
                            <span className="pendingCountPill">{overview.pendingReports}</span>
                        )}
                    </button>
                    <button
                        type="button"
                        className={`adminTabBtn ${activeTab === 'users' ? 'active' : ''}`}
                        onClick={() => setActiveTab('users')}
                    >
                        <i className="fa-solid fa-users-gear" /> Người dùng &amp; Tích xanh
                    </button>
                </div>

                {activeTab === 'overview' && (
                    <div className="adminOverviewSection">
                        {overview && (
                            <div className="kpiGrid">
                                <div className="kpiCard">
                                    <span className="kpiLabel">Tổng người dùng</span>
                                    <strong className="kpiValue">{overview.totalUsers}</strong>
                                </div>
                                <div className="kpiCard">
                                    <span className="kpiLabel">Tổng bài viết</span>
                                    <strong className="kpiValue">{overview.totalPosts}</strong>
                                </div>
                                <div className="kpiCard">
                                    <span className="kpiLabel">Tổng bình luận</span>
                                    <strong className="kpiValue">{overview.totalComments}</strong>
                                </div>
                                <div className="kpiCard">
                                    <span className="kpiLabel">Tổng tin nhắn</span>
                                    <strong className="kpiValue">{overview.totalMessages}</strong>
                                </div>
                                <div className="kpiCard highlight">
                                    <span className="kpiLabel">Báo cáo chờ duyệt</span>
                                    <strong className="kpiValue">{overview.pendingReports}</strong>
                                </div>
                                <div className="kpiCard">
                                    <span className="kpiLabel">Tích xanh / Đang khóa</span>
                                    <strong className="kpiValue">
                                        {overview.verifiedUsers} / {overview.suspendedUsers}
                                    </strong>
                                </div>
                            </div>
                        )}

                        <div className="activityChartCard">
                            <div className="chartHeader">
                                <h3>Hoạt động 7 ngày gần nhất</h3>
                                <div className="chartLegend">
                                    <span><i className="dot users" /> Người dùng mới</span>
                                    <span><i className="dot posts" /> Bài viết mới</span>
                                </div>
                            </div>
                            <div className="barChartGrid">
                                {dailyActivity.map((day) => (
                                    <div className="barDayCol" key={day.key}>
                                        <div className="barsPair">
                                            <div
                                                className="bar users"
                                                style={{ height: `${Math.max(8, (day.users / maxBarValue) * 120)}px` }}
                                                title={`${day.users} người dùng mới`}
                                            >
                                                <span>{day.users}</span>
                                            </div>
                                            <div
                                                className="bar posts"
                                                style={{ height: `${Math.max(8, (day.posts / maxBarValue) * 120)}px` }}
                                                title={`${day.posts} bài viết mới`}
                                            >
                                                <span>{day.posts}</span>
                                            </div>
                                        </div>
                                        <span className="barLabel">{day.label}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                )}

                {activeTab === 'reports' && (
                    <div className="adminReportsSection">
                        <div className="reportFilterBar">
                            {[
                                { value: 'pending', label: 'Chờ xử lý' },
                                { value: 'resolved', label: 'Đã xử lý' },
                                { value: 'dismissed', label: 'Đã bỏ qua' },
                                { value: 'all', label: 'Tất cả' },
                            ].map((opt) => (
                                <button
                                    key={opt.value}
                                    type="button"
                                    className={`filterPill ${reportStatusFilter === opt.value ? 'active' : ''}`}
                                    onClick={() => setReportStatusFilter(opt.value)}
                                >
                                    {opt.label}
                                </button>
                            ))}
                        </div>

                        {isLoading ? (
                            <p className="adminEmpty">Đang tải danh sách báo cáo...</p>
                        ) : reports.length === 0 ? (
                            <p className="adminEmpty">Không có báo cáo nào trong mục này.</p>
                        ) : (
                            <div className="reportsList">
                                {reports.map((rep) => (
                                    <div className="reportCard" key={rep._id}>
                                        <div className="reportCardTop">
                                            <span className={`reportTypeBadge ${rep.targetType}`}>
                                                {rep.targetType === 'post' ? 'Bài viết' : 'Tài khoản'}
                                            </span>
                                            <span className="reportReason">
                                                {REASON_LABELS[rep.reason] || rep.reason}
                                            </span>
                                            <span className={`reportStatusTag ${rep.status}`}>
                                                {rep.status}
                                            </span>
                                        </div>

                                        <p className="reportMeta">
                                            Người báo cáo: <strong>@{rep.reporter?.username || 'ẩn danh'}</strong>
                                            {rep.details ? ` — "${rep.details}"` : ''}
                                        </p>

                                        {rep.targetPreview ? (
                                            <div className="reportPreviewBox">
                                                {rep.targetType === 'post' ? (
                                                    <>
                                                        <strong>@{rep.targetPreview.user?.username}:</strong>{' '}
                                                        <span>{rep.targetPreview.content || rep.targetPreview.quoteText || '(Bài viết chứa ảnh/media)'}</span>
                                                    </>
                                                ) : (
                                                    <>
                                                        <strong>{rep.targetPreview.fullname}</strong> (@{rep.targetPreview.username})
                                                    </>
                                                )}
                                            </div>
                                        ) : (
                                            <div className="reportPreviewBox deleted">
                                                Đối tượng đã bị xóa khỏi hệ thống.
                                            </div>
                                        )}

                                        {rep.status === 'pending' && (
                                            <div className="reportActions">
                                                {rep.targetType === 'post' && rep.targetPreview && (
                                                    <button
                                                        type="button"
                                                        className="modBtn danger"
                                                        onClick={() => void handleResolveReport(rep._id, 'delete_post')}
                                                    >
                                                        Xóa bài viết &amp; Đóng
                                                    </button>
                                                )}
                                                <button
                                                    type="button"
                                                    className="modBtn warn"
                                                    onClick={() => void handleResolveReport(rep._id, 'suspend_user')}
                                                >
                                                    Khóa tài khoản
                                                </button>
                                                <button
                                                    type="button"
                                                    className="modBtn neutral"
                                                    onClick={() => void handleResolveReport(rep._id, 'dismiss')}
                                                >
                                                    Bỏ qua
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}

                {activeTab === 'users' && (
                    <div className="adminUsersSection">
                        <div className="adminUserSearchBar">
                            <input
                                type="text"
                                placeholder="Tìm theo username, họ tên hoặc email..."
                                value={userSearch}
                                onChange={(e) => setUserSearch(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') void fetchUsers(userSearch);
                                }}
                            />
                            <button type="button" onClick={() => void fetchUsers(userSearch)}>
                                Tìm kiếm
                            </button>
                        </div>

                        {isLoading ? (
                            <p className="adminEmpty">Đang tải danh sách người dùng...</p>
                        ) : (
                            <div className="adminUsersList">
                                {adminUsers.map((member) => (
                                    <div className="adminUserRow" key={member._id}>
                                        <div
                                            className="adminUserIdentity"
                                            onClick={() => navigate(`/${member.username}`)}
                                        >
                                            <img src={member.avatar || images.avatar} alt={member.fullname} />
                                            <div>
                                                <strong>
                                                    {member.fullname}
                                                    <VerifiedBadge verified={member.isVerifiedBadge} size="sm" />
                                                    {member.role === 'admin' && (
                                                        <span className="roleTag">Admin</span>
                                                    )}
                                                    {member.isSuspended && (
                                                        <span className="suspendedTag">Đã khóa</span>
                                                    )}
                                                </strong>
                                                <span>@{member.username} • {member.email}</span>
                                            </div>
                                        </div>

                                        <div className="adminUserActions">
                                            <button
                                                type="button"
                                                className={`modBtn ${member.isVerifiedBadge ? 'verified' : 'neutral'}`}
                                                onClick={() => void handleToggleVerified(member._id)}
                                            >
                                                <i className="fa-solid fa-circle-check" />
                                                {member.isVerifiedBadge ? 'Gỡ tích xanh' : 'Cấp tích xanh'}
                                            </button>
                                            {member.role !== 'admin' && (
                                                <button
                                                    type="button"
                                                    className={`modBtn ${member.isSuspended ? 'safe' : 'danger'}`}
                                                    onClick={() => void handleToggleSuspend(member._id)}
                                                >
                                                    {member.isSuspended ? 'Mở khóa' : 'Khóa TK'}
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
};

export default Admin;
