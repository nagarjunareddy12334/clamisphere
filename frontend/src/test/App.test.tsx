import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import { ToastProvider } from '../context/ToastContext';
import { LoginPage } from '../pages/LoginPage';
import { StatusBadge } from '../components/StatusBadge';

describe('ClaimSphere Frontend Components', () => {
  it('renders login page with human-in-the-loop governance notice and demo quick-fill', () => {
    render(
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter>
            <LoginPage />
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    );

    expect(screen.getByText('ClaimSphere')).toBeInTheDocument();
    expect(screen.getByText(/Human-in-the-Loop Governance/i)).toBeInTheDocument();

    const reviewerBtn = screen.getByText('reviewer@claimsphere.io');
    fireEvent.click(reviewerBtn);
    const emailInput = screen.getByPlaceholderText('you@claimsphere.io') as HTMLInputElement;
    expect(emailInput.value).toBe('reviewer@claimsphere.io');
  });

  it('renders StatusBadge formatted labels', () => {
    render(<StatusBadge value="CLARIFICATION_REQUESTED" />);
    expect(screen.getByText('CLARIFICATION REQUESTED')).toBeInTheDocument();
  });
});
