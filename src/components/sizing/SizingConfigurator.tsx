import React, { useMemo, useState } from 'react';
import { toast } from 'sonner';
import Select from '@/components/ui/Select';
import { StableMeasurementOptions } from './StableMeasurementOptions';
import { MeasurementPointsApi } from '@/api/MeasurementPointsApi';
import { useMeasurementPoints } from '@/hooks/useMeasurementPoints';
import type {
  MeasurementPoint,
  MeasurementPointCategory,
  SizingMode,
} from '@/types/sizing';
import { isCustomSizingMode, isRtwSizingMode } from '@/types/sizing';

interface SizingConfiguratorProps {
  sizingMode: SizingMode;
  onSizingModeChange: (value: SizingMode) => void;
  rtwSizeSystem?: string;
  onRtwSizeSystemChange: (value: string) => void;
  customMeasurementKeys: string[];
  onCustomMeasurementKeysChange: (keys: string[]) => void;
  measurementGender?: 'MEN' | 'WOMEN' | 'UNISEX';
  disabled?: boolean;
}

const SIZE_SYSTEM_OPTIONS = ['ALPHA', 'US', 'UK', 'EU', 'IT', 'FR', 'AU', 'JP', 'KR'];
const CATEGORY_OPTIONS: MeasurementPointCategory[] = [
  'UPPER_BODY',
  'ARMS',
  'LOWER_BODY',
  'LENGTH',
  'GENERAL',
  'ACCESSORIES',
];

export const SizingConfigurator: React.FC<SizingConfiguratorProps> = ({
  sizingMode,
  onSizingModeChange,
  rtwSizeSystem,
  onRtwSizeSystemChange,
  customMeasurementKeys,
  onCustomMeasurementKeysChange,
  measurementGender,
  disabled = false,
}) => {
  const measurementFilter = useMemo(
    () =>
      measurementGender && measurementGender !== 'UNISEX'
        ? { gender: measurementGender }
        : undefined,
    [measurementGender],
  );
  const { points, isLoading } = useMeasurementPoints(measurementFilter);
  const [freeformLabel, setFreeformLabel] = useState('');
  const [freeformDescription, setFreeformDescription] = useState('');
  const [freeformCategory, setFreeformCategory] =
    useState<MeasurementPointCategory>('GENERAL');
  const [isSubmittingFreeform, setIsSubmittingFreeform] = useState(false);
  const [addedPoints, setAddedPoints] = useState<MeasurementPoint[]>([]);
  const selectedKeys = customMeasurementKeys;

  const INITIAL_DISPLAY_COUNT = 12;

  const syncSelectedKeys = (nextKeys: string[]) => {
    onCustomMeasurementKeysChange(nextKeys);
  };

  const toggleMeasurementKey = (key: string) => {
    const next = selectedKeys.includes(key)
      ? selectedKeys.filter((existing) => existing !== key)
      : [...selectedKeys, key];
    syncSelectedKeys(next);
  };

  const mergedPoints = useMemo(() => {
    const byKey = new Map<string, MeasurementPoint>();
    const seenLabels = new Set<string>();
    for (const point of points) {
      const normalizedLabel = point.label.trim().toLowerCase();
      if (seenLabels.has(normalizedLabel)) continue;
      seenLabels.add(normalizedLabel);
      byKey.set(point.key, point);
    }
    for (const point of addedPoints) {
      const normalizedLabel = point.label.trim().toLowerCase();
      if (seenLabels.has(normalizedLabel)) continue;
      seenLabels.add(normalizedLabel);
      byKey.set(point.key, point);
    }
    return Array.from(byKey.values());
  }, [addedPoints, points]);

  const handleAddFreeformPoint = async () => {
    const label = freeformLabel.trim();
    const description = freeformDescription.trim();

    if (!label) {
      toast.error('Enter a measurement label');
      return;
    }

    const existing = mergedPoints.find(
      (p) => p.label.trim().toLowerCase() === label.toLowerCase(),
    );
    if (existing) {
      if (!selectedKeys.includes(existing.key)) {
        syncSelectedKeys([...selectedKeys, existing.key]);
        toast.info(`"${existing.label}" already exists — selected it for you`);
      } else {
        toast.info(`"${existing.label}" is already selected`);
      }
      setFreeformLabel('');
      return;
    }

    setIsSubmittingFreeform(true);
    try {
      const response = await MeasurementPointsApi.submitFreeform({
        label,
        description: description || undefined,
        category: freeformCategory,
        gender: measurementGender,
      });

      setAddedPoints((prev) => {
        if (prev.some((point) => point.key === response.point.key)) return prev;
        return [...prev, response.point];
      });

      if (!selectedKeys.includes(response.point.key)) {
        syncSelectedKeys([...selectedKeys, response.point.key]);
      }

      setFreeformLabel('');
      setFreeformDescription('');
      setFreeformCategory('GENERAL');

      toast.success('Custom measurement point added');
    } catch (error: any) {
      const message =
        typeof error?.response?.data?.message === 'string'
          ? error.response.data.message
          : 'Failed to add custom measurement point';
      toast.error(message);
    } finally {
      setIsSubmittingFreeform(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-sm font-bold text-[var(--text-primary)]">Sizing</h2>
        <p className="text-xs text-[var(--text-muted)] mt-0.5">Custom/Hybrid on products requires buyer measurements at add-to-bag.</p>
      </div>

      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
          Product Sizing Mode
        </label>
        <Select
          value={sizingMode}
          onChange={(event) => onSizingModeChange(event.target.value as SizingMode)}
          disabled={disabled}
        >
          <option value="NONE">No Sizing</option>
          <option value="RTW">RTW</option>
          <option value="RTW_PLUS_FITTINGS">RTW + Fittings</option>
        </Select>
      </div>

      {isRtwSizingMode(sizingMode) && (
        <div>
          <label className="block text-xs font-semibold text-gray-600 dark:text-gray-400 mb-1.5">
            RTW Size System
          </label>
          <Select
            value={rtwSizeSystem || 'ALPHA'}
            onChange={(event) => onRtwSizeSystemChange(event.target.value)}
            disabled={disabled}
          >
            {SIZE_SYSTEM_OPTIONS.map((system) => (
              <option key={system} value={system}>
                {system}
              </option>
            ))}
          </Select>
        </div>
      )}

      {isCustomSizingMode(sizingMode) && (
        <div className="space-y-3">
          <StableMeasurementOptions
            options={mergedPoints}
            selectedKeys={selectedKeys}
            onToggle={toggleMeasurementKey}
            disabled={disabled}
            initialLimit={INITIAL_DISPLAY_COUNT}
            emptyLabel={isLoading ? 'Loading measurement points…' : 'No measurement points are available.'}
          />

          {/* Add Custom Measurement Point — compact form */}
          <div className="rounded-lg border border-gray-200/70 dark:border-white/10 p-2.5 space-y-2">
            <p className="text-[11px] font-semibold text-gray-700 dark:text-gray-300">
              Add Custom Point
            </p>
            <div className="flex items-center gap-2">
              <input
                value={freeformLabel}
                onChange={(event) => setFreeformLabel(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    handleAddFreeformPoint();
                  }
                }}
                disabled={disabled || isSubmittingFreeform}
                placeholder="Label (e.g. Round Sleeve)"
                className="flex-1 min-w-[120px] rounded-lg border border-gray-300 dark:border-white/15 bg-white dark:bg-white/5 px-2.5 py-1.5 text-xs text-gray-900 dark:text-white placeholder:text-gray-400"
              />
              <Select
                value={freeformCategory}
                onChange={(event) =>
                  setFreeformCategory(event.target.value as MeasurementPointCategory)
                }
                disabled={disabled || isSubmittingFreeform}
                fullWidth={false}
              >
                {CATEGORY_OPTIONS.map((category) => (
                  <option key={category} value={category}>
                    {category.replace(/_/g, ' ')}
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex items-center gap-2">
              <input
                value={freeformDescription}
                onChange={(event) => setFreeformDescription(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    handleAddFreeformPoint();
                  }
                }}
                disabled={disabled || isSubmittingFreeform}
                placeholder="Optional description"
                className="flex-1 min-w-0 rounded-lg border border-gray-300 dark:border-white/15 bg-white dark:bg-white/5 px-2.5 py-1.5 text-xs text-gray-900 dark:text-white placeholder:text-gray-400"
              />
              <button
                type="button"
                onClick={handleAddFreeformPoint}
                disabled={disabled || isSubmittingFreeform}
                className="inline-flex h-8 items-center justify-center rounded-lg bg-purple-600 px-3 text-xs font-medium text-white hover:bg-purple-700 disabled:opacity-60 shrink-0"
              >
                {isSubmittingFreeform ? '...' : 'Add'}
              </button>
            </div>
            <p className="text-[10px] text-gray-400">Press Enter to add quickly</p>
          </div>
        </div>
      )}

    </div>
  );
};

export default SizingConfigurator;
