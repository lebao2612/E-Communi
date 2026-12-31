import { CustomSelectOption } from '../CustomSelect/CustomSelect';
import { ReplyPolicy } from '../../types/post';

export const MAX_REPLY_DEPTH = 3;

export const POST_PRIVACY_OPTIONS: CustomSelectOption<'public' | 'followers'>[] = [
  {
    value: 'public',
    label: 'Công khai',
    description: 'Mọi người trên BChat đều thấy',
    icon: 'fa-solid fa-earth-asia',
  },
  {
    value: 'followers',
    label: 'Người theo dõi',
    description: 'Chỉ người theo dõi bạn mới thấy',
    icon: 'fa-solid fa-user-group',
  },
];

export const POST_REPLY_OPTIONS: CustomSelectOption<ReplyPolicy>[] = [
  {
    value: 'everyone',
    label: 'Mọi người',
    shortLabel: 'Bình luận: Mọi người',
    description: 'Bất kỳ ai cũng có thể trả lời',
    icon: 'fa-regular fa-comment-dots',
  },
  {
    value: 'followers',
    label: 'Người theo dõi',
    shortLabel: 'Bình luận: Người theo dõi',
    description: 'Chỉ người theo dõi bạn được trả lời',
    icon: 'fa-solid fa-user-check',
  },
  {
    value: 'nobody',
    label: 'Tắt bình luận',
    shortLabel: 'Tắt bình luận',
    description: 'Không ai có thể bình luận bài này',
    icon: 'fa-solid fa-comment-slash',
  },
];

export type IdRef = string | { _id?: string } | null | undefined;

export const extractEntityId = (value: IdRef): string => {
  if (!value) return '';
  return typeof value === 'string' ? value : value._id || '';
};

export const getApiErrorMessage = (err: unknown, fallback: string): string => {
  if (err && typeof err === 'object' && 'response' in err) {
    const response = (err as { response?: { data?: { error?: string; message?: string } } })
      .response;
    if (response?.data?.error) return response.data.error;
    if (response?.data?.message) return response.data.message;
  }
  return fallback;
};

export const formatPollRemaining = (
  expiresAt?: string | null,
  nowMs: number = Date.now()
): { text: string; expired: boolean } => {
  if (!expiresAt) return { text: 'Đang mở', expired: false };
  const diffMs = new Date(expiresAt).getTime() - nowMs;
  if (diffMs <= 0) return { text: 'Đã kết thúc', expired: true };
  const diffHours = Math.floor(diffMs / (60 * 60 * 1000));
  if (diffHours >= 24) {
    const days = Math.ceil(diffHours / 24);
    return { text: `Còn ${days} ngày`, expired: false };
  }
  if (diffHours >= 1) {
    return { text: `Còn ${diffHours} giờ`, expired: false };
  }
  const mins = Math.max(1, Math.ceil(diffMs / (60 * 1000)));
  return { text: `Còn ${mins} phút`, expired: false };
};

export const copyTextToClipboard = async (text: string): Promise<void> => {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  document.body.appendChild(ta);
  ta.select();
  document.execCommand('copy');
  ta.remove();
};
