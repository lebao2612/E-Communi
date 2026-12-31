import { User } from '../types/user';
import { useAuthStore } from '../stores/authStore';

export interface AuthContextType {
  isLoggedIn: boolean;
  loading: boolean;
  user: User | null;
  logout: () => Promise<void> | void;
  markLoggedIn: () => void;
}

export const useAuth = (): AuthContextType => {
  const isLoggedIn = useAuthStore((state) => state.isLoggedIn);
  const loading = useAuthStore((state) => state.loading);
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const markLoggedIn = useAuthStore((state) => state.markLoggedIn);

  return { isLoggedIn, loading, user, logout, markLoggedIn };
};
