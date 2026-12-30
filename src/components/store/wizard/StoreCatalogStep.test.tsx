import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { StoreWizardData } from '@/types/storeWizard';
import StoreCatalogStep from './StoreCatalogStep';

describe('StoreCatalogStep neutral tabs', () => {
  it('switches Collections and Looks with stable neutral pressed controls and no save/open action', () => {
    const changed = vi.fn(), next = vi.fn(), openCollection = vi.fn(), addProduct = vi.fn();
    function Fixture() {
      const [data,setData] = useState<StoreWizardData>({
        name:'',slug:'',categories:[],tagline:'',description:'',logoPreview:null,bannerPreview:null,
        instagram:'',tiktok:'',twitter:'',website:'',tags:[],domainVerificationStatus:'optional',
        shippingRegions:[],processingTime:'',shippingMethods:[],freeShippingThreshold:null,shippingMethod:'standard',shippingRates:[],
        orderProcessingMode:'auto-confirm',orderCancellationWindow:'24h',allowOrderNotes:true,returnsAccepted:true,returnWindow:'14',
        returnConditions:[],refundMethod:'original',sizeChartFile:null,sizeChartUrl:null,sizeChartPresetKey:null,sizeChartSystem:null,
        responseTimeSla:'24h',contactEmail:'',customOrdersEnabled:false,customOrderLeadTime:'2-4',customOrderRushSupported:false,
        products:[],collections:[],looks:[],catalogActiveTab:'collections',mediaItems:[],termsAccepted:false,
      });
      return <StoreCatalogStep data={data} onChange={patch=>{changed(patch);setData(current=>({...current,...patch}));}}
        onBack={()=>{}} onContinue={next} onOpenCreateCollection={openCollection} onOpenAddProduct={addProduct} />;
    }
    render(<Fixture />);
    const collections = screen.getByRole('button',{name:'Collections'});
    const looks = screen.getByRole('button',{name:'Looks'});
    expect(collections).toHaveAttribute('aria-pressed','true');
    expect(collections).toHaveClass('aru-selected','border-transparent');
    expect(collections).not.toHaveClass('border-purple-600');
    expect(looks).toHaveAttribute('aria-pressed','false');
    fireEvent.click(looks);
    expect(changed).toHaveBeenCalledTimes(1);
    expect(changed).toHaveBeenCalledWith({catalogActiveTab:'looks'});
    expect(looks).toHaveAttribute('aria-pressed','true');
    expect(looks).toHaveClass('aru-selected','border-transparent');
    expect(collections).not.toHaveClass('aru-selected');
    expect(screen.getByRole('button',{name:'Looks'})).toBe(looks);
    fireEvent.click(collections);
    expect(changed).toHaveBeenLastCalledWith({catalogActiveTab:'collections'});
    expect(collections).toHaveClass('aru-selected');
    expect(looks).not.toHaveClass('aru-selected');
    expect(next).not.toHaveBeenCalled();
    expect(openCollection).not.toHaveBeenCalled();
    expect(addProduct).not.toHaveBeenCalled();
  });
});
