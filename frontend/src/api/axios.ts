import axios from 'axios';

const api = axios.create({
  baseURL: process.env.REACT_APP_API_URL,
  withCredentials: true,
});

let accessToken: string | null = null;
let isRefreshing = false;
let failedQueue: Array<{ resolve: (value: string | null) => void; reject: (reason?: unknown) => void }> = [];

const processQueue = (error: unknown, token: string | null = null) => {
  failedQueue.forEach(prom => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });

  failedQueue = [];
};

export const setAccessToken = (token: string | null) => {
  accessToken = token;
};

export const getAccessToken = () => accessToken;

api.interceptors.request.use((config) => {
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  return config;
});

api.interceptors.response.use(
  (res) => res,
  async (err) => {
    const originalRequest = err.config;
    const status = err.response?.status;
    const errorMessage = err.response?.data?.error;
    const isRefreshRequest = originalRequest?.url?.includes('/api/users/refresh-token');
    const isAuthRoute =
      originalRequest?.url?.includes('/api/users/login') ||
      originalRequest?.url?.includes('/api/users/register') ||
      originalRequest?.url?.includes('/api/users/google-login') ||
      originalRequest?.url?.includes('/api/users/google-complete') ||
      originalRequest?.url?.includes('/api/users/forgot-password') ||
      originalRequest?.url?.includes('/api/users/verify-otp') ||
      originalRequest?.url?.includes('/api/users/reset-password') ||
      originalRequest?.url?.includes('/api/users/verify-email') ||
      originalRequest?.url?.includes('/api/users/resend-verification-otp');
    const isAuthFailure = (status === 401 || (status === 403 && errorMessage === 'Invalid token')) && !isAuthRoute;

    if (isAuthFailure && !originalRequest?._retry && !isRefreshRequest) {
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then((token) => {
            originalRequest.headers.Authorization = `Bearer ${token}`;
            return api(originalRequest);
          })
          .catch((err) => {
            return Promise.reject(err);
          });
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        // Gửi request refresh-token kèm httpOnly cookie
        const res = await axios.post(
          `${process.env.REACT_APP_API_URL}/api/users/refresh-token`,
          {},
          { withCredentials: true }
        );

        accessToken = res.data.accessToken;
        processQueue(null, accessToken);

        originalRequest.headers.Authorization = `Bearer ${accessToken}`;
        return api(originalRequest);
      } catch (refreshErr) {
        processQueue(refreshErr, null);
        localStorage.removeItem('refreshToken');
        accessToken = null;
        window.dispatchEvent(new Event('auth:logout'));
        return Promise.reject(refreshErr);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(err);
  }
);

export default api;
