import designSource from '@/pages/catalog/CreateDesign.tsx?raw';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import CustomOrderConfigurationEditor, {
  type CustomOrderConfigurationEditorHandle,
} from '@/components/custom-orders/CustomOrderConfigurationEditor';

const getStoreStatus = vi.fn();
const listFabricRuleBases = vi.fn();
const getActiveForProduct = vi.fn();
const getActiveForDesign = vi.fn();
const createFabricRuleBasis = vi.fn();
const createConfiguration = vi.fn();
const updateConfiguration = vi.fn();
const toastError = vi.fn();
const toastSuccess = vi.fn();
const toastInfo = vi.fn();
const useMeasurementPoints = vi.fn();
const submitFreeform = vi.fn();

const measurementRegistryPoints = [
  'WOMEN_BUST',
  'WOMEN_WAIST',
  'WOMEN_HIP',
  'WOMEN_SHOULDER',
  'WOMEN_ARM_LENGTH',
  'WOMEN_THIGH',
  'WOMEN_INSEAM',
  'WOMEN_BACK_WIDTH',
  'WOMEN_NECK',
].map((key, index) => ({
  id: `point-${index + 1}`,
  key,
  label: key.replace(/_/g, ' '),
  description: null,
  category: 'GENERAL',
  gender: 'WOMEN',
  source: 'SYSTEM',
  status: 'APPROVED_GLOBAL',
  brandId: null,
  minValueCm: null,
  maxValueCm: null,
  minValueChildCm: null,
  maxValueChildCm: null,
  sortOrder: index,
  isActive: true,
}));

const defaultFabricRuleBasis = {
  id: 'basis-1',
  label: 'Dress block',
  measurementKeys: ['bust', 'waist'],
  status: 'BRAND_ONLY',
  gender: 'WOMEN',
  createdAt: '2026-03-12T00:00:00.000Z',
  updatedAt: '2026-03-12T00:00:00.000Z',
};

vi.mock('@/api/StoreApi', () => ({
  getStoreStatus: (...args: unknown[]) => getStoreStatus(...args),
}));

vi.mock('@/hooks/useMeasurementPoints', () => ({
  useMeasurementPoints: (...args: unknown[]) => useMeasurementPoints(...args),
}));

vi.mock('@/api/MeasurementPointsApi', () => ({
  MeasurementPointsApi: {
    submitFreeform: (...args: unknown[]) => submitFreeform(...args),
  },
}));

vi.mock('@/api/CustomOrderApi', () => ({
  customOrderConfigurationsApi: {
    listFabricRuleBases: (...args: unknown[]) => listFabricRuleBases(...args),
    getActiveForProduct: (...args: unknown[]) => getActiveForProduct(...args),
    getActiveForDesign: (...args: unknown[]) => getActiveForDesign(...args),
    createFabricRuleBasis: (...args: unknown[]) => createFabricRuleBasis(...args),
    create: (...args: unknown[]) => createConfiguration(...args),
    update: (...args: unknown[]) => updateConfiguration(...args),
  },
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...args: unknown[]) => toastError(...args),
    success: (...args: unknown[]) => toastSuccess(...args),
    info: (...args: unknown[]) => toastInfo(...args),
  },
}));

describe('CustomOrderConfigurationEditor', () => {
  const addMeasurementKey = async (
    user: ReturnType<typeof userEvent.setup>,
    value: string,
    expectedSelectedCount: number,
  ) => {
    const input = screen.getByPlaceholderText('Add missing measurement key');
    await user.clear(input);
    await user.type(input, value);
    await user.click(screen.getByRole('button', { name: 'Add key' }));
    await waitFor(() => {
      expect(screen.queryAllByTitle('Remove measurement key')).toHaveLength(expectedSelectedCount);
    });
  };

  const enterTiming = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.type(screen.getByRole('textbox', { name: /production lead days/i }), '7');
    await user.type(screen.getByRole('textbox', { name: /min delivery/i }), '2');
    await user.type(screen.getByRole('textbox', { name: /max delivery/i }), '5');
  };

  beforeEach(() => {
    vi.clearAllMocks();
    getStoreStatus.mockResolvedValue({
      brandId: 'brand-1',
      isStoreOpen: true,
      isSetupComplete: true,
      missingFields: [],
      profile: {
        name: 'Ada Atelier',
        tags: [],
      },
    });
    listFabricRuleBases.mockResolvedValue([defaultFabricRuleBasis]);
    createFabricRuleBasis.mockResolvedValue({
      id: 'hidden-basis-1',
      label: 'Product fabric rules',
      measurementKeys: ['BUST'],
      status: 'BRAND_ONLY',
      gender: 'WOMEN',
      createdAt: '2026-03-12T00:00:00.000Z',
      updatedAt: '2026-03-12T00:00:00.000Z',
    });
    getActiveForProduct.mockResolvedValue(null);
    getActiveForDesign.mockResolvedValue(null);
    useMeasurementPoints.mockReturnValue({
      points: [],
      isLoading: false,
    });
    submitFreeform.mockImplementation((payload: any) =>
      Promise.resolve({
        point: {
          id: 'freeform-created-1',
          key: String(payload?.label ?? '')
            .trim()
            .toUpperCase()
            .replace(/\s+/g, '_'),
          label: String(payload?.label ?? ''),
          description: null,
          category: payload?.category ?? 'GENERAL',
          gender: payload?.gender ?? null,
          source: 'BRAND_FREEFORM',
          status: 'BRAND_ONLY',
          brandId: 'brand-1',
          minValueCm: null,
          maxValueCm: null,
          isActive: true,
        },
        fuzzyMatches: [],
      }),
    );
    createConfiguration.mockResolvedValue({
      id: 'configuration-1',
      brandId: 'brand-1',
      sourceType: 'PRODUCT',
      sourceId: 'product-1',
      title: 'Bespoke blazer',
      buyerInstructionText: 'Bring your final measurements.',
      requiredMeasurementKeys: ['bust', 'waist'],
      requiredFreeformPointIds: [],
      baseProductionCharge: '120000',
      fabricCostPerYard: '10000',
      rushEnabled: false,
      rushFee: null,
      rushProductionLeadDays: null,
      productionLeadDays: 7,
      deliveryMinDays: 2,
      deliveryMaxDays: 5,
      deliveryScope: 'Nigeria',
      revisionPolicy: 'One revision after delivery confirmation.',
      returnPolicy: 'Custom orders are not returnable except where required by policy.',
      defectPolicy: 'Defects and material faults are reviewed through support.',
      fabricSourcingMode: 'BRAND_SOURCED',
      notes: null,
      isActive: true,
      currentVersion: 1,
      fabricRuleBasis: {
        id: 'basis-1',
        label: 'Dress block',
        measurementKeys: ['bust', 'waist'],
      },
      rules: [
        {
          id: 'rule-1',
          priority: 1,
          conditionsJson: {},
          outputYards: '4',
          isFallback: true,
        },
      ],
    });
  });

  it('shows the save-first state when the source has not been persisted yet', () => {
    render(<CustomOrderConfigurationEditor sourceType="PRODUCT" measurementKeys={['bust', 'waist']} />);

    expect(
      screen.getByText(
        /Custom-order settings are stored as one complete configuration/i,
      ),
    ).toBeInTheDocument();
    expect(screen.queryByPlaceholderText('Select a fabric-rule basis')).not.toBeInTheDocument();
    expect(getStoreStatus).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Create configuration' })).not.toBeInTheDocument();
  });

  it('starts new timings blank and requires real values before building a draft', async () => {
    const user = userEvent.setup();
    const editorRef = createRef<CustomOrderConfigurationEditorHandle>();
    render(
      <CustomOrderConfigurationEditor
        ref={editorRef}
        sourceType="PRODUCT"
        sourceId="product-1"
        measurementKeys={[]}
        maxProductionLeadDays={7}
        defaultProductionLeadLabel="4–7 days"
      />,
    );

    const lead = await screen.findByRole('textbox', { name: /production lead days/i });
    const minimum = screen.getByRole('textbox', { name: /min delivery/i });
    const maximum = screen.getByRole('textbox', { name: /max delivery/i });
    expect(lead).toHaveValue('');
    expect(minimum).toHaveValue('');
    expect(maximum).toHaveValue('');
    expect(lead).toHaveAttribute('placeholder', 'e.g. 4');

    act(() => expect(editorRef.current!.buildConfigurationDraft()).toBeNull());
    expect(screen.getByText('Enter the production timeline in days.')).toBeVisible();
    expect(screen.getByText('Enter the minimum delivery days.')).toBeVisible();
    expect(screen.getByText('Enter the maximum delivery days.')).toBeVisible();

    await enterTiming(user);
    expect(screen.getByText('Estimated total from acceptance: 9–12 days.')).toBeVisible();
  });

  it.each(['PRODUCT', 'DESIGN'] as const)('flags a reversed %s delivery range before submit and clears it when corrected', async (sourceType) => {
    const user = userEvent.setup();
    const onCompletenessChange = vi.fn();
    const editorRef = createRef<CustomOrderConfigurationEditorHandle>();
    render(
      <CustomOrderConfigurationEditor
        ref={editorRef}
        sourceType={sourceType}
        measurementKeys={[]}
        maxProductionLeadDays={5}
        onCompletenessChange={onCompletenessChange}
      />,
    );
    const lead = await screen.findByRole('textbox', { name: /production lead days/i });
    const minimum = screen.getByRole('textbox', { name: /min delivery/i });
    const maximum = screen.getByRole('textbox', { name: /max delivery/i });
    expect(screen.getByText('Enter all three values to see the total estimate.')).toBeVisible();
    await user.type(lead, '3');
    await user.type(minimum, '4');
    await user.type(maximum, '2');
    const issue = 'Minimum delivery days cannot exceed maximum delivery days.';
    expect(maximum).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText(issue)).toBeVisible();
    expect(screen.getByText('Correct the highlighted timing to see the total estimate.')).toBeVisible();
    expect(onCompletenessChange).toHaveBeenLastCalledWith(expect.arrayContaining([issue]));

    await user.clear(minimum);
    await user.type(minimum, '2');
    expect(maximum).toHaveAttribute('aria-invalid', 'false');
    expect(screen.queryByText(issue)).not.toBeInTheDocument();
    expect(screen.getByText('Estimated total from acceptance: 5 days.')).toBeVisible();
    expect(onCompletenessChange.mock.lastCall?.[0]).not.toContain(issue);
  });

  it('uses the completeness callback to gate the Design publishing UI and confirm action', () => {
    expect(designSource).toMatch(/const isValid = isDesignMetadataValid &&\s*!priceRangeError.summary &&\s*customOrderIssues !== null &&\s*customOrderIssues.length === 0;/);
    expect(designSource).toContain('onCompletenessChange={handleCustomOrderCompletenessChange}');
    expect(designSource).toContain('disabled={!isValid || isSubmitting}');
    expect(designSource).toContain('if (isSubmitting || !isValid) return;');
    expect(designSource).not.toContain('defaultBaseCharge={minPrice}');
    expect(designSource).not.toContain('ready for immediate publishing');
  });

  it('reports Design readiness from the full submission validator without product-price autofill', async () => {
    const user = userEvent.setup();
    const onCompletenessChange = vi.fn();
    const editorRef = createRef<CustomOrderConfigurationEditorHandle>();
    render(
      <CustomOrderConfigurationEditor
        ref={editorRef}
        sourceType="DESIGN"
        sourceId="design-1"
        measurementKeys={[]}
        defaultBaseCharge={135000}
        maxProductionLeadDays={7}
        onCompletenessChange={onCompletenessChange}
      />,
    );
    const base = await screen.findByRole('textbox', { name: /base charge/i });
    expect(base).toHaveValue('');
    expect(onCompletenessChange.mock.lastCall?.[0]).not.toHaveLength(0);
    await user.type(base, '95000');
    await user.type(screen.getByRole('textbox', { name: /material cost per yard/i }), '8800');
    await enterTiming(user);
    expect(onCompletenessChange.mock.lastCall?.[0]).not.toHaveLength(0);
    await addMeasurementKey(user, 'BUST', 1);
    await waitFor(() => expect(onCompletenessChange).toHaveBeenLastCalledWith([]));
    expect(screen.queryByText(/differs from the product price/i)).not.toBeInTheDocument();
    const maximum = screen.getByRole('textbox', { name: /max delivery/i });
    await user.clear(maximum);
    await user.type(maximum, '1');
    expect(onCompletenessChange).toHaveBeenLastCalledWith(expect.arrayContaining([
      'Minimum delivery days cannot exceed maximum delivery days.',
    ]));
    await user.clear(maximum);
    await user.type(maximum, '5');
    await waitFor(() => expect(onCompletenessChange).toHaveBeenLastCalledWith([]));
    act(() => expect(editorRef.current!.buildConfigurationDraft()).toMatchObject({
      baseProductionCharge: '95000',
      deliveryMinDays: 2,
      deliveryMaxDays: 5,
    }));
    expect(toastError).not.toHaveBeenCalled();
  });

  it('keeps timing numbers from a saved draft configuration', async () => {
    const fixture = await createConfiguration();
    getActiveForDesign.mockResolvedValue({ ...fixture, productionLeadDays: 4, deliveryMinDays: 3, deliveryMaxDays: 6 });
    render(
      <CustomOrderConfigurationEditor
        sourceType="DESIGN"
        sourceId="design-1"
        measurementKeys={[]}
        maxProductionLeadDays={7}
      />,
    );

    expect(await screen.findByRole('textbox', { name: /production lead days/i })).toHaveValue('4');
    expect(screen.getByRole('textbox', { name: /min delivery/i })).toHaveValue('3');
    expect(screen.getByRole('textbox', { name: /max delivery/i })).toHaveValue('6');
    expect(screen.getByText('Estimated total from acceptance: 7–10 days.')).toBeVisible();
  });

  it('saves a new custom-order configuration for a persisted source', async () => {
    const user = userEvent.setup();
    const editorRef = createRef<CustomOrderConfigurationEditorHandle>();

    render(
      <CustomOrderConfigurationEditor
        ref={editorRef}
        sourceType="PRODUCT"
        sourceId="product-1"
        measurementKeys={[]}
        measurementGender="WOMEN"
      />,
    );

    await waitFor(() => {
      expect(getStoreStatus).toHaveBeenCalled();
      expect(listFabricRuleBases).toHaveBeenCalledWith({ includeBrandOnly: true });
      expect(getActiveForProduct).toHaveBeenCalledWith('product-1');
    });

    await addMeasurementKey(user, 'BUST', 1);

    await user.type(screen.getByRole('textbox', { name: /buyer instructions/i }), 'Bring your final measurements.');
    await user.type(screen.getByRole('textbox', { name: /base charge/i }), '120000');
    await user.type(screen.getByRole('textbox', { name: /material cost per yard/i }), '10000');
    await enterTiming(user);

    await waitFor(() => {
      expect(editorRef.current).not.toBeNull();
    });

    await act(async () => {
      const saved = await editorRef.current!.saveConfiguration();
      expect(saved).toBe(true);
    });

    expect(createConfiguration).toHaveBeenCalledWith(
      expect.objectContaining({
        sourceType: 'PRODUCT',
        sourceId: 'product-1',
        buyerInstructionText: 'Bring your final measurements.',
        requiredMeasurementKeys: ['BUST'],
        fabricRuleBasisId: 'hidden-basis-1',
        baseProductionCharge: '120000',
        fabricCostPerYard: '10000',
        productionLeadDays: 7,
        deliveryMinDays: 2,
        deliveryMaxDays: 5,
      }),
    );
    expect(createFabricRuleBasis).toHaveBeenCalledWith(
      expect.objectContaining({
        label: 'Product fabric rules',
        measurementKeys: ['BUST'],
        gender: 'WOMEN',
      }),
    );

    expect(screen.getByText('Configuration v1')).toBeInTheDocument();
    expect(toastSuccess).toHaveBeenCalledWith('Custom-order configuration created.');
  });

  it('requires rush fee and rush lead days before saving when rush is enabled', async () => {
    const user = userEvent.setup();
    const editorRef = createRef<CustomOrderConfigurationEditorHandle>();

    render(
      <CustomOrderConfigurationEditor
        ref={editorRef}
        sourceType="PRODUCT"
        sourceId="product-1"
        measurementKeys={[]}
        measurementGender="WOMEN"
      />,
    );

    await waitFor(() => {
      expect(getStoreStatus).toHaveBeenCalled();
      expect(listFabricRuleBases).toHaveBeenCalledWith({ includeBrandOnly: true });
      expect(getActiveForProduct).toHaveBeenCalledWith('product-1');
    });

    await addMeasurementKey(user, 'BUST', 1);

    await user.type(screen.getByRole('textbox', { name: /buyer instructions/i }), 'Bring your final measurements.');
    await user.type(screen.getByRole('textbox', { name: /base charge/i }), '120000');
    await user.type(screen.getByRole('textbox', { name: /material cost per yard/i }), '10000');
    await enterTiming(user);
    await user.click(screen.getByRole('checkbox', { name: /rush ordering enabled/i }));

    await waitFor(() => {
      expect(editorRef.current).not.toBeNull();
    });

    await act(async () => {
      const saved = await editorRef.current!.saveConfiguration();
      expect(saved).toBe(false);
    });

    expect(toastError).toHaveBeenCalledWith('Some required fields need attention.');
    expect(screen.getByText('Rush fee is required.')).toBeInTheDocument();
    expect(screen.getByText('Rush production lead days are required.')).toBeInTheDocument();
    expect(createConfiguration).not.toHaveBeenCalled();
  });

  it('shows registry guidance and requires measurement points before saving', async () => {
    const user = userEvent.setup();
    const editorRef = createRef<CustomOrderConfigurationEditorHandle>();

    render(
      <CustomOrderConfigurationEditor
        ref={editorRef}
        sourceType="PRODUCT"
        sourceId="product-1"
        measurementKeys={[]}
        measurementGender="WOMEN"
      />,
    );

    await waitFor(() => {
      expect(getStoreStatus).toHaveBeenCalled();
      expect(listFabricRuleBases).toHaveBeenCalledWith({ includeBrandOnly: true });
      expect(getActiveForProduct).toHaveBeenCalledWith('product-1');
    });

    expect(screen.getByText('No measurement points are available. Run the measurement registry seed or contact an admin.')).toBeInTheDocument();

    await user.type(screen.getByRole('textbox', { name: /base charge/i }), '120000');
    await user.type(screen.getByRole('textbox', { name: /material cost per yard/i }), '10000');
    await enterTiming(user);

    await waitFor(() => {
      expect(editorRef.current).not.toBeNull();
    });

    await act(async () => {
      const saved = await editorRef.current!.saveConfiguration();
      expect(saved).toBe(false);
    });

    expect(toastError).toHaveBeenCalledWith('Some required fields need attention.');
    expect(screen.getByText('Select at least one required measurement point for custom orders.')).toBeInTheDocument();
    expect(createConfiguration).not.toHaveBeenCalled();
  });

  it('shows rush fee validation inline and blocks save when the rush fee is invalid', async () => {
    const user = userEvent.setup();
    const editorRef = createRef<CustomOrderConfigurationEditorHandle>();

    render(
      <CustomOrderConfigurationEditor
        ref={editorRef}
        sourceType="PRODUCT"
        sourceId="product-1"
        measurementKeys={[]}
        measurementGender="WOMEN"
      />,
    );

    await waitFor(() => {
      expect(getStoreStatus).toHaveBeenCalled();
      expect(listFabricRuleBases).toHaveBeenCalledWith({ includeBrandOnly: true });
      expect(getActiveForProduct).toHaveBeenCalledWith('product-1');
    });

    await addMeasurementKey(user, 'BUST', 1);

    await addMeasurementKey(user, 'BUST', 1);

    await user.type(screen.getByRole('textbox', { name: /buyer instructions/i }), 'Bring your final measurements.');
    await user.type(screen.getByRole('textbox', { name: /base charge/i }), '120000');
    await user.type(screen.getByRole('textbox', { name: /material cost per yard/i }), '10000');
    await enterTiming(user);
    await user.click(screen.getByRole('checkbox', { name: /rush ordering enabled/i }));
    await user.clear(screen.getByPlaceholderText('e.g. 5000'));
    await user.type(screen.getByPlaceholderText('e.g. 5000'), '0');
    await user.clear(screen.getByPlaceholderText('e.g. 3'));
    await user.type(screen.getByPlaceholderText('e.g. 3'), '3');

    await waitFor(() => {
      expect(editorRef.current).not.toBeNull();
    });

    await act(async () => {
      const saved = await editorRef.current!.saveConfiguration();
      expect(saved).toBe(false);
    });

    expect(screen.getByText('Rush fee must be a positive number.')).toBeInTheDocument();
    expect(toastError).toHaveBeenCalledWith('Rush fee must be a positive number.');
    expect(createConfiguration).not.toHaveBeenCalled();
  });

  it('creates a hidden fabric-rule basis when none exists yet', async () => {
    const user = userEvent.setup();
    const editorRef = createRef<CustomOrderConfigurationEditorHandle>();

    listFabricRuleBases.mockResolvedValue([]);
    createFabricRuleBasis.mockResolvedValue({
      id: 'hidden-basis-1',
      label: 'Product fabric rules',
      measurementKeys: ['bust', 'waist'],
      status: 'BRAND_ONLY',
      gender: 'WOMEN',
      createdAt: '2026-03-12T00:00:00.000Z',
      updatedAt: '2026-03-12T00:00:00.000Z',
    });

    render(
      <CustomOrderConfigurationEditor
        ref={editorRef}
        sourceType="PRODUCT"
        sourceId="product-1"
        sourceTitle="Tailored jacket"
        measurementKeys={[]}
        measurementGender="WOMEN"
      />,
    );

    await waitFor(() => {
      expect(getStoreStatus).toHaveBeenCalled();
      expect(listFabricRuleBases).toHaveBeenCalledWith({ includeBrandOnly: true });
      expect(getActiveForProduct).toHaveBeenCalledWith('product-1');
    });

    await addMeasurementKey(user, 'BUST', 1);

    await user.type(screen.getByRole('textbox', { name: /buyer instructions/i }), 'Bring your final measurements.');
    await user.type(screen.getByRole('textbox', { name: /base charge/i }), '120000');
    await user.type(screen.getByRole('textbox', { name: /material cost per yard/i }), '10000');
    await enterTiming(user);

    await waitFor(() => {
      expect(editorRef.current).not.toBeNull();
    });

    await act(async () => {
      const saved = await editorRef.current!.saveConfiguration();
      expect(saved).toBe(true);
    });

    expect(createFabricRuleBasis).toHaveBeenCalledWith(
      expect.objectContaining({
        label: 'Tailored jacket fabric rules',
        measurementKeys: ['BUST'],
        gender: 'WOMEN',
      }),
    );
    expect(createConfiguration).toHaveBeenCalledWith(
      expect.objectContaining({
        sourceType: 'PRODUCT',
        sourceId: 'product-1',
        fabricRuleBasisId: 'hidden-basis-1',
      }),
    );
  });

  it('does not auto-seed the full registry as required keys for a new configuration', async () => {
    useMeasurementPoints.mockReturnValue({
      points: measurementRegistryPoints,
      isLoading: false,
    });

    render(
      <CustomOrderConfigurationEditor
        sourceType="PRODUCT"
        sourceId="product-1"
        measurementKeys={measurementRegistryPoints.map((point) => point.key)}
        measurementGender="WOMEN"
      />,
    );

    await waitFor(() => {
      expect(getStoreStatus).toHaveBeenCalled();
      expect(listFabricRuleBases).toHaveBeenCalledWith({ includeBrandOnly: true });
      expect(getActiveForProduct).toHaveBeenCalledWith('product-1');
    });

    expect(screen.queryAllByTitle('Remove measurement key')).toHaveLength(0);
  });

  it('shows no second measurement picker when the product form already owns the points', async () => {
    const onEdit = vi.fn();
    render(
      <CustomOrderConfigurationEditor
        sourceType="PRODUCT"
        measurementKeys={['bust', 'waist']}
        sharedMeasurements={{ onEdit, onAdoptKeys: vi.fn() }}
      />,
    );

    expect(await screen.findByText('Uses the 2 measurement points selected in Sizing.')).toBeTruthy();
    expect(screen.queryByText('Left in pool')).toBeNull();
    expect(screen.queryByText('In use')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Edit in Sizing' }));
    expect(onEdit).toHaveBeenCalledTimes(1);
  });
});
