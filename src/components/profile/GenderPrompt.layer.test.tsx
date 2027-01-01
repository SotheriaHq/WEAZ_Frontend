import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi } from 'vitest';
import { GenderPrompt } from './GenderPrompt';

const user = { id:'test-shopper', role:'User',type:'REGULAR',gender:null };
const patch = vi.hoisted(()=>vi.fn());
vi.mock('react-redux',()=>({useSelector:(selector:(state:unknown)=>unknown)=>selector({user:{profile:user,isAuthenticated:true}}),useDispatch:()=>vi.fn()}));
vi.mock('@/hooks/useEmbeddedSurface',()=>({useEmbeddedSurface:()=>null}));
vi.mock('@/api/httpClient',()=>({apiClient:{patch}}));
vi.mock('@/features/userSlice',()=>({setUser:vi.fn()}));
describe('profile preference prompt while product canvas is modal',()=>{
  it('renders no inaccessible background dialog, then resumes normally after the layer closes without writes',()=>{
    const {rerender}=render(<MemoryRouter initialEntries={['/market']}><GenderPrompt deferred /></MemoryRouter>);
    expect(screen.queryByRole('dialog')).toBeNull();
    rerender(<MemoryRouter initialEntries={['/market']}><GenderPrompt deferred={false} /></MemoryRouter>);
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(patch).not.toHaveBeenCalled();
  });
});
