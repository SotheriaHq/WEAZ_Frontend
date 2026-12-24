export function isStudioOrdersList(pathname: string, search: string): boolean {
  const path = pathname.replace(/\/$/, '');
  return path === '/studio/custom-orders' || (path === '/studio' && new URLSearchParams(search).get('tab') === 'orders');
}
export const STUDIO_ORDERS_INFO_EVENT = 'wiez:studio-orders-info-open';
export function studioPageNavbarTitle(pathname: string, active: string): string | undefined {
  const path = pathname.replace(/\/$/, '');
  if (path === '/studio/custom-orders') return 'Orders';
  if (path !== '/studio' && path !== '/studio/messages' && path !== '/studio/staff') return undefined;
  return ({overview:'Dashboard', orders:'Orders', analytics:'Analytics', finance:'Finance', reviews:'Reviews', messages:'Messages', staff:'Staff'} as Record<string,string>)[active];
}
