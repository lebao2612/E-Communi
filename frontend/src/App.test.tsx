import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import NotFoundState from './components/NotFoundState/NotFoundState';

describe('NotFoundState component', () => {
  it('renders user-not-found state with target label and navigation controls', () => {
    render(
      <MemoryRouter>
        <NotFoundState type="user" targetLabel="@ghost_user" />
      </MemoryRouter>
    );

    expect(screen.getByText('Người dùng không tồn tại')).toBeInTheDocument();
    expect(screen.getByText(/@ghost_user/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Về trang chủ/i })).toBeInTheDocument();
  });

  it('renders default 404 page fallback', () => {
    render(
      <MemoryRouter>
        <NotFoundState />
      </MemoryRouter>
    );

    expect(screen.getByText('Trang không tồn tại')).toBeInTheDocument();
  });
});
