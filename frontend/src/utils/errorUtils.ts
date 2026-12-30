export type IdRef = string | { _id?: string } | null | undefined;

export interface ApiErrorResponseData {
  error?: string;
  message?: string;
  requireEmailVerification?: boolean;
  email?: string;
}

export const extractEntityId = (value: IdRef): string => {
  if (!value) return '';
  return typeof value === 'string' ? value : value._id || '';
};

export const getApiErrorData = (err: unknown): ApiErrorResponseData | undefined => {
  if (err && typeof err === 'object' && 'response' in err) {
    const response = (err as { response?: { data?: ApiErrorResponseData } }).response;
    return response?.data;
  }
  return undefined;
};

export const getApiErrorMessage = (err: unknown, fallback: string): string => {
  const data = getApiErrorData(err);
  if (data?.error) return data.error;
  if (data?.message) return data.message;
  if (err instanceof Error && err.message) return err.message;
  return fallback;
};
