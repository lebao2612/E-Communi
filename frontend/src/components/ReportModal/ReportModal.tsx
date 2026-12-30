import React, { useState } from 'react';
import api from '../../api/axios';
import { toast } from '../../stores/toastStore';
import { getApiErrorMessage } from '../../utils/errorUtils';
import './ReportModal.scss';

interface ReportModalProps {
    isOpen: boolean;
    onClose: () => void;
    targetType: 'post' | 'user';
    targetId: string;
    targetLabel?: string;
}

const REPORT_REASONS = [
    { value: 'spam', label: 'Spam hoặc quảng cáo rác' },
    { value: 'harassment', label: 'Quấy rối hoặc bắt nạt' },
    { value: 'hate_speech', label: 'Ngôn từ thù ghét / kích động' },
    { value: 'inappropriate', label: 'Nội dung nhạy cảm hoặc bạo lực' },
    { value: 'misinformation', label: 'Thông tin sai lệch / lừa đảo' },
    { value: 'other', label: 'Lý do khác' },
] as const;

const ReportModal: React.FC<ReportModalProps> = ({
    isOpen,
    onClose,
    targetType,
    targetId,
    targetLabel,
}) => {
    const [reason, setReason] = useState<string>('spam');
    const [details, setDetails] = useState<string>('');
    const [isSubmitting, setIsSubmitting] = useState(false);

    if (!isOpen) return null;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (isSubmitting) return;
        setIsSubmitting(true);
        try {
            const res = await api.post('/api/reports', {
                targetType,
                targetId,
                reason,
                details: details.trim(),
            });
            toast.success(res.data?.message || 'Đã gửi báo cáo thành công!');
            setDetails('');
            setReason('spam');
            onClose();
        } catch (err: unknown) {
            toast.error(getApiErrorMessage(err, 'Không thể gửi báo cáo. Vui lòng thử lại.'));
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="reportModalOverlay" onClick={onClose}>
            <div className="reportModalCard" onClick={(e) => e.stopPropagation()}>
                <div className="reportModalHeader">
                    <h3>
                        <i className="fa-regular fa-flag"></i>
                        <span>
                            {targetType === 'post' ? 'Báo cáo bài viết' : 'Báo cáo tài khoản'}
                            {targetLabel ? ` (${targetLabel})` : ''}
                        </span>
                    </h3>
                    <button type="button" className="reportCloseBtn" onClick={onClose} aria-label="Đóng">
                        ×
                    </button>
                </div>

                <form className="reportModalBody" onSubmit={handleSubmit}>
                    <p className="reportIntro">
                        Hãy chọn lý do bạn muốn báo cáo nội dung này. Báo cáo của bạn hoàn toàn ẩn danh.
                    </p>

                    <div className="reportReasonsList">
                        {REPORT_REASONS.map((item) => (
                            <label
                                key={item.value}
                                className={`reportReasonOption ${reason === item.value ? 'selected' : ''}`}
                            >
                                <input
                                    type="radio"
                                    name="report-reason"
                                    value={item.value}
                                    checked={reason === item.value}
                                    onChange={() => setReason(item.value)}
                                />
                                <span>{item.label}</span>
                            </label>
                        ))}
                    </div>

                    <textarea
                        className="reportDetailsInput"
                        rows={3}
                        maxLength={500}
                        placeholder="Mô tả chi tiết thêm (không bắt buộc)..."
                        value={details}
                        onChange={(e) => setDetails(e.target.value)}
                    />

                    <div className="reportModalFooter">
                        <button type="button" className="reportCancelBtn" onClick={onClose}>
                            Hủy
                        </button>
                        <button type="submit" className="reportSubmitBtn" disabled={isSubmitting}>
                            {isSubmitting ? 'Đang gửi...' : 'Gửi báo cáo'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default ReportModal;
