import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import CommentItem from './CommentItem';
import type { CommentV2Dto, UserSummary } from '@/types/comments';
vi.mock('react-redux', () => ({ useSelector: () => false }));
vi.mock('@/realtime', () => ({ useRealtime: () => ({ onComment: () => () => {}, joinComment: () => {} }) }));
vi.mock('@/components/media/MediaRenderer', () => ({ default: ({ src, alt }: {src: string; alt: string}) => <img src={src} alt={alt}/> }));
const build = (user: UserSummary): CommentV2Dto => ({
  id:'c', userId:user.id, user, targetType:'COLLECTION_MEDIA', targetId:'d', contentSanitized:'Test comment',
  depth:0, threadCount:0, replyCount:0, createdAt:'2026-12-23T00:00:00Z', updatedAt:'2026-12-23T00:00:00Z',
});
describe('public comment rendering', () => {
 it('shows brand, not private owner, and no personal image', () => {
  const {container} = render(<MemoryRouter><CommentItem comment={build({ id:'b', isBrand:true, brandFullName:'Atelier', firstName:'Private', lastName:'Owner', username:'private-handle', profileImage:'https://test.invalid/private.jpg' })}/></MemoryRouter>);
  expect(screen.getByText('Atelier')).toBeVisible();
  expect(container.textContent).not.toContain('Private');
  expect(container.textContent).not.toContain('private-handle');
  expect(container.querySelector('img')).toBeNull();
 });
 it('preserves an explicitly non-brand shopper comment', () => {
  render(<MemoryRouter><CommentItem comment={build({ id:'s', isBrand:false, username:'shopper', profileImage:'https://test.invalid/public.jpg' })}/></MemoryRouter>);
  expect(screen.getByText('shopper')).toBeVisible();
  expect(screen.getByRole('img',{name:'shopper'})).toHaveAttribute('src','https://test.invalid/public.jpg');
 });
});
