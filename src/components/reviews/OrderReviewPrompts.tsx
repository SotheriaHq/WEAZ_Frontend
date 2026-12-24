import { useState } from 'react';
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
    <section className="min-w-0 rounded-2xl border border-theme p-3">
      <h2 className="text-sm font-bold">Reviews waiting for you ({prompts.length})</h2>
      <p className="mb-2 text-xs text-theme-secondary">Optional reviews for completed purchases.</p>
      <div className="max-h-[22rem] space-y-2 overflow-y-auto overscroll-contain">
        {prompts.map(prompt => <ReviewPromptCard key={prompt.id} prompt={prompt} onReview={setSelected} onSkip={item => void skip(item)} skipping={skipping === prompt.id} />)}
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
