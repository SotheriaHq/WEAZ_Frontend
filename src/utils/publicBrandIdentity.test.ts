import { describe, expect, it } from 'vitest';
import { publicBrandIdentity, publicAuthorPresentation } from './publicBrandIdentity';
import { publicSearchPresentation } from './publicSearchPresentation';

const privateOwner = { firstName: 'Private', lastName: 'Owner', profileImage: 'https://test.invalid/private.jpg', profileImageId: 'personal' };
describe('public brand identities', () => {
  it('uses canonical brand name and never personal avatar or personal name', () => {
    expect(publicBrandIdentity({ ...privateOwner, brandFullName: ' Atelier ', username: null })).toEqual({
      name: 'Atelier', username: null, logo: null, logoId: null,
    });
    expect(publicBrandIdentity(privateOwner)).toMatchObject({ name: 'Brand', logo: null });
  });
  it('uses authorized explicit logo and preserves absence of handle', () => {
    expect(publicBrandIdentity({ ...privateOwner, username: null, brand: { name: 'Atelier', logo: 'https://test.invalid/logo.jpg' } }, { username: 'private' }))
      .toEqual({ name: 'Atelier', username: null, logo: 'https://test.invalid/logo.jpg', logoId: null });
  });
  it('labels brand comments without private avatar, leaves explicit shopper identity intact', () => {
    expect(publicAuthorPresentation({ ...privateOwner, isBrand: true, brandFullName: 'Atelier', username: 'brand-handle' }))
      .toEqual({ name: 'Atelier', avatar: null });
    expect(publicAuthorPresentation({ ...privateOwner, isBrand: false }))
      .toEqual({ name: 'Private Owner', avatar: privateOwner.profileImage });
  });
  it('rejects legacy design-search subtitle and image without canonical projection', () => {
    const base = { id: 'd1', type: 'design' as const, title: 'A design', score: 1, href: '/runway', subtitle: 'Private owner', imageUrl: privateOwner.profileImage };
    expect(publicSearchPresentation(base)).toMatchObject({ subtitle: null, imageUrl: null });
    expect(publicSearchPresentation({ ...base, metadata: { brandName: 'Atelier' }, imageUrl: 'https://test.invalid/cover.jpg' }))
      .toMatchObject({ subtitle: 'Atelier', imageUrl: 'https://test.invalid/cover.jpg' });
  });
  it('does not show legacy private brand owner profile data or hidden usernames', () => {
    const base = { id: 'p1', type: 'profile' as const, title: 'Private owner', subtitle: '@private', description: 'Personal identity', imageUrl: privateOwner.profileImage, href: '/u/private', score: 1, highlights: {title:[{start:0,end:7}]} };
    expect(publicSearchPresentation({...base,metadata:{brandId:'b1',brandName:'Atelier',username:'private'}})).toMatchObject({title:'Atelier',subtitle:null,imageUrl:null,description:null,href:'/profile/p1',highlights:undefined,metadata:{isBrand:true,brandLogo:null,username:null}});
    expect(publicSearchPresentation(base)).toMatchObject({title:'Profile',subtitle:null,imageUrl:null,description:null,href:'/profile/p1',metadata:{}});
  });
  it('uses only explicit canonical brand profile projection while ordinary shoppers remain unchanged', () => {
    const base = { id:'p2',type:'profile' as const,title:'Private owner',subtitle:'@hidden',imageUrl:privateOwner.profileImage,href:'/profile/p2',score:1 };
    expect(publicSearchPresentation({...base,metadata:{isBrand:true,brandName:'Atelier',brandLogo:'https://test.invalid/logo.jpg',username:'atelier'}})).toMatchObject({title:'Atelier',subtitle:'@atelier',imageUrl:'https://test.invalid/logo.jpg'});
    expect(publicSearchPresentation({...base,metadata:{isBrand:true,brandName:'Atelier',brandLogo:null,username:null}})).toMatchObject({title:'Atelier',subtitle:null,imageUrl:null});
    const shopper={...base,metadata:{isBrand:false}};
    expect(publicSearchPresentation(shopper)).toEqual(shopper);
  });

});
