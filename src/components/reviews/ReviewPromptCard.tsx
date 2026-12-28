import type { ReviewPromptDto } from '@/api/ReviewApi';
import Button from '@/components/ui/Button';
import ImageWithFallback from '@/components/ImageWithFallback';
import { promptDetail, promptName, promptTitle } from './reviewDisplay';

type ReviewPromptCardProps = {
  prompt: ReviewPromptDto;
  onReview: (prompt: ReviewPromptDto) => void;
  onSkip: (prompt: ReviewPromptDto) => void;
  skipping?: boolean;
};

export default function ReviewPromptCard({ prompt, onReview, onSkip, skipping = false }: ReviewPromptCardProps) {
  const name = promptName(prompt);
  return (
    <article className="flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1 border-b border-theme py-1.5 last:border-b-0">
      <div className="flex min-w-0 flex-1 basis-36 items-center gap-2">
        {name && prompt.targetImage ? (
          <ImageWithFallback src={prompt.targetImage} alt="" fit="cover" rounded="lg" containerClassName="h-10 w-10 shrink-0" className="h-full w-full" />
        ) : null}
        <div className="min-w-0">
          <p className="break-words text-xs font-semibold text-theme">{name ?? promptTitle(prompt)}</p>
          {name ? <p className="break-words text-xs text-theme-secondary">{promptDetail(prompt)}</p> : null}
        </div>
      </div>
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
