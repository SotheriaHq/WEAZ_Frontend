import { describe, it, expect } from 'vitest';
import { presentDashboardMetrics } from './dashboardMetrics';

describe('authoritative dashboard values', () => {
  it('keeps actual zeros and never substitutes unreported information', () => {
    const metrics = presentDashboardMetrics({range:'30d',currency:'NGN',kpis:{totalRevenue:0,totalOrders:0,paidOrders:0,paidAmountCount:0,avgOrderValue:null,patches:0,activeProducts:0}},'30d');
    expect(metrics).toMatchObject({revenue:'₦0.00',orders:'0',average:'—',averageSubtitle:'No paid orders',patches:'0',products:'0',conversion:'—',views:'—',reviews:'—'});
  });
  it('does not show old all-time or incomplete paid amounts as period metrics', () => {
    const data = {range:'all',currency:'NGN',kpis:{totalRevenue:300,totalOrders:6,paidOrders:3,paidAmountCount:3,avgOrderValue:100,patches:0,activeProducts:2}};
    expect(presentDashboardMetrics(data,'30d')).toMatchObject({periodSupported:false,revenue:'—',orders:'—',average:'—',patches:'0',products:'2'});
    expect(presentDashboardMetrics({...data,kpis:{...data.kpis,paidAmountCount:2}},'all')).toMatchObject({periodSupported:true,revenue:'—',orders:'6',average:'—'});
    expect(presentDashboardMetrics(data,'all')).toMatchObject({revenue:'₦300.00',orders:'6',average:'₦100.00',averageSubtitle:'Per paid order'});
  });
  it('treats errors, missing currency and absent API fields as unavailable', () => {
    expect(presentDashboardMetrics(null,'7d')).toMatchObject({revenue:'—',orders:'—',average:'—',patches:'—',products:'—',reviewsSubtitle:'Unavailable'});
    expect(presentDashboardMetrics({range:'7d',kpis:{totalRevenue:10,totalOrders:1,paidOrders:1,paidAmountCount:1,avgOrderValue:10}},'7d').revenue).toBe('—');
  });
  it('shows the canonical current review cohort regardless of the sales range and never invents an average', () => {
    const data={range:'30d',currency:'NGN',kpis:{reviewCount:2,reviewScore:4.5}};
    expect(presentDashboardMetrics(data,'30d')).toMatchObject({reviews:'4.5 / 5.0',reviewsSubtitle:'2 current reviews (all time)'});
    expect(presentDashboardMetrics(data,'7d')).toMatchObject({reviews:'4.5 / 5.0',reviewsSubtitle:'2 current reviews (all time)'});
    expect(presentDashboardMetrics({...data,kpis:{reviewCount:1,reviewScore:5}},'30d')).toMatchObject({reviews:'5 / 5.0',reviewsSubtitle:'1 current review (all time)'});
    expect(presentDashboardMetrics({...data,kpis:{reviewCount:0,reviewScore:null}},'30d')).toMatchObject({reviews:'—',reviewsSubtitle:'No current reviews'});
    expect(presentDashboardMetrics({...data,kpis:{reviewCount:null,reviewScore:null}},'30d')).toMatchObject({reviews:'—',reviewsSubtitle:'Unavailable'});
    expect(presentDashboardMetrics({...data,kpis:{reviewCount:2,reviewScore:0}},'30d')).toMatchObject({reviews:'—',reviewsSubtitle:'Unavailable'});
  });
});
