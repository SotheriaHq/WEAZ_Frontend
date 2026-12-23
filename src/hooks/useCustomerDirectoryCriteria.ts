import { useSearchParams } from 'react-router-dom';
import { customerDirectoryReturnPath, readCustomerDirectoryCriteria, withCustomerPage, withCustomerSearch } from '@/lib/customerDirectoryNavigation';

export function useCustomerDirectoryCriteria() {
  const [params, setParams] = useSearchParams();
  const { search, page } = readCustomerDirectoryCriteria(params);
  return {
    search, page,
    returnTo: customerDirectoryReturnPath(params),
    setSearch: (value: string) => setParams(current => withCustomerSearch(current, value), { replace: true }),
    setPage: (value: number) => setParams(current => withCustomerPage(current, value), { replace: true }),
  };
}
