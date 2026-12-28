import type { ReviewPromptDto, ReviewSatisfaction, ReviewTargetType } from '@/api/ReviewApi';

export const REVIEW_TEXT_MAX_LENGTH = 5000;

export const SATISFACTION_OPTIONS: Array<{
  value: ReviewSatisfaction;
  label: string;
  emoji: string;
  toneClass: string;
}> = [
  { value: 'NONE', label: 'Neutral', emoji: '😐', toneClass: 'border-gray-200 bg-gray-50 text-gray-700 dark:border-white/10 dark:bg-white/5 dark:text-gray-200' },
  { value: 'ANGRY', label: 'Angry', emoji: '😠', toneClass: 'border-red-200 bg-red-50 text-red-700 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-200' },
  { value: 'SAD', label: 'Sad', emoji: '😢', toneClass: 'border-orange-200 bg-orange-50 text-orange-700 dark:border-orange-500/20 dark:bg-orange-500/10 dark:text-orange-200' },
  { value: 'OKAY', label: 'Okay', emoji: '🙂', toneClass: 'border-slate-200 bg-slate-50 text-slate-700 dark:border-white/10 dark:bg-white/5 dark:text-slate-200' },
  { value: 'HAPPY', label: 'Happy', emoji: '😊', toneClass: 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-200' },
  { value: 'EXCITED', label: 'Excited', emoji: '🤩', toneClass: 'border-fuchsia-200 bg-fuchsia-50 text-fuchsia-700 dark:border-fuchsia-500/20 dark:bg-fuchsia-500/10 dark:text-fuchsia-200' },
];

export const getSatisfactionOption = (value?: ReviewSatisfaction | null) =>
  SATISFACTION_OPTIONS.find((option) => option.value === value) ?? SATISFACTION_OPTIONS[0];

export const targetLabel = (targetType: ReviewTargetType) => {
  switch (targetType) {
    case 'PRODUCT':
      return 'product';
    case 'COLLECTION':
      return 'collection';
    case 'DESIGN':
      return 'design';
    case 'CUSTOM_ORDER':
      return 'custom order';
    case 'BRAND':
      return 'brand';
    default:
      return 'purchase';
  }
};

const promptOrder = (prompt: ReviewPromptDto) => prompt.orderId
  ? `order #${prompt.orderId.slice(0, 8).toUpperCase()}`
  : prompt.customOrderId
    ? `custom order #${prompt.customOrderId.slice(0, 8).toUpperCase()}`
    : 'completed purchase';

export const promptName = (prompt: ReviewPromptDto) => prompt.targetName?.trim() || null;

export const promptTitle = (prompt: ReviewPromptDto) => {
  const name = promptName(prompt);
  return name ? `Review ${name}` : `Review this ${targetLabel(prompt.targetType)} from ${promptOrder(prompt)}`;
};

/** The small line under a name: what it is, and which order it came from. */
export const promptDetail = (prompt: ReviewPromptDto) => {
  const label = targetLabel(prompt.targetType);
  return `${label.charAt(0).toUpperCase()}${label.slice(1)}, ${promptOrder(prompt)}`;
};

export const formatReviewDate = (value?: string | null) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
};

export const formatEditWindow = (value?: string | null) => {
  if (!value) return 'Edit window unavailable';
  const remainingMs = new Date(value).getTime() - Date.now();
  if (!Number.isFinite(remainingMs)) return 'Edit window unavailable';
  if (remainingMs <= 0) return 'Edit window expired';
  const totalMinutes = Math.floor(remainingMs / 60_000);
  if (totalMinutes === 0) return 'Less than 1m left to edit';
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes}m left to edit`;
  return `${hours}h${minutes > 0 ? ` ${minutes}m` : ''} left to edit`;
};
