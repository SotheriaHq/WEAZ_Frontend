import { useId, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import reviewApi, { type ReviewPromptDto, type SubmitReviewPayload } from '@/api/ReviewApi';
import { useCachedResource } from '@/hooks/useCachedResource';
import { useReviewRuntimeFlags } from '@/hooks/useReviewRuntimeFlags';
import ReviewPromptCard from './ReviewPromptCard';
import ReviewFormModal from './ReviewFormModal';

type Props = { buyerId: string; scope?: { orderId: string } | { customOrderId: string } };

export default function OrderReviewPrompts({ buyerId, scope }: Props) {
  const { flags } = useReviewRuntimeFlags();
  const cache = useQueryClient();
  const listId = useId();
  const [expanded, setExpanded] = useState(Boolean(scope));
  const [selected, setSelected] = useState<ReviewPromptDto | null>(null);
  const [skipping, setSkipping] = useState<string | null>(null);
  const scopeId = scope ? ('orderId' in scope ? scope.orderId : scope.customOrderId) : null;
  const scopeKind = scope ? ('orderId' in scope ? 'standard' : 'custom') : 'all';
  const key = ['reviews', 'lifecyclePrompts', buyerId, scopeKind, scopeId] as const;
  const { data: prompts, error, fetching, refetch } = useCachedResource({
    queryKey: key,
    enabled: Boolean(buyerId) && flags.captureEnabled === true,
    queryFn: async () => (await reviewApi.listReviewPrompts(scope)).filter(prompt =>
      prompt.buyerId === buyerId && (!scope || ('orderId' in scope ? prompt.orderId === scope.orderId : prompt.customOrderId === scope.customOrderId)),
    ),
    retainPreviousData: false,
    refetchOnMount: 'always',
  });
  if (flags.captureEnabled !== true || !buyerId) return null;

  const remove = (id: string) => {
    cache.setQueryData<ReviewPromptDto[]>(key, current => current?.filter(prompt => prompt.id !== id));
    void cache.invalidateQueries({ queryKey: ['reviews', 'lifecyclePrompts', buyerId], refetchType: 'none' });
  };
  const skip = async (prompt: ReviewPromptDto) => {
    setSkipping(prompt.id);
    try {
      await reviewApi.skipReviewPrompt(prompt.id);
      remove(prompt.id);
      toast.success('Review prompt skipped');
    } catch (nextError) {
      toast.error(nextError instanceof Error ? nextError.message : 'Unable to skip review prompt');
    } finally {
      setSkipping(null);
    }
  };
  if (error && !prompts) return <p role="alert" className="text-sm text-theme-secondary">Reviews could not be loaded. <button type="button" className="font-semibold text-primary" disabled={fetching} onClick={() => void refetch()}>Retry</button></p>;
  if (!prompts?.length) return null;

  return (
    <section className="min-w-0 border-b border-theme py-1.5" aria-label="Optional purchase reviews">
      <div className="flex min-w-0 items-center justify-between gap-2">
        <h2 className="min-w-0 break-words text-sm font-bold">Reviews waiting for you ({prompts.length})</h2>
        <button type="button" aria-expanded={expanded} aria-controls={listId} onClick={() => setExpanded(value => !value)}
          className="min-h-11 shrink-0 px-2 text-xs font-semibold text-primary focus-visible:outline focus-visible:outline-primary">
          {expanded ? 'Hide reviews' : 'Show reviews'} <span aria-hidden="true">{expanded ? '⌃' : '⌄'}</span>
        </button>
      </div>
      <div id={listId} hidden={!expanded}>
        <p className="pb-1 text-xs text-theme-secondary">Optional verified-purchase reviews for completed orders.</p>
        <div role="region" aria-label="Review prompts" tabIndex={0} className="max-h-[min(38dvh,13rem)] overflow-y-auto overscroll-contain [scrollbar-width:thin] focus-visible:outline focus-visible:outline-primary">
        {prompts.map(prompt => <ReviewPromptCard key={prompt.id} prompt={prompt} onReview={setSelected} onSkip={item => void skip(item)} skipping={skipping === prompt.id} />)}
        </div>
      </div>
      <ReviewFormModal mode="create" open={Boolean(selected)} prompt={selected} onClose={() => setSelected(null)} onSubmit={async payload => {
        if (!selected || !prompts.some(prompt => prompt.id === selected.id)) throw new Error('This review is no longer available.');
        const saved = await reviewApi.submitReview(payload as SubmitReviewPayload);
        remove(selected.id);
        setSelected(null);
        toast.success(saved.status === 'PENDING_MODERATION' ? 'Review submitted for moderation' : 'Review submitted');
      }} />
    </section>
  );
}
