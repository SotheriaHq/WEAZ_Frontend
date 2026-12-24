import { apiClient } from './httpClient';
import { unwrapApiResponse } from '@/types/auth';
import { publicSearchPresentation } from '@/utils/publicSearchPresentation';
import type {
  SearchRequestParams,
  SearchResponse,
  SearchSuggestionResponse,
} from '@/types/search';

export const SearchApi = {
  async suggest(params: { q?: string; brandId?: string }, signal?: AbortSignal) {
    const response = await apiClient.get<SearchSuggestionResponse>('/v1/search/suggest', {
      params,
      signal,
    });
    const data = unwrapApiResponse<SearchSuggestionResponse>(response.data as any);
    return {
      ...data,
      profiles: { ...data.profiles, items: (data.profiles?.items ?? []).map(publicSearchPresentation) },
      designs: { ...data.designs, items: (data.designs?.items ?? []).map(publicSearchPresentation) },
    };
  },

  async search(params: SearchRequestParams, signal?: AbortSignal) {
    const response = await apiClient.get<SearchResponse>('/v1/search', {
      params,
      signal,
    });
    const data = unwrapApiResponse<SearchResponse>(response.data as any);
    return { ...data, items: (data.items ?? []).map(publicSearchPresentation) };
  },
};

export default SearchApi;