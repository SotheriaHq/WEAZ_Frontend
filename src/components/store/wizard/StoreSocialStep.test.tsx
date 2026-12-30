import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { StoreWizardData } from '@/types/storeWizard';
import StoreSocialStep from './StoreSocialStep';
import { normalizeStoreWebsite, normalizeStoreSocialProfile, buildStoreLinkUpdates, type StoreLinkValues } from '@/utils/storeSetup';

function Fixture({ onContinue, onSkip, onChange, savedLinks = {} }: { onContinue: () => void; onSkip: () => void; onChange: (updates: Partial<StoreWizardData>) => void; savedLinks?:StoreLinkValues }) {
  const [data, setData] = useState({ website: '', instagram: '', tiktok: '', twitter: '', ...savedLinks } as StoreWizardData);
  return <StoreSocialStep data={data} savedLinks={savedLinks} onChange={(updates) => { onChange(updates); setData(previous => ({ ...previous, ...updates })); }}
    onBack={vi.fn()} onContinue={onContinue} onSkip={onSkip} />;
}

describe('optional store website validation', () => {
  it('rejects invalid and unsafe values without losing the entered value or claiming Added', () => {
    const onContinue = vi.fn(), onSkip = vi.fn(), onChange = vi.fn();
    render(<Fixture onContinue={onContinue} onSkip={onSkip} onChange={onChange} />);
    const input = screen.getByRole('textbox', { name: 'Website' });
    fireEvent.change(input, { target: { value: 'not-a-url' } });
    expect(input).toHaveValue('not-a-url');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a valid HTTPS website');
    expect(screen.queryByText('Website Added')).not.toBeInTheDocument();
    expect(screen.getByText('Website not added')).toBeInTheDocument();
    const next = screen.getByRole('button', { name: 'Continue' });
    expect(next).toBeDisabled();
    fireEvent.click(next);
    expect(onContinue).not.toHaveBeenCalled();
    expect(input).toHaveValue('not-a-url');
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    expect(onSkip).toHaveBeenCalledOnce();
    expect(onChange).toHaveBeenLastCalledWith({ website: '' });
  });

  it('permits empty or safe websites and canonicalizes bare domains consistently with outbound policy', () => {
    expect(normalizeStoreWebsite('')).toBe('');
    expect(normalizeStoreWebsite('https://example.com')).toBe('https://example.com');
    expect(normalizeStoreWebsite('example.com')).toBe('https://example.com');
    expect(normalizeStoreWebsite('http://example.com')).toBeNull();
    expect(normalizeStoreWebsite('https://localhost')).toBeNull();
    expect(normalizeStoreWebsite('https://host.internal')).toBeNull();
    expect(normalizeStoreWebsite('https://127.0.0.1')).toBeNull();
    expect(normalizeStoreWebsite('https://xn--e1afmkfd.com')).toBeNull();
    expect(normalizeStoreWebsite('https://ｅxample.com')).toBeNull();
    expect(normalizeStoreWebsite('javascript:alert(1)')).toBeNull();
    const onContinue = vi.fn(), onSkip = vi.fn(), onChange = vi.fn();
    render(<Fixture onContinue={onContinue} onSkip={onSkip} onChange={onChange} />);
    const next = screen.getByRole('button', { name: 'Continue' });
    expect(next).toBeEnabled();
    fireEvent.change(screen.getByRole('textbox', { name: 'Website' }), { target: { value: 'example.com' } });
    expect(screen.getByText('Website Added')).toBeInTheDocument();
    expect(next).toBeEnabled();
    fireEvent.click(next);
    expect(onChange).toHaveBeenLastCalledWith({ website: 'https://example.com' });
    expect(onContinue).toHaveBeenCalledOnce();
  });
});


describe('store social links check syntax only',()=>{
  it('accepts exactly the correct platform profile shapes, strips tracking and rejects deceptive paths',()=>{
    expect(normalizeStoreSocialProfile('instagram','@atelier.one')).toBe('https://instagram.com/atelier.one');
    expect(normalizeStoreSocialProfile('instagram','https://www.instagram.com/atelier.one/?igsh=fixture#bio')).toBe('https://instagram.com/atelier.one');
    expect(normalizeStoreSocialProfile('twitter','twitter.com/atelier_one?s=20')).toBe('https://x.com/atelier_one');
    expect(normalizeStoreSocialProfile('tiktok','https://www.tiktok.com/@atelier.one?lang=en')).toBe('https://tiktok.com/@atelier.one');
    for(const value of ['https://x.com/atelier','https://instagram.com/p/123','https://instagram.com/reel','https://instagram.com/one/../two','https://instagram.com/%61telier','https://instagram.com@evil.com/atelier','https://instagram.com.evil.com/atelier','https://instagram.com:443/atelier','https://іnstagram.com/atelier','atelier..one','facebook.com','instagram.com'])expect(normalizeStoreSocialProfile('instagram',value)).toBeNull();
    expect(normalizeStoreSocialProfile('tiktok','https://tiktok.com/@atelier/video/123')).toBeNull();
    expect(normalizeStoreSocialProfile('tiktok','https://tiktok.com/atelier')).toBeNull();
    expect(normalizeStoreSocialProfile('twitter','https://x.com/atelier/status/123')).toBeNull();
    expect(normalizeStoreSocialProfile('twitter','search')).toBeNull();
  });
  it.each(['@atelier..qa','https://tiktok.com/@atelier..qa'])('rejects a TikTok repeated-dot profile in the mounted form: %s',(value)=>{
    const fetchSpy=vi.spyOn(globalThis,'fetch').mockImplementation(()=>{throw new Error('Unexpected external fetch');});
    try{
      expect(normalizeStoreSocialProfile('tiktok',value)).toBeNull();
      const onContinue=vi.fn(),onSkip=vi.fn(),onChange=vi.fn();
      render(<Fixture onContinue={onContinue} onSkip={onSkip} onChange={onChange}/>);
      const field=screen.getByRole('textbox',{name:'TikTok handle or profile link'});
      const next=screen.getByRole('button',{name:'Continue'});
      fireEvent.change(field,{target:{value}});
      expect(field).toHaveValue(value);
      expect(field).toHaveAttribute('aria-invalid','true');
      expect(screen.getByRole('alert')).toHaveTextContent('Enter a valid TikTok handle or profile link');
      expect(screen.queryByText('Link format valid')).not.toBeInTheDocument();
      expect(next).toBeDisabled();
      fireEvent.click(next);
      expect(onContinue).not.toHaveBeenCalled();
      fireEvent.change(field,{target:{value:'@atelier.qa'}});
      expect(field).toHaveAttribute('aria-invalid','false');
      expect(screen.getByText('Link format valid')).toBeVisible();
      expect(next).toBeEnabled();
      fireEvent.click(next);
      expect(onChange).toHaveBeenLastCalledWith({tiktok:'https://tiktok.com/@atelier.qa'});
      expect(onContinue).toHaveBeenCalledOnce();
      expect(fetchSpy).not.toHaveBeenCalled();
    }finally{fetchSpy.mockRestore();}
  });
  it.each(['@facebook.com','@instagram.com'])('accepts a valid explicit Instagram handle without inferring platform ownership: %s',(value)=>{
    const fetchSpy=vi.spyOn(globalThis,'fetch').mockImplementation(()=>{throw new Error('Unexpected external fetch');});
    try{
      const canonical='https://instagram.com/'+value.slice(1);
      expect(normalizeStoreSocialProfile('instagram',value)).toBe(canonical);
      expect(normalizeStoreSocialProfile('instagram',value.slice(1))).toBeNull();
      expect(normalizeStoreSocialProfile('tiktok','@instagram.com')).toBe('https://tiktok.com/@instagram.com');
      expect(normalizeStoreSocialProfile('tiktok','instagram.com')).toBeNull();
      expect(normalizeStoreSocialProfile('twitter','@instagram.com')).toBeNull();
      const onContinue=vi.fn(),onSkip=vi.fn(),onChange=vi.fn();
      render(<Fixture onContinue={onContinue} onSkip={onSkip} onChange={onChange}/>);
      const field=screen.getByRole('textbox',{name:'Instagram handle or profile link'});
      const next=screen.getByRole('button',{name:'Continue'});
      for(const invalid of ['https://x.com/atelierqa',value.slice(1),'https://instagram.com/p/fixture']){
        fireEvent.change(field,{target:{value:invalid}});
        expect(field).toHaveValue(invalid);
        expect(field).toHaveAttribute('aria-invalid','true');
        expect(screen.getByRole('alert')).toHaveTextContent('not a post or share link');
        expect(next).toBeDisabled();
        fireEvent.click(next);
        expect(onContinue).not.toHaveBeenCalled();
      }
      fireEvent.change(field,{target:{value}});
      expect(field).toHaveAttribute('aria-invalid','false');
      expect(screen.getByText('Link format valid')).toBeVisible();
      expect(screen.queryByText('Handles Verified')).not.toBeInTheDocument();
      expect(next).toBeEnabled();
      fireEvent.click(next);
      expect(onChange).toHaveBeenLastCalledWith({instagram:canonical});
      expect(onContinue).toHaveBeenCalledOnce();
      expect(fetchSpy).not.toHaveBeenCalled();
    }finally{fetchSpy.mockRestore();}
  });
  it('uses no external lookup, shows format only, keeps one new profile and saves canonical link',()=>{
    const fetchSpy=vi.spyOn(globalThis,'fetch').mockImplementation(()=>{throw new Error('Unexpected external fetch');});
    try{
      const onContinue=vi.fn(),onSkip=vi.fn(),onChange=vi.fn();
      render(<Fixture onContinue={onContinue} onSkip={onSkip} onChange={onChange}/>);
      const field=screen.getByRole('textbox',{name:'Instagram handle or profile link'});
      fireEvent.change(field,{target:{value:'https://instagram.com/p/123'}});
      expect(screen.getByRole('alert')).toHaveTextContent('not a post or share link');
      expect(screen.getByRole('button',{name:'Continue'})).toBeDisabled();
      fireEvent.change(field,{target:{value:'https://instagram.com/atelier_one?igsh=fixture'}});
      expect(screen.getByText('Link format valid')).toBeVisible();
      expect(screen.getByRole('textbox',{name:'TikTok handle or profile link'})).toBeDisabled();
      expect(screen.queryByText('Handles Verified')).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole('button',{name:'Continue'}));
      expect(onChange).toHaveBeenLastCalledWith({instagram:'https://instagram.com/atelier_one'});
      expect(onContinue).toHaveBeenCalledOnce();
      expect(fetchSpy).not.toHaveBeenCalled();
    }finally{fetchSpy.mockRestore();}
  });
  it('retains multiple historical values, does not claim invalid historical syntax, and skips without deleting them',()=>{
    const savedLinks={instagram:'https://instagram.com/p/old',twitter:'old_name'};
    const onContinue=vi.fn(),onSkip=vi.fn(),onChange=vi.fn();
    render(<Fixture savedLinks={savedLinks} onContinue={onContinue} onSkip={onSkip} onChange={onChange}/>);
    expect(screen.getByRole('textbox',{name:'Instagram handle or profile link'})).toHaveValue(savedLinks.instagram);
    expect(screen.getByRole('textbox',{name:'Twitter / X handle or profile link'})).toHaveValue(savedLinks.twitter);
    expect(screen.getByText('Existing link retained')).toBeVisible();
    expect(screen.getByRole('button',{name:'Continue'})).toBeEnabled();
    fireEvent.click(screen.getByRole('button',{name:'Skip'}));
    expect(onSkip).toHaveBeenCalledOnce();
    expect(onChange).not.toHaveBeenCalled();
    expect(buildStoreLinkUpdates(savedLinks,savedLinks)).toEqual({});
    expect(buildStoreLinkUpdates({...savedLinks,instagram:''},savedLinks)).toEqual({socialInstagram:''});
    expect(buildStoreLinkUpdates({...savedLinks,twitter:'@new_name'},savedLinks)).toEqual({socialTwitter:'https://x.com/new_name'});
    expect(buildStoreLinkUpdates({instagram:'',website:''},{})).toEqual({});
  });
});
