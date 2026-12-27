import { configureStore } from '@reduxjs/toolkit';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import userReducer, { setUser } from '@/features/userSlice';
import type { AuthUserDto } from '@/types/auth';
import StudioHome from './StudioHome';

vi.mock('@/pages/dashboard/DashboardHome',()=>({default:()=> <div>Fixture overview</div>}));
vi.mock('@/components/studio/StudioScaffold',async()=>{
  const Island=(await import('@/components/navigation/IslandBottomNav')).default;
  const items=Array.from({length:8},(_,index)=>({key:`item-${index}`,label:`Section ${index}`,path:`/studio?tab=fixture-${index}`,active:index===0}));
  return {default:({children}:{children:React.ReactNode})=><><Island items={items} ariaLabel="Studio navigation" onSelect={()=>{}}/>{children}</>};
});

const profile=(id:string,brandId:string):AuthUserDto=>({
  id,type:'BRAND',role:'User',username:'fixture',email:'fixture@example.invalid',firstName:'Fixture',lastName:'Owner',
  themePreference:'light',phoneNumber:null,address:null,
  brandFullName:'Fixture Atelier',brandDescription:'Synthetic fixture description',brandCountry:'Nigeria',brandState:'Lagos',brandCity:'Lagos',brandTags:['fashion'],brandBusinessType:null,
  socialInstagram:null,socialFacebook:null,socialTwitter:null,socialWebsite:null,
  cacNumber:null,tin:null,ceoNin:null,ceoFirstName:null,ceoLastName:null,companyLocation:null,
  profileImage:null,profileImageId:null,profileImageFile:null,bannerImage:null,bannerImageId:null,bannerImageFile:null,
  isEmailVerified:true,isActive:'Active',createdAt:'2026-12-01T00:00:00Z',updatedAt:'2026-12-01T00:00:00Z',activeBrandId:brandId,storeId:brandId,
  brandMemberships:[{brandId,brandName:'Fixture Atelier',role:'OWNER',status:'ACTIVE',isOwner:true}],
});

it('retains the real shell state on same-actor refresh, and clears it on brand or actor change',async()=>{
  const initial=profile('fixture-actor','fixture-brand-a');
  const store=configureStore({reducer:{user:userReducer},preloadedState:{user:{profile:initial,isAuthenticated:true}}});
  const user=userEvent.setup();
  render(<Provider store={store}><MemoryRouter initialEntries={['/studio']}><StudioHome/></MemoryRouter></Provider>);
  await screen.findByText('Fixture overview');
  const more=()=>screen.getByRole('button',{name:/More sections/});
  const initialMore=more();
  await user.click(initialMore);
  expect(initialMore).toHaveAttribute('aria-expanded','true');
  act(()=>{store.dispatch(setUser({...initial,firstName:'Updated'}));});
  expect(more()).toBe(initialMore);
  expect(more()).toHaveAttribute('aria-expanded','true');

  act(()=>{store.dispatch(setUser(profile(initial.id,'fixture-brand-b')));});
  expect(more()).not.toBe(initialMore);
  expect(more()).toHaveAttribute('aria-expanded','false');
  const brandMore=more();
  await user.click(brandMore);
  expect(brandMore).toHaveAttribute('aria-expanded','true');
  act(()=>{store.dispatch(setUser(profile('fixture-actor-b','fixture-brand-b')));});
  expect(more()).not.toBe(brandMore);
  expect(more()).toHaveAttribute('aria-expanded','false');
});
