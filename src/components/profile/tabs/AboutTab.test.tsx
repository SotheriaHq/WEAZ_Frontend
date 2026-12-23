import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import AboutTab from './AboutTab';

vi.mock('@/components/media/MediaRenderer',()=>({default:({alt}:{alt:string})=><img alt={alt}/>}));
const data={brandName:'Atelier',description:'A carefully written story about bespoke garments, craft and heritage.',businessType:'Designer',city:'Lagos',country:'Nigeria',state:'Lagos',tags:['adire','a-very-long-specialty-without-spaces-that-must-wrap'],socialLinks:{website:'https://example.com'},contactInfo:{email:'hello@example.com',phone:'+2348000000000'},bannerImage:'/fixture.jpg',established:'2022'};
describe('compact shared brand About',()=>{
  it('omits duplicate cover, keeps readable Story, brand data and safe contact links',()=>{
    const {container}=render(<AboutTab brandData={data} compact/>);
    expect(container.querySelector('[data-mobile-about]')).toBeInTheDocument();
    expect(screen.queryByRole('img',{name:'Atelier'})).not.toBeInTheDocument();
    expect(screen.getByText(data.description)).toBeVisible();
    const details=container.querySelector('details')!;
    expect(details).toBeInTheDocument();
    details.open=true;
    expect(within(details).getByText('Designer',{exact:true})).toBeVisible();
    expect(screen.getByText(data.tags[1])).toBeVisible();
    expect(screen.getByRole('link',{name:/external website/i})).toHaveAttribute('href','https://example.com');
    expect(screen.getByRole('link',{name:data.contactInfo.email})).toHaveAttribute('href','mailto:'+data.contactInfo.email);
    expect(screen.getByRole('link',{name:data.contactInfo.phone})).toHaveAttribute('href','tel:'+data.contactInfo.phone);
  });
  it('keeps redacted contact absent and desktop rendering unchanged',()=>{
    const {rerender,container}=render(<AboutTab brandData={{...data,contactInfo:{}}} compact/>);
    expect(screen.queryByText('Contact',{exact:true})).not.toBeInTheDocument();
    rerender(<AboutTab brandData={data}/>);
    expect(container.querySelector('[data-mobile-about]')).not.toBeInTheDocument();
    expect(screen.getByRole('img',{name:'Atelier'})).toBeInTheDocument();
  });
});
