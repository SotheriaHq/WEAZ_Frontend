import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import Page from '@/pages/admin/AdminBrandVerificationReviewPage';

const api = vi.hoisted(() => ({
  getVerificationDetails: vi.fn(), getVerificationRejectionReasons: vi.fn(), getVerificationHistory: vi.fn(),
  getVerificationNotes: vi.fn(), revealVerificationNin: vi.fn(),
}));
vi.mock('@/components/admin/IdentityReviewHistory', () => ({default:()=>null}));
vi.mock('@/components/ui/Select', () => ({default:()=>null}));
vi.mock('@/api/AdminApi', () => ({adminBrandsApi:api}));
vi.mock('react-redux', () => ({useSelector: ()=>'reviewer'}));
vi.mock('@/components/admin/VerificationEvidenceViewer', () => ({default:()=>null}));
vi.mock('@/components/media/MediaRenderer', () => ({default:()=>null}));
it('requests privileged evidence only after the assigned reviewer confirms', async () => {
  api.getVerificationDetails.mockResolvedValue({data:{id:'brand', name:'Fixture brand', owner:{},
    verificationStatus:'IN_REVIEW',verificationReviewedById:'reviewer', maskedOwnerNin:'****TEST', latestAttempt:{id:'attempt'}}});
  api.getVerificationNotes.mockResolvedValue({data:{notes:[]}});
  api.getVerificationRejectionReasons.mockResolvedValue({data:{reasons:[]}});
  api.getVerificationHistory.mockResolvedValue({data:{events:[]}});
  api.revealVerificationNin.mockResolvedValue({data:{nin:'PRIVATE_FIXTURE',attemptId:'attempt'}});
  render(<MemoryRouter initialEntries={['/review/brand']}><Routes><Route path="/review/:id" element={<Page/>}/></Routes></MemoryRouter>);
  expect(await screen.findByText('****TEST')).toBeTruthy();
  fireEvent.click(screen.getByRole('button',{name:'Reveal'}));
  expect(api.revealVerificationNin).not.toHaveBeenCalled();
  fireEvent.click(await screen.findByRole('button',{name:'Reveal NIN'}));
  expect(await screen.findByText('PRIVATE_FIXTURE')).toBeTruthy();
  expect(api.revealVerificationNin).toHaveBeenCalledWith('brand');
});
