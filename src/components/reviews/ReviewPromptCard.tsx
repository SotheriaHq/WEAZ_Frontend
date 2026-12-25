import type { ReviewPromptDto } from '@/api/ReviewApi';
import Button from '@/components/ui/Button';
import { promptTitle } from './reviewDisplay';

type ReviewPromptCardProps = {
  prompt: ReviewPromptDto;
  onReview: (prompt: ReviewPromptDto) => void;
  onSkip: (prompt: ReviewPromptDto) => void;
  skipping?: boolean;
};

export default function ReviewPromptCard({ prompt, onReview, onSkip, skipping = false }: ReviewPromptCardProps) {
  return (
    <article className="flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1 border-b border-theme py-1.5 last:border-b-0">
      <p className="min-w-0 flex-1 basis-36 break-words text-xs font-semibold text-theme">{promptTitle(prompt)}</p>
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <Button type="button" size="sm" className="min-h-11" onClick={() => onReview(prompt)}>
            Write review
          </Button>
          <Button type="button" size="sm" className="min-h-11" variant="secondary" loading={skipping} onClick={() => onSkip(prompt)}>
            Skip
          </Button>
      </div>
    </article>
  );
}
