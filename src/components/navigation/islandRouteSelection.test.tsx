import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import IslandBottomNav from './IslandBottomNav';

const items = (active: string) => ['market','runway','profile'].map(key=>({key,path:`/${key}`,label:key,active:key===active}));

describe('main Island committed selection',()=>{
  it('keeps the current route selected through press and pending navigation, then follows the committed route',()=>{
    const select=vi.fn();
    const view=(active:string)=><MemoryRouter initialEntries={['/market']}><IslandBottomNav selectionFollowsRoute items={items(active)} onSelect={select} /></MemoryRouter>;
    const {rerender}=render(view('market'));
    const market=screen.getByRole('button',{name:'market'});const runway=screen.getByRole('button',{name:'runway'});
    expect(market).toHaveAttribute('aria-current','page');
    fireEvent.pointerDown(runway,{clientX:20,clientY:20});
    expect(market).toHaveAttribute('aria-current','page');expect(runway).not.toHaveAttribute('aria-current');expect(select).not.toHaveBeenCalled();
    fireEvent.click(runway);expect(select).toHaveBeenCalledOnce();expect(market).toHaveAttribute('aria-current','page');
    rerender(view('runway'));expect(runway).toHaveAttribute('aria-current','page');expect(market).not.toHaveAttribute('aria-current');
    rerender(view('market'));expect(market).toHaveAttribute('aria-current','page');
  });
  it('does not change the separately configured Studio-style optimistic press feedback',()=>{
    const select=vi.fn();render(<MemoryRouter initialEntries={['/market']}><IslandBottomNav items={items('market')} onSelect={select} /></MemoryRouter>);
    const runway=screen.getByRole('button',{name:'runway'});fireEvent.pointerDown(runway,{clientX:20,clientY:20});
    expect(runway).toHaveAttribute('aria-current','page');expect(select).not.toHaveBeenCalled();
  });
});