import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AdminFinancePage from '@/pages/admin/AdminFinancePage';
import * as http from '@/api/httpClient';
const adminRole = vi.hoisted(()=>({superAdmin:false}));

const mockGetOverview = vi.fn();
const mockGetPayment = vi.fn();

vi.mock('@/api/AdminApi', () => ({
  adminFinanceApi: {
    getOverview: (...args: unknown[]) => mockGetOverview(...args),
    getPayment: (...args: unknown[]) => mockGetPayment(...args),
    listPayments: vi.fn(),
    listEscrowHolds: vi.fn(),
    listTransactions: vi.fn(),
    listCommissionRules: vi.fn(),
    listReconciliationRuns: vi.fn(),
    listReconciliationItems: vi.fn(),
    listReconciliationItemsPage: vi.fn(),
    resumeReconciliationRun: vi.fn(),
    listDocuments: vi.fn(),
    getDocument: vi.fn(),
    createCommissionRule: vi.fn(),
    updateCommissionRule: vi.fn(),
    createReconciliationRun: vi.fn(),
    claimReconciliationItem: vi.fn(),
    releaseReconciliationItem: vi.fn(),
    resolveReconciliationItem: vi.fn(),
    reconcileStalePayments: vi.fn(),
    releaseEscrowHold: vi.fn(),
    freezeEscrowHold: vi.fn(),
    unfreezeEscrowHold: vi.fn(),
  },
  adminOrdersApi: {
    getById: vi.fn(),
  },
}));

vi.mock('@/api/CustomOrderApi', () => ({
  customOrdersAdminApi: {
    getById: vi.fn(),
  },
}));

vi.mock('@/hooks/useAdminPermissions', () => ({
  useAdminPermissions: () => ({
    hasPermission: (permission: string) =>
      permission === 'PAYOUTS_READ' || permission === 'PAYOUTS_PROCESS',
    isSuperAdmin: adminRole.superAdmin,
    isAdmin: true,
    permissions: [],
  }),
}));

vi.mock('@/components/ui/Modal', () => ({
  default: ({
    open,
    title,
    children,
  }: {
    open: boolean;
    title?: string;
    children: React.ReactNode;
  }) => (open ? <div><div>{title}</div>{children}</div> : null),
}));

vi.mock('@/components/loaders/MuseLoader', () => ({
  MuseLoader: () => <div>Loading</div>,
  MuseProgress: () => <div>Loading</div>,
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

describe('AdminFinancePage settlement additions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    adminRole.superAdmin=false;
    mockGetOverview.mockResolvedValue({
      data: {
        currency: 'NGN',
        gmv: 500000,
        totalCommissions: 50000,
        totalPayouts: 200000,
        totalRefunds: 10000,
        activeCommissionRules: 2,
        unresolvedReconciliationItems: 1,
        pendingPayouts: 3,
        activeEscrowHolds: 4,
        settlementState: {
          currency: 'NGN',
          totalHeldFunds: 120000,
          upfrontReleasedFunds: 30000,
          finalReleasePendingFunds: 60000,
          finalReleaseEligibleFunds: 15000,
          frozenFunds: 5000,
          refundedFunds: 7000,
          availableBrandWalletFunds: 25000,
          payoutPendingFunds: 10000,
          paidOutFunds: 80000,
        },
        recentRuns: [],
        recentDocuments: [],
      },
    });
    mockGetPayment.mockResolvedValue({
      data: {
        id: 'payment-1',
        reference: 'pay-ref-1',
        gateway: 'PAYSTACK',
        providerMode: 'live',
        paymentMethod: 'CARD',
        status: 'PAID',
        amount: 100000,
        currency: 'NGN',
        settlementAmount: 100000,
        settlementCurrency: 'NGN',
        subjectType: 'STANDARD_ORDER',
        createdAt: '2026-05-05T10:00:00.000Z',
        confirmedAt: '2026-05-05T10:05:00.000Z',
        lastVerifiedAt: '2026-05-05T10:05:00.000Z',
        requestSnapshot: null,
        responseSnapshot: null,
        nextAction: null,
        bankAccount: null,
        buyer: null,
        orders: [],
        customOrder: null,
        settlementDetails: [
          {
            orderType: 'STANDARD_ORDER',
            orderId: 'order-1',
            customOrderId: null,
            brand: { id: 'brand-1', name: 'Aso Luxe' },
            grossAmount: 100000,
            commissionAmount: 10000,
            brandNetAmount: 90000,
            releaseMode: 'HOLD_UNTIL_DELIVERY',
            upfrontReleasePercent: 0,
            upfrontReleasedAmount: 0,
            finalHeldAmount: 90000,
            snapshotId: 'snapshot-1',
            settlementPolicyId: 'policy-1',
            commissionRuleId: 'commission-1',
            releaseStatus: 'HELD',
          },
        ],
        events: [],
      },
    });
  });

  it('mounts the scoped pilot only on the actual SuperAdmin Finance route with authoritative capability',async()=>{
    adminRole.superAdmin=true;
    const identity=vi.spyOn(http,'getApiSecurityIdentity').mockReturnValue('fixture-admin');
    const read=vi.spyOn(http.apiClient,'get').mockImplementation(async path=>{
      if(path==='/admin/finance/standard-delivery-pilot/capability')return {data:{standardDeliveryPilotAvailable:true,activePermit:null}};
      throw Error('Unexpected live read');
    });
    try {
      const view=render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><MemoryRouter initialEntries={['/admin/finance']}><Routes><Route path="/admin/finance" element={<AdminFinancePage/>}/></Routes></MemoryRouter></QueryClientProvider>);
      expect(await screen.findByText('Standard delivery recovery pilot (SIT only)')).toBeVisible();
      expect(read).toHaveBeenCalledWith('/admin/finance/standard-delivery-pilot/capability',expect.anything());
      view.unmount();adminRole.superAdmin=false;read.mockClear();
      render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><MemoryRouter initialEntries={['/admin/finance']}><Routes><Route path="/admin/finance" element={<AdminFinancePage/>}/></Routes></MemoryRouter></QueryClientProvider>);
      expect(screen.queryByText('Standard delivery recovery pilot (SIT only)')).not.toBeInTheDocument();
      expect(read).not.toHaveBeenCalledWith('/admin/finance/standard-delivery-pilot/capability',expect.anything());
    } finally {identity.mockRestore();read.mockRestore();}
  });

  it('renders overview settlement state and payment settlement details', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/admin/finance/payments/pay-ref-1']}>
          <Routes>
            <Route path="/admin/finance/payments/:reference" element={<AdminFinancePage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Settlement State')).toBeInTheDocument();
      expect(screen.getByText('Total held funds')).toBeInTheDocument();
      expect(screen.getByText('Brand wallet available')).toBeInTheDocument();
    });

    await waitFor(() => {
      expect(screen.getByText('Settlement Details')).toBeInTheDocument();
      expect(screen.getByText('Snapshot id')).toBeInTheDocument();
      expect(screen.getByText('Settlement policy id')).toBeInTheDocument();
      expect(screen.getByText('Commission rule id')).toBeInTheDocument();
    });
  });

  it('refreshes only the opened payment and renders actual tranches without inferring bank credits', async () => {
    const base = {id:'p',reference:'pay-ref-1',gateway:'PAYSTACK',providerMode:'test',status:'PAID',
      amount:139000,currency:'NGN',settlementCurrency:'NGN',createdAt:'2026-12-24T15:30:00Z',orders:[],events:[]};
    mockGetPayment.mockResolvedValueOnce({data:{...base,settlementDetails:[{
      orderType:'CUSTOM_ORDER',customOrderId:'co-1',brand:{name:'Fixture'},
      settlementAvailable:true,grossAmount:139000,commissionAmount:16680,brandNetAmount:122320,
      releaseMode:'SPLIT_RELEASE',upfrontReleasePercent:60,upfrontReleasedAmount:0,finalHeldAmount:0,
      placementHeldAmount:139000,releaseStatus:'PLACEMENT_HELD',
    }]}});
    mockGetPayment.mockResolvedValueOnce({data:{...base,settlementDetails:[{
      orderType:'CUSTOM_ORDER',customOrderId:'co-1',brand:{name:'Fixture'},
      settlementAvailable:true,grossAmount:139000,commissionAmount:16680,brandNetAmount:122320,
      releaseMode:'SPLIT_RELEASE',upfrontReleasePercent:60,upfrontReleasedAmount:83400,upfrontReleasedNetAmount:73392,
      finalHeldAmount:0,finalHeldNetAmount:0,finalReleasedAmount:55600,finalReleasedNetAmount:48928,
      placementHeldAmount:0,releaseStatus:'PAYOUT_ELIGIBLE',finalEligibleAt:'2026-12-24T15:57:46Z',
    }]}});
    mockGetPayment.mockRejectedValueOnce(new Error('Synthetic refresh failure'));
    render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><MemoryRouter initialEntries={['/admin/finance/payments/pay-ref-1']}><Routes><Route path="/admin/finance/payments/:reference" element={<AdminFinancePage />} /></Routes></MemoryRouter></QueryClientProvider>);
    expect(await screen.findByText('Waiting capture held (gross)')).toBeVisible();
    expect(screen.getAllByText(/PLACEMENT HELD/i).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button',{name:'Refresh payment detail'}));
    await waitFor(()=>expect(screen.getAllByText(/48,928\.00/).length).toBeGreaterThan(0));
    expect(screen.getAllByText(/55,600\.00/).length).toBeGreaterThan(0);
    expect(mockGetPayment).toHaveBeenLastCalledWith('pay-ref-1');
    fireEvent.click(screen.getByRole('button',{name:'Refresh payment detail'}));
    expect(await screen.findByText(/Refresh failed; showing previously loaded settlement/)).toBeVisible();
    expect(screen.getAllByText(/48,928\.00/).length).toBeGreaterThan(0);
  });

  it('renders mixed committed links, exact gross fee and labeled safe evidence without raw JSON', async () => {
    mockGetPayment.mockResolvedValueOnce({ data: {
      id:'attempt', reference:'TH-UC-test', gateway:'PAYSTACK', providerMode:'live', status:'PAID', paymentMethod:'CARD',
      amount:97500, paymentBreakdown:{scope:'PAYMENT',currency:'NGN',transactionNetMinor:9750000,processingFeeMinor:158630,totalDebitedMinor:9908630,differenceMinor:0,evidence:'VERIFIED'}, currency:'NGN', settlementCurrency:'NGN',
      subjectType:'UNIFIED_CHECKOUT', createdAt:'2026-12-22T12:00:00Z',
      orders:[{id:'std',totalAmount:'25000',currency:'NGN',brand:{id:'b',name:'Brand A'}}],
      customOrders:[{id:'co1',sourceTitleSnapshot:'First custom set',brand:{id:'b',name:'Brand A'}},{id:'co2',sourceTitleSnapshot:'Second custom set',brand:{id:'c',name:'Brand B'}}],
      settlementDetails:[{orderType:'CUSTOM_ORDER',customOrderId:'co1',settlementAvailable:false,releaseStatus:'NO_ALLOCATION',brand:{name:'Brand A'}}],
      requestSnapshot:{ customerFeePolicy:'PAYSTACK_NG_LOCAL_AUTO_PASS_V1', cardNumber:'unsafe-card' },
      responseSnapshot:{providerVerificationStatus:'PAID',providerCustomerFeeBreakdown:{outcome:'PROVEN',orderNetMinor:9750000,grossMinor:9908630,feeMinor:158630},providerAccessCode:'unsafe-access'},
      nextAction:{type:'REDIRECT',url:'https://unsafe.example'},
      bankAccount:{bankName:'Test bank', accountNumber:'unsafe-account'},
      events:[{id:'event',type:'VERIFIED',source:'provider',createdAt:'2026-12-22T12:00:00Z',payload:{status:'success',amountMinor:9908630,authorization:{token:'unsafe-token'}}}],
    }});
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry:false } } });
    const view = render(<QueryClientProvider client={queryClient}><MemoryRouter initialEntries={['/admin/finance/payments/TH-UC-test']}><Routes><Route path="/admin/finance/payments/:reference" element={<AdminFinancePage />} /></Routes></MemoryRouter></QueryClientProvider>);
    expect(await screen.findByText('First custom set')).toBeInTheDocument();
    expect(screen.getByText('Second custom set')).toBeInTheDocument();
    expect(screen.getByText(/Standard order #STD/)).toBeInTheDocument();
    expect(screen.getAllByText(/99,086.30/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/1,586.30/).length).toBeGreaterThan(0);
    expect(screen.getByText('Verification status')).toBeInTheDocument();
    expect(screen.getByText('Original bank debit')).toBeInTheDocument();
    expect(screen.getByText('Buyer processing fee')).toBeInTheDocument();
    expect(screen.getByText('Settlement details are not available for this order yet.')).toBeInTheDocument();
    expect(view.container.querySelector('pre')).toBeNull();
    expect(view.container.textContent).not.toMatch(/unsafe-card|unsafe-access|unsafe.example|unsafe-account|unsafe-token/);
  });
});
