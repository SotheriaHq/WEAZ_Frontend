import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ upload: vi.fn(), report: vi.fn(), message: vi.fn() }));
vi.mock('@/api/CustomOrderApi', () => ({ customOrdersBuyerApi: { reportIssue: api.report } }));
vi.mock('@/api/MessagingApi', () => ({
  messagingApi: { uploadMessageAttachment: api.upload, sendCustomOrderMessage: api.message },
}));
vi.mock('@/components/forms/UniversalSelect', () => ({
  default: ({ label, value, onChange, options }: {
    label: string; value: string; onChange: (value: string) => void; options: { value: string; label: string }[];
  }) => <label>{label}<select value={value} onChange={(event) => onChange(event.target.value)}>
    <option value="">Choose one</option>
    {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
  </select></label>,
}));

import { ReportIssueForm } from './ReportIssueForm';
import { sendIssueReport } from './reportIssue';

const photo = (name = 'tear.jpg') => new File(['picture'], name, { type: 'image/jpeg' });
const report = { issueType: 'MATERIAL_DEFECT' as const, description: 'The sleeve is torn.', photos: [photo('a.jpg'), photo('b.jpg')] };
const NOW = Date.parse('2026-12-28T10:00:00Z');
const DELIVERED = 'DELIVERED_PENDING_BUYER_CONFIRMATION';

beforeEach(() => {
  let next = 0;
  api.upload.mockReset().mockImplementation(async () => ({ id: `photo-${++next}` }));
  api.report.mockReset().mockResolvedValue({});
  api.message.mockReset().mockResolvedValue({});
});
afterEach(cleanup);

describe('sending a report', () => {
  it('sends the photos with the report, then shares them in the order conversation', async () => {
    await expect(sendIssueReport('order-1', report)).resolves.toEqual({ photosShared: true });
    expect(api.report).toHaveBeenCalledWith('order-1', {
      issueType: 'MATERIAL_DEFECT', description: 'The sleeve is torn.', evidenceJson: { photos: ['photo-1', 'photo-2'] },
    });
    expect(api.message).toHaveBeenCalledWith('order-1', expect.objectContaining({ attachmentFileIds: ['photo-1', 'photo-2'] }));
  });

  it('sends nothing when a photo is refused', async () => {
    api.upload.mockRejectedValue({ response: { status: 400, data: { message: 'Unsupported or unreadable image format' } } });
    await expect(sendIssueReport('order-1', report)).rejects.toThrow(/isn't a picture we can read/);
    expect(api.report).not.toHaveBeenCalled();
    expect(api.message).not.toHaveBeenCalled();
  });

  it('says plainly when the time is over, and shares no photo', async () => {
    api.report.mockRejectedValue({ response: { status: 400, data: { message: 'CUSTOM_ORDER_DISPUTE_WINDOW_CLOSED' } } });
    await expect(sendIssueReport('order-1', report)).rejects.toThrow('The time to report a problem with this order has ended.');
    expect(api.message).not.toHaveBeenCalled();
  });

  it('keeps the report when only the conversation fails', async () => {
    api.message.mockRejectedValue(new Error('offline'));
    await expect(sendIssueReport('order-1', report)).resolves.toEqual({ photosShared: false });
  });
});

describe('the report form', () => {
  it('asks for a reason, words and a photo before it can be sent', async () => {
    const onReport = vi.fn().mockResolvedValue(true);
    render(<ReportIssueForm status={DELIVERED} windowEndsAt="2026-12-29T10:00:00Z" busy={false} onReport={onReport} now={NOW} />);
    const send = screen.getByRole('button', { name: 'Send report', hidden: true });
    expect(send).toBeDisabled();
    fireEvent.change(screen.getByLabelText('What is wrong?'), { target: { value: 'WRONG_ITEM' } });
    fireEvent.change(screen.getByLabelText('Tell us more'), { target: { value: 'I ordered the blue one.' } });
    expect(screen.getByText('Add at least one photo that shows it.')).toBeInTheDocument();
    const file = photo();
    fireEvent.change(screen.getByLabelText('Photos of the problem'), { target: { files: [file] } });
    expect(send).toBeEnabled();
    fireEvent.click(send);
    await waitFor(() => expect(onReport).toHaveBeenCalledWith({
      issueType: 'WRONG_ITEM', description: 'I ordered the blue one.', photos: [file],
    }));
  });

  it.each([
    ['COMPLETED', '2026-12-27T10:00:00Z', /72 hours to report a problem ended on 27 Dec 2026/],
    [DELIVERED, '2026-12-27T10:00:00Z', /72 hours to report a problem ended on 27 Dec 2026/],
    ['COMPLETED', '2026-12-29T10:00:00Z', /takes no new report/],
    ['IN_PRODUCTION', null, /for 72 hours after this order is delivered/],
    ['REFUND_IN_PROGRESS', null, /has stopped and won’t be delivered/],
    ['CANCELLED_BY_BUYER_PRE_ACCEPTANCE', null, /question about your refund/],
  ])('shows no form for %s with a window ending %s', (status, windowEndsAt, words) => {
    render(<ReportIssueForm status={status} windowEndsAt={windowEndsAt} busy={false} onReport={vi.fn()} now={NOW} />);
    expect(screen.getByText(words)).toBeInTheDocument();
    expect(screen.queryByRole('button', { hidden: true })).toBeNull();
  });
});
