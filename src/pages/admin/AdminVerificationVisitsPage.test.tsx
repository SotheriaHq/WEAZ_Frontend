import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import Page from './AdminVerificationVisitsPage';

const api = vi.hoisted(() => ({ uploadProofFile: vi.fn(), addProof: vi.fn(), removeProof: vi.fn(), proofFileUrl: vi.fn() }));

const fixture = vi.hoisted(() => ({
  id: 'synthetic-visit', brandName: 'Synthetic studio', status: 'SCHEDULE_CONFIRMED', mode: 'IN_PERSON',
  assignedAgentId: 'synthetic-admin', assignedAgent: { id: 'synthetic-admin', displayName: 'Synthetic reviewer' },
  assignedAt: '2030-01-01T02:00:00Z', createdAt: '2030-01-01T00:00:00Z',
  selectedSlotAt: '2030-01-02T12:00:00Z', selectedSlotEndAt: '2030-01-02T13:00:00Z',
  proposedWindows: [], brandProposedWindows: [], proofs: [] as { id: string; fileKey: string; fileName: string; kind: string }[], proofCount: 0,
  proofEvidence: null as { required: number; verified: number; requiresReupload: boolean; supportsReplacement: boolean } | null,
  minProofsForDecision: 3, rescheduleCount: 0, maxReschedules: 2,
}));
vi.mock('@/hooks/useAdminPermissions', () => ({ useAdminPermissions: () => ({ hasPermission: () => false }) }));
const reads = vi.hoisted(() => ({ queue: null as any, detail: null as any, retryQueue: vi.fn(), retryDetail: vi.fn() }));
vi.mock('@/hooks/useCachedResource', () => ({ default: ({ queryKey }: { queryKey: string[] }) => ({
  data: queryKey[1] === 'visits' ? [fixture] : fixture, loading: false, refetch: queryKey[1] === 'visits' ? reads.retryQueue : reads.retryDetail,
  ...(queryKey[1] === 'visits' ? reads.queue : reads.detail),
}) }));
vi.mock('@/api/PhysicalVerificationApi', () => ({
  physicalVerificationApi: api,
  getVisitEvidenceProgress: () => ({ count: 0, required: 3, canDecide: false }),
}));
const files = (...names: string[]) => names.map(name => new File(['synthetic'], name + '.png', { type: 'image/png' }));
const select = (...names: string[]) => fireEvent.change(screen.getByLabelText('Add evidence files'), { target: { files: files(...names) } });
const openDraft = (name: string) => fireEvent.click(screen.getByRole('button', { name: new RegExp(name) }));
const close = () => fireEvent.click(screen.getByRole('button', { name: 'Close evidence viewer' }));
const category = (value: string) => {
  fireEvent.click(screen.getByRole('button', { name: 'Evidence category' }));
  const listbox = screen.getByRole('listbox', { name: 'Evidence category' });
  expect(screen.getByRole('dialog')).toContainElement(listbox);
  const label = value[0] + value.slice(1).toLowerCase();
  fireEvent.click(screen.getByRole('option', { name: label }));
};

it('sets categories independently and retries an attach using the existing upload', async () => {
  api.uploadProofFile.mockReset().mockResolvedValue({ s3Key: 'visit-proof-key' });
  api.addProof.mockReset().mockRejectedValueOnce(new Error('Temporary failure')).mockResolvedValueOnce(fixture);
  render(<MemoryRouter><Page /></MemoryRouter>);
  select('workstation', 'packing');
  expect(screen.getByRole('button', { name: 'Upload evidence' })).toBeDisabled();
  category('WORKSPACE');
  close();
  openDraft('packing');
  expect(screen.getByLabelText('Evidence category')).toHaveTextContent('Choose category');
  category('PACKAGING');
  fireEvent.click(screen.getByRole('button', { name: 'Upload evidence' }));
  expect(await screen.findByRole('button', { name: 'Retry upload' })).toBeEnabled();
  fireEvent.click(screen.getByRole('button', { name: 'Retry upload' }));
  await waitFor(() => expect(api.addProof).toHaveBeenCalledTimes(2));
  expect(api.uploadProofFile).toHaveBeenCalledTimes(1);
  expect(api.addProof).toHaveBeenLastCalledWith(fixture.id, expect.objectContaining({ kind: 'PACKAGING', fileKey: 'visit-proof-key' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  openDraft('workstation');
  expect(screen.getByLabelText('Evidence category')).toHaveTextContent('Workspace');
});

it('keeps the prior draft on invalid or cancelled replacement and resets a deleted slot', () => {
  render(<MemoryRouter><Page /></MemoryRouter>);
  select('workstation');
  category('WORKSPACE');
  const replacement = screen.getByLabelText('Replace draft file');
  fireEvent.change(replacement, { target: { files: [] } });
  fireEvent.change(replacement, { target: { files: [new File(['no'], 'wrong.txt', { type: 'text/plain' })] } });
  expect(screen.getByRole('dialog')).toHaveTextContent('workstation.png');
  expect(screen.getByRole('alert')).toHaveTextContent('1 file was not added');
  fireEvent.change(replacement, { target: { files: files('correct') } });
  expect(screen.getByRole('dialog')).toHaveTextContent('correct.png');
  fireEvent.click(screen.getByRole('button', { name: 'Delete draft' }));
  fireEvent.change(screen.getByLabelText('Add file to evidence slot 1'), { target: { files: files('new') } });
  expect(screen.getByLabelText('Evidence category')).toHaveTextContent('Choose category');
  expect(screen.getByRole('button', { name: 'Upload evidence' })).toBeDisabled();
  expect(screen.getByText(/Saved evidence: 0 of 3/)).toBeInTheDocument();
});

it('replaces a saved slot atomically and verifies its expected previous file', async () => {
  const original = { id: 'saved-slot', fileKey: 'old-file-key', fileName: 'saved.png', kind: 'PACKAGING' };
  fixture.status = 'VISIT_COMPLETED';
  fixture.proofs = [original];
  fixture.proofEvidence = { required: 3, verified: 1, requiresReupload: false, supportsReplacement: true };
  api.proofFileUrl.mockResolvedValue('https://example.test/signed-preview.png');
  api.uploadProofFile.mockReset().mockResolvedValue({ s3Key: 'new-file-key' });
  api.addProof.mockReset().mockResolvedValue({ ...fixture, proofs: [{ ...original, fileKey: 'new-file-key' }] });
  try {
    render(<MemoryRouter><Page /></MemoryRouter>);
    openDraft('saved.png');
    expect(await screen.findByRole('link', { name: 'Open original' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Replace saved file'), { target: { files: files('corrected') } });
    expect(screen.getByRole('button', { name: 'Upload evidence' })).toBeDisabled();
    category('WORKSPACE');
    fireEvent.click(screen.getByRole('button', { name: 'Upload evidence' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.addProof).toHaveBeenLastCalledWith(fixture.id, expect.objectContaining({
      replaceProofId: 'saved-slot', expectedFileKey: 'old-file-key', fileKey: 'new-file-key', kind: 'WORKSPACE',
    }));
    expect(api.removeProof).not.toHaveBeenCalled();
  } finally {
    fixture.status = 'SCHEDULE_CONFIRMED';
    fixture.proofs = [];
    fixture.proofEvidence = null;
  }
});

it('waits for all categories before uploading from the footer', async () => {
  api.uploadProofFile.mockReset().mockResolvedValue({ s3Key: 'file-key' });
  api.addProof.mockReset().mockResolvedValue(fixture);
  render(<MemoryRouter><Page /></MemoryRouter>);
  select('workstation', 'packing');
  category('WORKSPACE');
  close();
  fireEvent.click(screen.getByRole('button', { name: 'Upload evidence' }));
  expect(screen.getByRole('dialog')).toHaveTextContent('packing.png');
  expect(api.uploadProofFile).not.toHaveBeenCalled();
  category('PACKAGING');
  close();
  fireEvent.click(screen.getByRole('button', { name: 'Upload evidence' }));
  await waitFor(() => expect(api.addProof).toHaveBeenCalledTimes(2));
  expect(api.addProof.mock.calls.map(([, input]) => input.kind)).toEqual(['WORKSPACE', 'PACKAGING']);
});

it('supports all six evidence categories through the actual select without escaping the viewer', () => {
  render(<MemoryRouter><Page /></MemoryRouter>);
  select('slot');
  for (const kind of ['WORKSPACE', 'PACKAGING', 'BRANDING', 'SIGNAGE', 'EQUIPMENT', 'OTHER']) {
    category(kind);
    expect(screen.getByRole('button', { name: 'Evidence category' })).toHaveTextContent(kind[0] + kind.slice(1).toLowerCase());
    expect(screen.getByRole('button', { name: 'Upload evidence' })).toBeEnabled();
  }
  close();
  fireEvent.click(screen.getByRole('button', { name: 'Reset drafts' }));
  select('fresh');
  expect(screen.getByRole('button', { name: 'Evidence category' })).toHaveTextContent('Choose category');
  expect(screen.getByRole('button', { name: 'Upload evidence' })).toBeDisabled();
});

it('opens the requested authorized appointment even when the queue is empty', () => {
  reads.queue = { data: [] };
  try {
    render(<MemoryRouter initialEntries={['/admin/verification/visits/synthetic-visit']}><Routes>
      <Route path="/admin/verification/visits/:id" element={<Page />} />
    </Routes></MemoryRouter>);
    expect(screen.getByText('No visits here.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Synthetic studio' })).toBeInTheDocument();
  } finally { reads.queue = null; }
});

it('distinguishes queue failure, denied detail and retry rather than a false empty count or perpetual skeleton', () => {
  reads.queue = { data: undefined, error: new Error('Network failure') };
  reads.detail = { data: undefined, error: Object.assign(new Error('Forbidden'), { response: { status: 403 } }) };
  try {
    render(<MemoryRouter initialEntries={['/admin/verification/visits/synthetic-visit']}><Routes>
      <Route path="/admin/verification/visits/:id" element={<Page />} />
    </Routes></MemoryRouter>);
    expect(screen.queryByText('No visits here.')).not.toBeInTheDocument();
    expect(screen.getByText('Could not load the verification queue. Try again.')).toBeInTheDocument();
    expect(screen.getByText('You do not have access to this verification appointment.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry queue' }));
    fireEvent.click(screen.getByRole('button', { name: 'Retry appointment' }));
    expect(reads.retryQueue).toHaveBeenCalled();
    expect(reads.retryDetail).toHaveBeenCalled();
  } finally { reads.queue = null; reads.detail = null; }
});
