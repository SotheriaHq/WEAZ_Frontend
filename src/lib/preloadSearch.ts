export const loadSearchPage = () => import('@/pages/SearchResultsPage');
export const preloadSearchPage = () => { void loadSearchPage().catch(() => undefined); };
