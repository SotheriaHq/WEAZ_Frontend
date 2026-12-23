import '@testing-library/jest-dom/vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OrderCheckoutReceipt } from './OrderCheckoutReceipt';

const mocks=vi.hoisted(()=>({owner:'buyer',get:vi.fn()}));
vi.mock('react-redux',()=>({useSelector:(fn:(state:unknown)=>unknown)=>fn({user:{profile:{id:mocks.owner}}})}));
vi.mock('@/api/PaymentApi',()=>({paymentApi:{getBuyerPaymentStatus:mocks.get}}));
const proof={reference:'checkout',gateway:'PAYSTACK',state:'ORDER_READY',amount:97500,paymentBreakdown:{scope:'PAYMENT',currency:'NGN',transactionNetMinor:9750000,processingFeeMinor:158630,totalDebitedMinor:9908630,differenceMinor:0,evidence:'VERIFIED'},currency:'NGN',orderCount:2};
function mount(reference='checkout'){
  const client=new QueryClient({defaultOptions:{queries:{retry:false}}});
  const element=()=> <QueryClientProvider client={client}><MemoryRouter><OrderCheckoutReceipt reference={reference}/></MemoryRouter></QueryClientProvider>;
  const view=render(element());return {...view,update:()=>view.rerender(element())};
}
describe('order checkout receipt',()=>{
  beforeEach(()=>{mocks.owner='buyer';mocks.get.mockReset();});
  it('shows exact checkout-wide fee separately from an individual order total',async()=>{
    mocks.get.mockResolvedValue(proof);mount();
    expect(await screen.findByText(/99,086.30/)).toBeInTheDocument();
    expect(screen.getByText(/97,500.00/)).toBeInTheDocument();
    expect(screen.getByText(/1,586.30/)).toBeInTheDocument();
    expect(screen.getByText(/whole checkout, not just this order/)).toBeInTheDocument();
    expect(screen.getByRole('link',{name:'View payment status'}).getAttribute('href')).toContain('statusOnly=1');
  });
  it('never shows a pending or mismatched checkout as a receipt', async () => {
    mocks.get.mockResolvedValue({ ...proof, state: 'REVIEW', paymentBreakdown: { ...proof.paymentBreakdown, evidence: 'REVIEW', totalDebitedMinor: null, processingFeeMinor: null } });
    mount();
    expect(await screen.findByText('Not verified')).toBeInTheDocument();
    expect(screen.queryByText(/99,086.30/)).not.toBeInTheDocument();
  });
  it('does not use prior account data, and retries a failed read without manufacturing a fee',async()=>{
    mocks.get.mockResolvedValueOnce(proof).mockRejectedValueOnce(new Error('unavailable')).mockResolvedValueOnce({...proof,paymentBreakdown:undefined});
    const view=mount();
    expect(await screen.findByText(/99,086.30/)).toBeInTheDocument();
    mocks.owner='other';view.update();
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByText(/99,086.30/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'Retry'}));
    await waitFor(()=>expect(screen.queryByRole('alert')).not.toBeInTheDocument());
    expect(screen.queryByText(/99,086.30/)).not.toBeInTheDocument();
  });
});
