import React from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter } from 'react-router-dom';
import { apiClient } from '../../../src/api/httpClient';
import ResetPasswordPage from '../../../src/pages/ResetPasswordPage';
import AdminDisputesPage from '../../../src/pages/admin/AdminDisputesPage';
import SearchField from '../../../src/components/SearchField';
import { Input } from '../../../src/components/ui/Input';
import { Textarea } from '../../../src/components/ui/Textarea';
import UniversalSelect from '../../../src/components/forms/UniversalSelect';
import StoreSocialStep from '../../../src/components/store/wizard/StoreSocialStep';
import type { StoreWizardData } from '../../../src/types/storeWizard';
import { CommentInput } from '../../../src/components/ui/CommentInput';
import '../../../src/styles/auth.css';
import '../../../src/index.css';
import '../../../src/styles/interaction.css';

if (new URLSearchParams(location.search).get('theme') === 'dark') document.documentElement.classList.add('dark');
const profile = { id:'fixture', role:'SuperAdmin', username:'synthetic-admin' };
const store = configureStore({ reducer: () => ({ user: { profile, isAuthenticated: true } }) });
apiClient.defaults.adapter = async config => ({config, status:200, statusText:'OK', headers:{}, data:{data:{items:[],counts:{unclaimed:0,mine:0,overdue:0}}}});
function SocialFixture() {
  const [data,setData]=React.useState<StoreWizardData>({instagram:'',tiktok:'',twitter:'',website:''} as StoreWizardData);
  return <StoreSocialStep data={data} onChange={updates=>setData(current=>({...current,...updates}))} onBack={()=>undefined} onSkip={()=>undefined} onContinue={()=>undefined}/>;
}
const root = createRoot(document.getElementById('root')!);
if (new URLSearchParams(location.search).get('screen') === 'reset') {
  root.render(<Provider store={store}><MemoryRouter initialEntries={['/reset-password?token=synthetic-field-fixture']}><ResetPasswordPage/></MemoryRouter></Provider>);
} else if (new URLSearchParams(location.search).get('screen') === 'social') {
  root.render(<SocialFixture/>);
} else root.render(<Provider store={store}><MemoryRouter><main className="mx-auto max-w-3xl p-4 space-y-6">
  <AdminDisputesPage />
  <SearchField collapsible={false} placeholder="Shopper search" ariaLabel="Shopper search" />
  <Input label="Street address" id="street" />
  <Textarea label="Description" id="description" error="Description is required" />
  <Input label="Disabled field" disabled />
  <input aria-label="Auth email" className="auth-input" type="email" />
  <UniversalSelect searchable options={[{ value:'lagos', label:'Lagos'}]} placeholder="City" searchPlaceholder="Search cities" />
  <CommentInput value="" onChange={()=>undefined} onSubmit={()=>undefined}/>
  <button type="button" className="focus-visible:outline-2 focus-visible:outline-offset-2">Keyboard action</button>
  <input type="checkbox" aria-label="Consent" className="focus:ring-2 focus:ring-purple-500" />
</main></MemoryRouter></Provider>);
