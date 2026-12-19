import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import Page from './AdminVerificationVisitsPage';

const fixture = vi.hoisted(() => ({
  id: 'synthetic-visit', brandName: 'Synthetic studio', status: 'SCHEDULE_CONFIRMED', mode: 'IN_PERSON',
  assignedAgentId: 'synthetic-admin', assignedAgent: { id: 'synthetic-admin', displayName: 'Synthetic reviewer' },
  assignedAt: '2030-01-01T02:00:00Z', createdAt: '2030-01-01T00:00:00Z',
  selectedSlotAt: '2030-01-02T12:00:00Z', selectedSlotEndAt: '2030-01-02T13:00:00Z',
  proposedWindows: [], brandProposedWindows: [], proofs: [], proofCount: 0,
  minProofsForDecision: 3, rescheduleCount: 0, maxReschedules: 2,
}));
vi.mock('@/hooks/useAdminPermissions', () => ({ useAdminPermissions: () => ({ hasPermission: () => false }) }));
vi.mock('@/hooks/useCachedResource', () => ({ default: ({ queryKey }: { queryKey: string[] }) => ({
  data: queryKey[1] === 'visits' ? [fixture] : fixture, loading: false, refetch: vi.fn(),
}) }));
vi.mock('@/api/PhysicalVerificationApi', () => ({
  physicalVerificationApi: {},
  getVisitEvidenceProgress: () => ({ count: 0, required: 3, canDecide: false }),
}));
vi.mock('@/components/forms/UniversalSelect', () => ({ default: ({ label, value, onChange, options }: {
  label: string; value: string; onChange: (value: string) => void; options: { value: string; label: string }[];
}) => <select aria-label={label} value={value} onChange={event => onChange(event.target.value)}>
  {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
</select> }));
const files = (...names: string[]) => names.map(name => new File(['synthetic'], name + '.png', { type: 'image/png' }));
const select = (...names: string[]) => fireEvent.change(screen.getByLabelText('Add evidence files'), { target: { files: files(...names) } });
const drop = (...names: string[]) => fireEvent.drop(screen.getByText('Drop evidence files here, or browse'), { dataTransfer: { files: files(...names) } });

it.each<[string, (...names: string[]) => void]>([['picker', select], ['drop', drop]])('stages only what fits and announces overflow from the %s', (_, add) => {
  render(<MemoryRouter><Page /></MemoryRouter>);
  select('existing-a', 'existing-b');
  add('fits', 'overflow-a', 'overflow-b');
  expect(screen.getByText('fits.png')).toBeInTheDocument();
  expect(screen.getByText('existing-a.png')).toBeInTheDocument();
  expect(screen.queryByText('overflow-a.png')).not.toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveTextContent('2 files were not added.');
  expect(screen.getByLabelText('Add evidence files')).toBeDisabled();
  drop('another');
  expect(screen.getByRole('status')).toHaveTextContent('1 file was not added.');
  expect(screen.queryByText('another.png')).not.toBeInTheDocument();
  expect(screen.getByText(/Saved evidence: 0 of 3/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Pass', exact: true })).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Evidence category'), { target: { value: 'PACKAGING' } });
  expect(screen.getByRole('status')).toBeEmptyDOMElement();
  fireEvent.change(screen.getByLabelText('Evidence category'), { target: { value: 'WORKSPACE' } });
  expect(screen.getByRole('status')).toBeEmptyDOMElement();
  expect(screen.getByText('fits.png')).toBeInTheDocument();
});
