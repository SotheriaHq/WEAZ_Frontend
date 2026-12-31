import { act, fireEvent, render as renderComponent, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import CustomOrderComposerPage from '@/pages/custom-orders/CustomOrderComposerPage';
import { customOrderQueueApi } from '@/api/CustomOrderQueueApi';
import { customOrdersBuyerApi } from '@/api/CustomOrderApi';

const getById = vi.fn();
const getMyProfile = vi.fn();
const updateProfile = vi.fn();
const previewPrice = vi.fn();
const dispatchMock = vi.fn();
const render = (ui: ReactNode) => renderComponent(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);

vi.mock('@/api/CustomOrderQueueApi', () => ({
  customOrderQueueApi: { brand: vi.fn().mockResolvedValue({ intakeAllowed: true, jumpAvailable: false, counts: { PENDING: 0, UP_NEXT: 0, ACTIVE: 0, IN_DELIVERY: 0 }, capacity: { tierKey: 'THREAD', active: 2, inDelivery: 2 } }) },
}));

vi.mock('react-redux', () => ({
  useDispatch: () => dispatchMock,
  useSelector: (selector: (state: unknown) => unknown) =>
    selector({
      user: {
        profile: {
          firstName: 'Ada',
          lastName: 'Okafor',
          email: 'ada@example.com',
          phoneNumber: '08000000000',
          address: '42 Allen Avenue',
          brandCity: 'Lagos',
          brandState: 'Lagos',
          brandCountry: 'Nigeria',
        },
      },
    }),
}));

vi.mock('@/api/CustomOrderApi', () => ({
  customOrderConfigurationsApi: {
    getById: (...args: unknown[]) => getById(...args),
  },
  customOrdersBuyerApi: {
    previewPrice: (...args: unknown[]) => previewPrice(...args),
    create: vi.fn(),
    getDisplayChartPreference: vi.fn().mockResolvedValue({ displayChartFamily: 'UK', updatedAtMs: Date.now() }),
    updateDisplayChartPreference: vi.fn(),
  },
}));

vi.mock('@/api/SizeFitApi', () => ({
  SizeFitApi: {
    getMyProfile: (...args: unknown[]) => getMyProfile(...args),
    updateProfile: (...args: unknown[]) => updateProfile(...args),
  },
}));

vi.mock('sonner', () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn(),
  },
}));

vi.mock('@/services/LocationService', () => ({
  locationService: {
    getCountries: vi.fn().mockResolvedValue([
      { name: 'Nigeria', iso2: 'NG' },
      { name: 'Ghana', iso2: 'GH' },
    ]),
    getStates: vi.fn().mockResolvedValue([
      { name: 'Lagos', state_code: 'LA' },
      { name: 'Abuja', state_code: 'FC' },
    ]),
    getCities: vi.fn().mockResolvedValue(['Ikeja', 'Lekki', 'Lagos']),
  },
  LOCATION_FIELD_LABELS: {
    country: 'Country',
    state: 'State / Province',
    city: 'City / LGA',
  },
}));

describe('CustomOrderComposerPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    dispatchMock.mockReset();
    getMyProfile.mockResolvedValue({ measurements: {} });
    updateProfile.mockResolvedValue({ measurements: {}, preferredLengthUnit: 'CM' });
    previewPrice.mockResolvedValue({
      quoteStatus: 'AUTO_PRICED',
      configurationVersionId: 'version-1',
      checkoutIntentId: 'intent-1',
      buyerPriceSummary: { grandTotal: 120000, currency: 'NGN' },
    });
  });

  it('shows unavailable state when the requested configuration is not found', async () => {
    getById.mockRejectedValue({ response: { data: { message: 'Not found' } } });

    render(
      <MemoryRouter initialEntries={['/custom-orders/new?configurationId=configuration-1']}>
        <Routes>
          <Route path="/custom-orders/new" element={<CustomOrderComposerPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(getById).toHaveBeenCalledWith('configuration-1');
    });

    expect(screen.getByText('Choose a piece to have made for you')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Browse designs' })).toBeInTheDocument();
  });

  it('renders required measurements when an active configuration exists', async () => {
    getById.mockResolvedValue({
      id: 'configuration-1',
      brandId: 'brand-1',
      sourceType: 'PRODUCT',
      sourceId: 'product-1',
      title: 'Bespoke blazer',
      buyerInstructionText: 'Add precise body measurements.',
      requiredMeasurementKeys: ['bust', 'waist'],
      requiredFreeformPointIds: [],
      baseProductionCharge: '120000',
      fabricCostPerYard: '10000',
      rushEnabled: true,
      rushFee: '25000',
      productionLeadDays: 7,
      deliveryMinDays: 2,
      deliveryMaxDays: 5,
      deliveryScope: 'Nigeria',
      revisionPolicy: 'One revision.',
      returnPolicy: 'No returns.',
      defectPolicy: 'Defects only.',
      fabricSourcingMode: 'BRAND_SOURCED',
      isActive: true,
      currentVersion: 1,
      brand: { id: 'brand-1', name: 'Ada Atelier' },
      rules: [],
      versions: [{ id: 'version-1', version: 1, createdAt: '2026-03-12T00:00:00.000Z' }],
    });

    render(
      <MemoryRouter initialEntries={['/custom-orders/new?configurationId=configuration-1']}>
        <Routes>
          <Route path="/custom-orders/new" element={<CustomOrderComposerPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Bespoke blazer')).toBeInTheDocument();
    });

    expect(screen.getByText('Measurement profile')).toBeInTheDocument();
    expect(screen.getByText('Bust')).toBeInTheDocument();
    expect(screen.getByText('Waist')).toBeInTheDocument();
    expect(screen.queryByText('Payment split notice')).not.toBeInTheDocument();
    expect(screen.queryByText('Live size recommendation')).not.toBeInTheDocument();
    expect(screen.getByText('Nigeria')).toBeInTheDocument();
    const currency = (value: number) => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN' }).format(value);
    const baseAmount = screen.getByText('Base production charge').parentElement!.lastElementChild!;
    expect(baseAmount.textContent).toBe(currency(120000));
    expect(baseAmount).toHaveClass('money', 'font-bold', 'text-[color:var(--wiez-action-brand)]');
    const rushAmount = screen.getByText(currency(25000));
    expect(rushAmount).toHaveClass('money', 'font-bold', 'text-[color:var(--wiez-action-brand)]');
    expect(rushAmount.parentElement).not.toHaveClass('money');
  });

  it('renders and submits freeform measurement keys resolved from the active configuration', async () => {
    getById.mockResolvedValue({
      id: 'configuration-1',
      brandId: 'brand-1',
      sourceType: 'PRODUCT',
      sourceId: 'product-1',
      title: 'Bespoke blazer',
      buyerInstructionText: 'Add precise body measurements.',
      requiredMeasurementKeys: ['WOMEN_WAIST'],
      requiredFreeformPointIds: ['point-shoulder'],
      resolvedRequiredMeasurementKeys: ['WOMEN_WAIST', 'BRAND_SHOULDER'],
      requiredMeasurementPoints: [
        {
          id: 'point-shoulder',
          key: 'BRAND_SHOULDER',
          label: 'Shoulder',
          description: 'Brand-specific shoulder measurement.',
          minValueCm: 1,
          maxValueCm: 300,
        },
      ],
      baseProductionCharge: '120000',
      fabricCostPerYard: '10000',
      rushEnabled: false,
      rushFee: null,
      productionLeadDays: 7,
      deliveryMinDays: 2,
      deliveryMaxDays: 5,
      deliveryScope: 'Nigeria',
      revisionPolicy: 'One revision.',
      returnPolicy: 'No returns.',
      defectPolicy: 'Defects only.',
      fabricSourcingMode: 'BRAND_SOURCED',
      isActive: true,
      currentVersion: 1,
      brand: { id: 'brand-1', name: 'Ada Atelier' },
      rules: [],
      versions: [{ id: 'version-1', version: 1, createdAt: '2026-03-12T00:00:00.000Z' }],
    });

    render(
      <MemoryRouter initialEntries={['/custom-orders/new?configurationId=configuration-1']}>
        <Routes>
          <Route path="/custom-orders/new" element={<CustomOrderComposerPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Bespoke blazer')).toBeInTheDocument();
    });

    fireEvent.change(screen.getAllByPlaceholderText('0')[0], { target: { value: '70' } });
    fireEvent.change(screen.getAllByPlaceholderText('0')[1], { target: { value: '40' } });
    fireEvent.click(screen.getByText(/I confirm these measurement values/i).closest('label')!.querySelector('input')!);
    fireEvent.click(screen.getByText(/I confirm these measurements were reviewed/i).closest('label')!.querySelector('input')!);
    fireEvent.click(screen.getByRole('button', { name: /Lock price preview/i }));

    await waitFor(() => {
      expect(previewPrice).toHaveBeenCalledWith(
        expect.objectContaining({
          measurementValues: expect.objectContaining({
            WOMEN_WAIST: 70,
            BRAND_SHOULDER: 40,
          }),
        }),
      );
    });
  });

  it('uses the canonical monetary role for all quoted charges, including zero values and rush', async () => {
    previewPrice.mockResolvedValue({ quoteStatus: 'AUTO_PRICED', configurationVersionId: 'version-1', checkoutIntentId: 'intent-1', currency: 'NGN', buyerPriceSummary: { grandTotal: 160000, currency: 'NGN', subtotal: 150000, fabricCharge: 20000, rushFee: 10000, queueJumpFee: 0, vatAmount: 0, shippingFee: 10000 } });
    getById.mockResolvedValue({
      id: 'configuration-1',
      brandId: 'brand-1',
      sourceType: 'PRODUCT',
      sourceId: 'product-1',
      title: 'Bespoke blazer',
      buyerInstructionText: 'Add precise body measurements.',
      requiredMeasurementKeys: ['WOMEN_WAIST'],
      requiredFreeformPointIds: ['point-shoulder'],
      resolvedRequiredMeasurementKeys: ['WOMEN_WAIST', 'BRAND_SHOULDER'],
      requiredMeasurementPoints: [
        {
          id: 'point-shoulder',
          key: 'BRAND_SHOULDER',
          label: 'Shoulder',
          description: 'Brand-specific shoulder measurement.',
          minValueCm: 1,
          maxValueCm: 300,
        },
      ],
      baseProductionCharge: '120000',
      fabricCostPerYard: '10000',
      rushEnabled: true,
      rushFee: '10000',
      productionLeadDays: 7,
      deliveryMinDays: 2,
      deliveryMaxDays: 5,
      deliveryScope: 'Nigeria',
      revisionPolicy: 'One revision.',
      returnPolicy: 'No returns.',
      defectPolicy: 'Defects only.',
      fabricSourcingMode: 'BRAND_SOURCED',
      isActive: true,
      currentVersion: 1,
      brand: { id: 'brand-1', name: 'Ada Atelier' },
      rules: [],
      versions: [{ id: 'version-1', version: 1, createdAt: '2026-03-12T00:00:00.000Z' }],
    });

    render(
      <MemoryRouter initialEntries={['/custom-orders/new?configurationId=configuration-1']}>
        <Routes>
          <Route path="/custom-orders/new" element={<CustomOrderComposerPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Bespoke blazer')).toBeInTheDocument();
    });

    fireEvent.change(screen.getAllByPlaceholderText('0')[0], { target: { value: '70' } });
    fireEvent.change(screen.getAllByPlaceholderText('0')[1], { target: { value: '40' } });
    fireEvent.click(screen.getByText(/I confirm these measurement values/i).closest('label')!.querySelector('input')!);
    fireEvent.click(screen.getByText(/I confirm these measurements were reviewed/i).closest('label')!.querySelector('input')!);
    fireEvent.click(screen.getByRole('checkbox', { name: /Rush production/i }));
    fireEvent.click(screen.getByRole('button', { name: /Lock price preview/i }));

    await waitFor(() => {
      expect(previewPrice).toHaveBeenCalledWith(
        expect.objectContaining({
          rushSelected: true,
          measurementValues: expect.objectContaining({
            WOMEN_WAIST: 70,
            BRAND_SHOULDER: 40,
          }),
        }),
      );
    });
    await screen.findByText('Grand total');
    const amounts = { 'Base production charge': 120000, 'Fabric charge': 20000, 'Rush fee': 10000, 'Garment subtotal': 150000, 'Paid jump fee': 0, VAT: 0, Shipping: 10000, 'Grand total': 160000 };
    for (const [label, value] of Object.entries(amounts)) {
      const labelNode = screen.getByText(label, { exact: true });
      const amount = labelNode.parentElement!.lastElementChild!;
      expect(labelNode).not.toHaveClass('money');
      expect(amount).toHaveClass('money', 'font-bold', 'text-[color:var(--wiez-action-brand)]');
      expect(amount.textContent).toBe(new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN' }).format(value));
    }
  });

  it('leaves the measurement box for the shopper to tick when saved numbers are filled in', async () => {
    getMyProfile.mockResolvedValue({
      measurements: { WOMEN_WAIST: 70 }, preferredLengthUnit: 'CM', lastUpdatedAt: new Date().toISOString(),
    });
    getById.mockResolvedValue({
      id: 'configuration-1', brandId: 'brand-1', sourceType: 'PRODUCT', sourceId: 'product-1', title: 'Bespoke blazer',
      requiredMeasurementKeys: ['WOMEN_WAIST'], requiredFreeformPointIds: [], baseProductionCharge: '120000',
      fabricCostPerYard: '10000', rushEnabled: false, rushFee: null, productionLeadDays: 7, deliveryMinDays: 2,
      deliveryMaxDays: 5, deliveryScope: 'Nigeria', fabricSourcingMode: 'BRAND_SOURCED', isActive: true, currentVersion: 1,
      brand: { id: 'brand-1', name: 'Ada Atelier' }, rules: [],
      versions: [{ id: 'version-1', version: 1, createdAt: '2026-03-12T00:00:00.000Z' }],
    });
    render(
      <MemoryRouter initialEntries={['/custom-orders/new?configurationId=configuration-1']}>
        <Routes><Route path="/custom-orders/new" element={<CustomOrderComposerPage />} /></Routes>
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getAllByPlaceholderText('0')[0]).toHaveValue('70'));
    const box = screen.getByText(/I confirm these measurement values/i).closest('label')!.querySelector('input')!;
    expect(box).not.toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: /Lock price preview/i }));
    expect(previewPrice).not.toHaveBeenCalled();
    fireEvent.click(box);
    fireEvent.click(screen.getByRole('button', { name: /Lock price preview/i }));
    await waitFor(() => expect(previewPrice).toHaveBeenCalledTimes(1));
  });

  it('drops the locked price when the delivery state changes', async () => {
    getById.mockResolvedValue({
      id: 'configuration-1', brandId: 'brand-1', sourceType: 'PRODUCT', sourceId: 'product-1', title: 'Bespoke blazer',
      requiredMeasurementKeys: ['WOMEN_WAIST'], requiredFreeformPointIds: [], baseProductionCharge: '120000', fabricCostPerYard: '10000',
      rushEnabled: false, rushFee: null, productionLeadDays: 7, deliveryMinDays: 2, deliveryMaxDays: 5, deliveryScope: 'Nigeria',
      revisionPolicy: 'One revision.', returnPolicy: 'No returns.', defectPolicy: 'Defects only.', fabricSourcingMode: 'BRAND_SOURCED',
      isActive: true, currentVersion: 1, brand: { id: 'brand-1', name: 'Ada Atelier' }, rules: [],
      versions: [{ id: 'version-1', version: 1, createdAt: '2026-03-12T00:00:00.000Z' }],
    });
    render(
      <MemoryRouter initialEntries={['/custom-orders/new?configurationId=configuration-1']}>
        <Routes><Route path="/custom-orders/new" element={<CustomOrderComposerPage />} /></Routes>
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getByText('Bespoke blazer')).toBeInTheDocument());
    fireEvent.change(screen.getAllByPlaceholderText('0')[0], { target: { value: '70' } });
    fireEvent.click(screen.getByText(/I confirm these measurement values/i).closest('label')!.querySelector('input')!);
    const recency = screen.queryByText(/I confirm these measurements were reviewed/i);
    if (recency) fireEvent.click(recency.closest('label')!.querySelector('input')!);
    fireEvent.click(screen.getByRole('button', { name: /Lock price preview/i }));
    await waitFor(() => expect(screen.getByText(/Your price is locked/)).toBeInTheDocument());

    const stateField = document.getElementById('custom-order-delivery-stateRegion')!;
    fireEvent.click(stateField.querySelector('button[aria-haspopup="listbox"]')!);
    fireEvent.click(await screen.findByRole('option', { name: 'Abuja' }));

    await waitFor(() => expect(screen.queryByText(/Your price is locked/)).not.toBeInTheDocument());
    expect(screen.getByText(/Lock the price preview above/)).toBeInTheDocument();
  });

  it('flags each incomplete delivery field by name instead of only toasting', async () => {
    getById.mockResolvedValue({
      id: 'configuration-1',
      brandId: 'brand-1',
      sourceType: 'PRODUCT',
      sourceId: 'product-1',
      title: 'Bespoke blazer',
      requiredMeasurementKeys: ['WOMEN_WAIST'],
      requiredFreeformPointIds: [],
      baseProductionCharge: '120000',
      fabricCostPerYard: '10000',
      rushEnabled: false,
      rushFee: null,
      productionLeadDays: 7,
      deliveryMinDays: 2,
      deliveryMaxDays: 5,
      deliveryScope: 'Nigeria',
      revisionPolicy: 'One revision.',
      returnPolicy: 'No returns.',
      defectPolicy: 'Defects only.',
      fabricSourcingMode: 'BRAND_SOURCED',
      isActive: true,
      currentVersion: 1,
      brand: { id: 'brand-1', name: 'Ada Atelier' },
      rules: [],
      versions: [{ id: 'version-1', version: 1, createdAt: '2026-03-12T00:00:00.000Z' }],
    });

    render(
      <MemoryRouter initialEntries={['/custom-orders/new?configurationId=configuration-1']}>
        <Routes>
          <Route path="/custom-orders/new" element={<CustomOrderComposerPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Bespoke blazer')).toBeInTheDocument();
    });

    fireEvent.change(screen.getAllByPlaceholderText('0')[0], { target: { value: '70' } });
    fireEvent.click(
      screen
        .getByText(/I confirm these measurement values/i)
        .closest('label')!
        .querySelector('input')!,
    );
    const recency = screen.queryByText(/I confirm these measurements were reviewed/i);
    if (recency) {
      fireEvent.click(recency.closest('label')!.querySelector('input')!);
    }
    fireEvent.click(screen.getByRole('button', { name: /Lock price preview/i }));
    await waitFor(() => expect(previewPrice).toHaveBeenCalled());

    const street = document.getElementById('custom-order-delivery-street') as HTMLInputElement;
    const phone = document.getElementById('custom-order-delivery-contactPhone') as HTMLInputElement;
    fireEvent.change(street, { target: { value: '' } });
    fireEvent.change(phone, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: /Add custom order to bag/i }));

    await waitFor(() => {
      expect(screen.getByText('Street is required')).toBeInTheDocument();
    });
    expect(street.getAttribute('aria-invalid')).toBe('true');
    expect(screen.queryByText('Phone is required')).not.toBeInTheDocument();

    fireEvent.change(street, { target: { value: '42 Allen Avenue' } });
    await waitFor(() => {
      expect(screen.queryByText('Street is required')).not.toBeInTheDocument();
    });
  });
});

describe('custom-order composer queue status messaging',()=>{
  it.each([
    {intakeAllowed:true,pending:3,upNext:1,own:2,status:'Accepting orders.',waiting:'4 orders'},
    {intakeAllowed:true,pending:0,upNext:0,own:2,status:'Accepting orders.',waiting:null},
    {intakeAllowed:false,pending:0,upNext:0,own:0,status:'Orders paused.',waiting:null},
  ])('keeps aggregate and personal order counts separate ($status, $pending)',async({intakeAllowed,pending,upNext,own,status,waiting})=>{
    getMyProfile.mockResolvedValue({ measurements: {} });
    getById.mockResolvedValue({
      id:'configuration-1',brandId:'brand-1',sourceType:'PRODUCT',sourceId:'product-1',title:'Bespoke blazer',
      requiredMeasurementKeys:['bust','waist'],requiredFreeformPointIds:[],baseProductionCharge:'120000',fabricCostPerYard:'10000',
      rushEnabled:false,productionLeadDays:7,deliveryMinDays:2,deliveryMaxDays:5,deliveryScope:'Nigeria',revisionPolicy:'One revision.',
      returnPolicy:'No returns.',defectPolicy:'Defects only.',fabricSourcingMode:'BRAND_SOURCED',isActive:true,currentVersion:1,
      brand:{id:'brand-1',name:'Ada Atelier'},rules:[],versions:[{id:'version-1',version:1,createdAt:'2026-03-12T00:00:00Z'}],
    });
    vi.mocked(customOrderQueueApi.brand).mockResolvedValueOnce({brandId:'brand-1',intakeAllowed,intakeBlocked:!intakeAllowed,jumpAvailable:false,queueJumpEnabled:false,
      counts:{PENDING:pending,UP_NEXT:upNext,ACTIVE:2,IN_DELIVERY:0},capacity:{tierKey:'THREAD',active:2,inDelivery:2,queueJumpAllowed:false},openOrderCount:own,serverNow:new Date().toISOString()});
    const mounted=render(<MemoryRouter initialEntries={['/custom-orders/new?configurationId=configuration-1']}><Routes><Route path="/custom-orders/new" element={<CustomOrderComposerPage/>}/></Routes></MemoryRouter>);
    try{
      expect(await screen.findByText(status,{exact:true})).toBeVisible();
      expect(screen.queryByText('Expected status: Waiting',{exact:true})).not.toBeInTheDocument();
      expect(screen.queryByText('Capacity available now',{exact:true})).not.toBeInTheDocument();
      if(waiting)expect(screen.getByText(waiting,{exact:true}).tagName).toBe('STRONG');
      else if(intakeAllowed)expect(screen.getByText('No orders are currently waiting for production.')).toBeVisible();
      if(own)expect(screen.getByText('2 open orders',{exact:true}).tagName).toBe('STRONG');
      else expect(screen.queryByText(/You already have/)).not.toBeInTheDocument();
      expect(screen.getByRole('button',{name:/Read more — How the queue works/})).toBeVisible();
    }finally{mounted.unmount();}
  });
});

it.each([false,true])('does not offer a selectable paid priority on unknown intake (stale error=%s)',async(stale)=>{
  getMyProfile.mockResolvedValue({measurements:{}});
  getById.mockResolvedValue({
    id:'configuration-1',brandId:'brand-1',sourceType:'PRODUCT',sourceId:'product-1',title:'Bespoke blazer',
    requiredMeasurementKeys:['bust','waist'],requiredFreeformPointIds:[],baseProductionCharge:'120000',fabricCostPerYard:'10000',
    rushEnabled:false,productionLeadDays:7,deliveryMinDays:2,deliveryMaxDays:5,deliveryScope:'Nigeria',revisionPolicy:'One revision.',
    returnPolicy:'No returns.',defectPolicy:'Defects only.',fabricSourcingMode:'BRAND_SOURCED',isActive:true,currentVersion:1,
    brand:{id:'brand-1',name:'Ada Atelier'},rules:[],versions:[{id:'version-1',version:1,createdAt:'2026-03-12T00:00:00Z'}],
  });
  const summary={brandId:'brand-1',intakeAllowed:true,intakeBlocked:false,jumpAvailable:true,queueJumpEnabled:true,
    counts:{PENDING:2,UP_NEXT:1,ACTIVE:2,IN_DELIVERY:0},capacity:{tierKey:'ARU',active:2,inDelivery:2,queueJumpAllowed:true},openOrderCount:1,serverNow:new Date().toISOString()};
  const brandRequest=vi.mocked(customOrderQueueApi.brand);
  if(stale)brandRequest.mockResolvedValueOnce(summary);
  brandRequest.mockRejectedValueOnce(new Error('Synthetic intake unavailable'));
  const client=new QueryClient({defaultOptions:{queries:{retry:false}}});
  const mounted=renderComponent(<QueryClientProvider client={client}><MemoryRouter initialEntries={['/custom-orders/new?configurationId=configuration-1']}><Routes><Route path="/custom-orders/new" element={<CustomOrderComposerPage/>}/></Routes></MemoryRouter></QueryClientProvider>);
  try{
    if(stale){
      expect(await screen.findByRole('checkbox',{name:/Paid priority — 20%/})).toBeVisible();
      await act(async()=>{await client.refetchQueries({queryKey:['custom-order-intake','brand-1']});});
      expect(client.getQueryData(['custom-order-intake','brand-1'])).toEqual(summary);
    }
    expect(await screen.findByText('Availability not confirmed.',{exact:true})).toBeVisible();
    expect(await screen.findByText(/Paid priority availability not confirmed/)).toBeVisible();
    expect(screen.queryByRole('checkbox',{name:/Paid priority — 20%/})).not.toBeInTheDocument();
    expect(screen.queryByText(/Paid priority is unavailable/)).not.toBeInTheDocument();
    expect(screen.queryByText(/You already have/)).not.toBeInTheDocument();
  }finally{mounted.unmount();client.clear();}
});

it.each([false,true])('revokes an already selected paid priority and fences its preview when intake becomes unknown (deferred=%s)',async(deferred)=>{
  getMyProfile.mockResolvedValue({measurements:{}});
  updateProfile.mockResolvedValue({measurements:{},preferredLengthUnit:'CM'});
  getById.mockResolvedValue({
    id:'configuration-1',brandId:'brand-1',sourceType:'PRODUCT',sourceId:'product-1',title:'Bespoke blazer',
    requiredMeasurementKeys:['bust','waist'],requiredFreeformPointIds:[],baseProductionCharge:'120000',fabricCostPerYard:'10000',
    rushEnabled:false,productionLeadDays:7,deliveryMinDays:2,deliveryMaxDays:5,deliveryScope:'Nigeria',revisionPolicy:'One revision.',
    returnPolicy:'No returns.',defectPolicy:'Defects only.',fabricSourcingMode:'BRAND_SOURCED',isActive:true,currentVersion:1,
    brand:{id:'brand-1',name:'Ada Atelier'},rules:[],versions:[{id:'version-1',version:1,createdAt:'2026-03-12T00:00:00Z'}],
  });
  const summary={brandId:'brand-1',intakeAllowed:true,intakeBlocked:false,jumpAvailable:true,queueJumpEnabled:true,
    counts:{PENDING:2,UP_NEXT:1,ACTIVE:2,IN_DELIVERY:0},capacity:{tierKey:'ARU',active:2,inDelivery:2,queueJumpAllowed:true},openOrderCount:1,serverNow:new Date().toISOString()};
  vi.mocked(customOrderQueueApi.brand).mockResolvedValueOnce(summary).mockRejectedValueOnce(new Error('Synthetic intake unavailable'));
  const quoted=(checkoutIntentId:string,jump:number)=>({quoteStatus:'AUTO_PRICED',configurationVersionId:'version-1',checkoutIntentId,currency:'NGN',priceLockExpiresAt:new Date(Date.now()+600000).toISOString(),buyerPriceSummary:{grandTotal:120000+jump,currency:'NGN',subtotal:120000,queueJumpFee:jump,vatAmount:0,shippingFee:0}});
  let finish:((value:unknown)=>void)|undefined;
  previewPrice.mockReset();
  if(deferred)previewPrice.mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));
  else previewPrice.mockResolvedValueOnce(quoted('paid-old-intent',24000));
  previewPrice.mockResolvedValueOnce(quoted('ordinary-new-intent',0));
  vi.mocked(customOrdersBuyerApi.create).mockClear();
  const client=new QueryClient({defaultOptions:{queries:{retry:false}}});
  const mounted=renderComponent(<QueryClientProvider client={client}><MemoryRouter initialEntries={['/custom-orders/new?configurationId=configuration-1']}><Routes><Route path="/custom-orders/new" element={<CustomOrderComposerPage/>}/></Routes></MemoryRouter></QueryClientProvider>);
  try{
    const priority=await screen.findByRole('checkbox',{name:/Paid priority — 20%/});
    fireEvent.click(priority);expect(priority).toBeChecked();
    const inputs=screen.getAllByPlaceholderText('0');fireEvent.change(inputs[0],{target:{value:'80'}});fireEvent.change(inputs[1],{target:{value:'70'}});
    fireEvent.click(screen.getByText(/I confirm these measurement values/i).closest('label')!.querySelector('input')!);
    const recency=screen.queryByText(/I confirm these measurements were reviewed/i);
    if(recency)fireEvent.click(recency.closest('label')!.querySelector('input')!);
    fireEvent.click(screen.getByRole('button',{name:/Lock price preview/i}));
    await waitFor(()=>expect(previewPrice).toHaveBeenCalledWith(expect.objectContaining({queueJumpSelected:true})));
    if(!deferred)expect(await screen.findByRole('button',{name:'Add custom order to bag'})).toBeEnabled();
    await act(async()=>{await client.refetchQueries({queryKey:['custom-order-intake','brand-1']});});
    expect(await screen.findByText(/Paid priority availability not confirmed/)).toBeVisible();
    expect(screen.queryByRole('checkbox',{name:/Paid priority — 20%/})).not.toBeInTheDocument();
    if(deferred){expect(finish).toBeDefined();await act(async()=>{finish!(quoted('paid-old-intent',24000));});}
    const staleCreate=await screen.findByRole('button',{name:'Create custom order'});
    expect(staleCreate).toBeDisabled();fireEvent.click(staleCreate);
    expect(screen.queryByText(/Price lock ends/)).not.toBeInTheDocument();
    expect(customOrdersBuyerApi.create).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button',{name:/Lock price preview/i}));
    await waitFor(()=>expect(previewPrice).toHaveBeenLastCalledWith(expect.objectContaining({queueJumpSelected:false})));
    expect(await screen.findByRole('button',{name:'Add custom order to bag'})).toBeEnabled();
    expect(customOrdersBuyerApi.create).not.toHaveBeenCalled();
  }finally{mounted.unmount();client.clear();}
});
