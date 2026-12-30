import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ReportContentButton from './ReportContentButton';

const {
  getReportReasonCodes,
  reportContent,
  toastSuccess,
  auth,
} = vi.hoisted(() => ({
  getReportReasonCodes: vi.fn(),
  reportContent: vi.fn(),
  toastSuccess: vi.fn(),
  auth: { signedIn: true, actorId: 'actor-fixture-1' },
}));

vi.mock('react-redux', () => ({
  useSelector: (select: (state: unknown) => unknown) => select({ user: { isAuthenticated: auth.signedIn, profile: auth.signedIn ? { id: auth.actorId } : null } }),
}));

vi.mock('@/components/auth/AuthRequiredPrompt', () => ({
  default: ({ isOpen, title }: { isOpen: boolean; title: string }) => isOpen ? <div role="dialog" aria-label={title} /> : null,
}));

vi.mock('@/api/AdminApi', () => ({
  contentIntegrityApi: {
    getReportReasonCodes,
    reportContent,
  },
}));

vi.mock('@/components/ui/Modal', () => ({
  default: ({
    open,
    title,
    children,
  }: {
    open: boolean;
    title?: string;
    children: React.ReactNode;
  }) => (open ? <div role="dialog" aria-label={title}>{children}</div> : null),
}));

vi.mock('@/components/forms/UniversalSelect', () => ({
  default: ({
    label,
    value,
    onChange,
    options,
    error,
  }: {
    label?: string;
    value: string;
    onChange: (value: string) => void;
    options: Array<{ value: string; label: string }>;
    error?: string;
  }) => (
    <label>
      {label ?? 'Reason'}
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">Select reason</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {error && <span>{error}</span>}
    </label>
  ),
}));

vi.mock('sonner', () => ({
  toast: {
    success: toastSuccess,
  },
}));

describe('ReportContentButton', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.signedIn = true;
    auth.actorId = 'actor-fixture-1';
    getReportReasonCodes.mockResolvedValue({
      data: {
        data: [
          {
            code: 'WRONG_OR_UNRELATED_IMAGE',
            label: 'Wrong or unrelated image',
          },
        ],
      },
    });
    reportContent.mockResolvedValue({ data: { data: { duplicate: false } } });
  });

  afterEach(() => {
    cleanup();
  });

  it('asks a guest to sign in instead of exposing a report form or calling the report API', () => {
    auth.signedIn = false;
    render(<ReportContentButton targetType="PRODUCT" targetId="product-1" />);
    fireEvent.click(screen.getByRole('button', { name: /^Report$/i }));
    expect(screen.getByRole('dialog', { name: 'Sign in to report content' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Submit report/i })).not.toBeInTheDocument();
    expect(getReportReasonCodes).not.toHaveBeenCalled();
    expect(reportContent).not.toHaveBeenCalled();
  });

  it('requires a valid reason and keeps the submit disabled when reasons are unavailable', async () => {
    getReportReasonCodes.mockRejectedValueOnce(new Error('Synthetic unavailable'));
    render(<ReportContentButton targetType="PRODUCT" targetId="product-1" />);
    fireEvent.click(screen.getByRole('button', { name: /^Report$/i }));
    expect(await screen.findByText('Report reasons are unavailable right now.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Submit report/i })).toBeDisabled();
    expect(reportContent).not.toHaveBeenCalled();
  });

  it.each(['actor', 'target', 'media'] as const)('clears private draft state when the %s changes', async (change) => {
    const { rerender } = render(<ReportContentButton targetType="DESIGN" targetId="design-1" mediaId="media-1" />);
    fireEvent.click(screen.getByRole('button', { name: /^Report$/i }));
    await screen.findByRole('option', { name: 'Wrong or unrelated image' });
    fireEvent.change(screen.getByLabelText(/Reason/i), { target: { value: 'WRONG_OR_UNRELATED_IMAGE' } });
    fireEvent.change(screen.getByPlaceholderText('Optional details'), { target: { value: 'Private synthetic draft' } });
    if (change === 'actor') auth.actorId = 'actor-fixture-2';
    rerender(<ReportContentButton targetType="DESIGN" targetId={change === 'target' ? 'design-2' : 'design-1'} mediaId={change === 'media' ? 'media-2' : 'media-1'} />);
    expect(screen.queryByRole('dialog', { name: 'Report content' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Report$/i }));
    await screen.findByRole('option', { name: 'Wrong or unrelated image' });
    expect(screen.getByPlaceholderText('Optional details')).toHaveValue('');
    expect(screen.getByRole('button', { name: /Submit report/i })).toBeDisabled();
    expect(reportContent).not.toHaveBeenCalled();
  });

  it.each(['success', 'error'] as const)('ignores late report %s after actor and target changes', async (outcome) => {
    let complete!: (value: unknown) => void;
    let reject!: (reason: unknown) => void;
    reportContent.mockReturnValueOnce(new Promise((resolve, fail) => { complete = resolve; reject = fail; }));
    const { rerender } = render(<ReportContentButton targetType="PRODUCT" targetId="product-1" />);
    fireEvent.click(screen.getByRole('button', { name: /^Report$/i }));
    await screen.findByRole('option', { name: 'Wrong or unrelated image' });
    fireEvent.change(screen.getByLabelText(/Reason/i), { target: { value: 'WRONG_OR_UNRELATED_IMAGE' } });
    fireEvent.change(screen.getByPlaceholderText('Optional details'), { target: { value: 'Private synthetic pending report' } });
    fireEvent.click(screen.getByRole('button', { name: /Submit report/i }));
    await waitFor(() => expect(reportContent).toHaveBeenCalledTimes(1));

    auth.actorId = 'actor-fixture-2';
    rerender(<ReportContentButton targetType="PRODUCT" targetId="product-2" />);
    fireEvent.click(screen.getByRole('button', { name: /^Report$/i }));
    await screen.findByRole('option', { name: 'Wrong or unrelated image' });
    await act(async () => {
      if (outcome === 'success') complete({ data: { data: { duplicate: false } } });
      else reject({ response: { data: { message: 'Private synthetic previous failure' } } });
    });
    expect(screen.getByPlaceholderText('Optional details')).toHaveValue('');
    expect(screen.getByRole('button', { name: /Submit report/i })).toBeDisabled();
    expect(screen.queryByText('Thanks. This report is now in the review queue.')).not.toBeInTheDocument();
    expect(screen.queryByText('Private synthetic previous failure')).not.toBeInTheDocument();
    expect(toastSuccess).not.toHaveBeenCalled();
    expect(reportContent).toHaveBeenCalledTimes(1);
  });

  it('submits a content report with a selected reason and optional note', async () => {
    render(
      <ReportContentButton
        targetType="PRODUCT"
        targetId="product-1"
        mediaId="media-1"
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Report/i }));

    expect(await screen.findByRole('dialog', { name: /Report content/i })).toBeTruthy();
    await waitFor(() => expect(getReportReasonCodes).toHaveBeenCalledTimes(1));
    await screen.findByRole('option', { name: 'Wrong or unrelated image' });

    expect(screen.getByRole('button', { name: /Submit report/i })).toBeDisabled();
    expect(reportContent).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText(/Reason/i), {
      target: { value: 'WRONG_OR_UNRELATED_IMAGE' },
    });
    expect(screen.getByRole('button', { name: /Submit report/i })).toBeEnabled();
    fireEvent.change(screen.getByPlaceholderText('Optional details'), {
      target: { value: 'The photo does not match this listing.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Submit report/i }));

    await waitFor(() =>
      expect(reportContent).toHaveBeenCalledWith({
        targetType: 'PRODUCT',
        targetId: 'product-1',
        mediaId: 'media-1',
        reasonCode: 'WRONG_OR_UNRELATED_IMAGE',
        note: 'The photo does not match this listing.',
      }),
    );
    expect(toastSuccess).toHaveBeenCalledWith('Report submitted');
    expect(await screen.findByText('Thanks. This report is now in the review queue.')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Reported/i })).toBeDisabled();
  });
});
