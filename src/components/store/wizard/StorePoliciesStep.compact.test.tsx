import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { StoreWizardData } from '@/types/storeWizard';
import StorePoliciesStep from './StorePoliciesStep';

const fixture: StoreWizardData = {
  name:'Fixture',slug:'fixture',categories:[],tagline:'',description:'',instagram:'',tiktok:'',twitter:'',website:'',tags:[],domainVerificationStatus:'optional',freeShippingThreshold:null,
  products:[],collections:[],looks:[],catalogActiveTab:'collections',mediaItems:[],termsAccepted:false,
  shippingRegions: [], processingTime:'', shippingMethods:[], returnsAccepted:true,
  returnWindow:'14', returnConditions:[], refundMethod:'original', responseTimeSla:'24h', contactEmail:'fixture@atelier.example',
  orderProcessingMode:'auto-confirm', orderCancellationWindow:'24h', allowOrderNotes:true,
  customOrdersEnabled:false, customOrderLeadTime:'2-4', customOrderRushSupported:false,
  shippingRates:[],shippingMethod:'standard',sizeChartPresetKey:null,sizeChartSystem:null,sizeChartFile:null,sizeChartUrl:null,
};

function Fixture({mode,onContinue}: {mode:'wizard'|'settings',onContinue:()=>void}) {
  const [data,setData]=useState(fixture);
  return <StorePoliciesStep data={data} mode={mode} onChange={patch=>setData(previous=>({...previous,...patch}))} onContinue={onContinue} onBack={()=>{}}/>;
}

describe('compact Store Policies settings scope',()=>{
  it('keeps wizard layout/title, locked email, and required-field guard',()=>{
    const {container}=render(<Fixture mode="wizard" onContinue={()=>{}}/>);
    expect(container.querySelector('.store-policy-settings-flow')).toBeNull();
    expect(screen.getByRole('heading',{name:'Set Your Policies'})).toBeVisible();
    expect(screen.getByLabelText('Contact Email')).toHaveAttribute('readonly');
    expect(screen.getByRole('button',{name:'Continue'})).toBeDisabled();
    expect(screen.getByText(/Complete required fields/)).toBeVisible();
    expect(screen.getByRole('button',{name:'Back'})).toBeVisible();
  });
  it('scopes wizard responsive layout without changing country selection or publishing',()=>{
    const continueStep=vi.fn();
    const {container}=render(<Fixture mode="wizard" onContinue={continueStep}/>);
    expect(container.querySelector('.store-policy-wizard-flow')).not.toBeNull();
    expect(container.querySelector('.store-policy-settings-flow')).toBeNull();
    for(const country of ['Nigeria','Ghana','Kenya','South Africa','Rwanda','Egypt','United Kingdom','United States']){
      const control=screen.getByRole('button',{name:new RegExp(country)});
      expect(control).toHaveAttribute('aria-pressed','false');
      expect(control.querySelector('.store-policy-country-copy')).toBeTruthy();
      expect(control.querySelector('.store-policy-country-indicator')).toHaveAttribute('aria-hidden','true');
    }
    const nigeria=screen.getByRole('button',{name:/Nigeria/});
    const uk=screen.getByRole('button',{name:/United Kingdom/});
    fireEvent.click(nigeria);fireEvent.click(uk);
    expect(nigeria).toHaveAttribute('aria-pressed','true');
    expect(uk).toHaveAttribute('aria-pressed','true');
    fireEvent.click(uk);
    expect(uk).toHaveAttribute('aria-pressed','false');
    expect(nigeria).toHaveAttribute('aria-pressed','true');
    expect(continueStep).not.toHaveBeenCalled();
  });
  it('renders one settings title, preserves recommended values and validation, and invokes the existing save action',()=>{
    const save=vi.fn();
    const {container}=render(<Fixture mode="settings" onContinue={save}/>);
    expect(container.querySelector('.store-policy-settings-flow')).not.toBeNull();
    expect(screen.getAllByRole('heading',{name:/^Store Policies$/})).toHaveLength(1);
    expect(screen.queryByRole('heading',{name:'Set Your Policies'})).not.toBeInTheDocument();
    expect(screen.getByRole('button',{name:'Save Policies'})).toBeDisabled();
    expect(screen.getByText(/Complete required fields/)).toBeVisible();
    expect(screen.getByLabelText('Contact Email')).not.toHaveAttribute('readonly');
    fireEvent.click(screen.getByRole('button',{name:'Apply Recommended'}));
    expect(screen.getByRole('button',{name:/Nigeria/})).toHaveAttribute('aria-pressed','true');
    expect(screen.getByRole('checkbox',{name:'Standard Shipping'})).toBeChecked();
    expect(screen.getByRole('checkbox',{name:'Express Shipping'})).toBeChecked();
    expect(screen.getByRole('switch',{name:'Accept custom orders'})).toBeChecked();
    expect(screen.getByRole('button',{name:'Save Policies'})).toBeEnabled();
    fireEvent.click(screen.getByRole('button',{name:'Save Policies'}));
    expect(save).toHaveBeenCalledTimes(1);
  });
});
