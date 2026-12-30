import { User } from '../../types/user';

export interface CreatePostModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null | undefined;
  onPostCreated: () => void;
}
