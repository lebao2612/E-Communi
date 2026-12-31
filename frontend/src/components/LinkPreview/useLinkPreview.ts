import { useEffect, useState } from 'react';
import api from '../../api/axios';
import useDebounce from '../../hooks/useDebounce';
import { LinkPreviewData } from './LinkPreviewCard';

const FIRST_URL_REGEX = /https?:\/\/[^\s<>"{}|\\^`[\]]+/i;

export const extractFirstUrl = (text: string): string | null => {
  const match = String(text || '').match(FIRST_URL_REGEX);
  if (!match) return null;
  return match[0].replace(/[.,;:!?)]+$/, '');
};

export const useLinkPreview = (text: string, enabled = true) => {
  const debouncedText = useDebounce(text, 550);
  const detectedUrl = enabled ? extractFirstUrl(debouncedText) : null;
  const [dismissedUrls, setDismissedUrls] = useState<string[]>([]);
  const [fetched, setFetched] = useState<{ url: string; data: LinkPreviewData | null }>({
    url: '',
    data: null,
  });

  const isDismissed = Boolean(detectedUrl && dismissedUrls.includes(detectedUrl));
  const activeUrl = detectedUrl && !isDismissed ? detectedUrl : null;

  useEffect(() => {
    if (!activeUrl) return;
    let cancelled = false;

    void api
      .get('/api/utils/link-preview', { params: { url: activeUrl } })
      .then((res) => {
        if (!cancelled) {
          setFetched({ url: activeUrl, data: res.data?.data || null });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setFetched({ url: activeUrl, data: null });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeUrl]);

  const preview = activeUrl && fetched.url === activeUrl ? fetched.data : null;

  const dismissCurrent = () => {
    if (detectedUrl) {
      setDismissedUrls((prev) => (prev.includes(detectedUrl) ? prev : [...prev, detectedUrl]));
    }
  };

  const resetPreview = () => {
    setDismissedUrls([]);
    setFetched({ url: '', data: null });
  };

  return {
    preview,
    dismissCurrent,
    resetPreview,
  };
};
