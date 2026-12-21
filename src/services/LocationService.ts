import { apiClient } from '@/api/httpClient';
import { getOfflineRegions } from '@/data/countryRegions';
import { getCitiesForState } from '@/data/locations';
import { getCountryFlagEmoji } from '@/components/ui/CountryFlag';

export { getCountryFlagEmoji };


export interface CountryOption {
    name: string;
    iso2: string; // Used for flags and API calls
    flag: string; // Emoji / alt
    flagImage: string; // Self-hosted SVG path
}

export interface StateOption {
    name: string;
    iso2: string;
}

export interface CityOption {
    name: string;
}

export const LOCATION_FIELD_LABELS = {
    country: 'Country',
    state: 'State / Province',
    city: 'City / LGA',
} as const;

const LOCATION_REQUEST_TIMEOUT_MS = 2500;

const toCountryOption = (iso2: string, name: string): CountryOption => ({
    name,
    iso2,
    flag: getCountryFlagEmoji(iso2),
    flagImage: `/flags/${iso2.toLowerCase()}.svg`,
});

export const FALLBACK_COUNTRIES: CountryOption[] = [
    toCountryOption('GH', 'Ghana'),
    toCountryOption('KE', 'Kenya'),
    toCountryOption('NG', 'Nigeria'),
    toCountryOption('ZA', 'South Africa'),
    toCountryOption('GB', 'United Kingdom'),
    toCountryOption('US', 'United States'),
];

const listFrom = <T,>(response: unknown): T[] => {
    const body = response as { data?: { data?: unknown } | unknown } | undefined;
    const payload = (body?.data as { data?: unknown } | undefined)?.data ?? body?.data;
    return Array.isArray(payload) ? (payload as T[]) : [];
};

class LocationService {
    private countriesCache: CountryOption[] | null = null;
    private statesCache: Record<string, StateOption[]> = {};
    private citiesCache: Record<string, string[]> = {};

    async getCountries(): Promise<CountryOption[]> {
        if (this.countriesCache) return this.countriesCache;

        try {
            const response = await apiClient.get('/locations/countries', {
                timeout: LOCATION_REQUEST_TIMEOUT_MS,
            });
            const countries = listFrom<{ iso2?: unknown; name?: unknown }>(response)
                .filter((c): c is { iso2: string; name: string } =>
                    typeof c?.iso2 === 'string' && typeof c?.name === 'string')
                .map((c) => toCountryOption(c.iso2, c.name));
            this.countriesCache = countries.length > 0 ? countries : FALLBACK_COUNTRIES;
        } catch {
            this.countriesCache = FALLBACK_COUNTRIES;
        }
        return this.countriesCache;
    }

    async getStates(countryName: string, iso2?: string): Promise<StateOption[]> {
        if (!countryName) return [];
        if (this.statesCache[countryName]) return this.statesCache[countryName];

        try {
            const response = await apiClient.get('/locations/states', {
                params: { country: iso2 || countryName },
                timeout: LOCATION_REQUEST_TIMEOUT_MS,
            });
            const states = listFrom<unknown>(response)
                .filter((name): name is string => typeof name === 'string')
                .map((name) => ({ name, iso2: '' }));
            if (states.length > 0) {
                this.statesCache[countryName] = states;
                return states;
            }
        } catch {
            // Bundled regions below.
        }

        const offline = getOfflineRegions(countryName, iso2).map((name) => ({
            name,
            iso2: '',
        }));
        if (offline.length > 0) {
            this.statesCache[countryName] = offline;
        }
        return offline;
    }

    async getCities(countryName: string, stateName: string): Promise<string[]> {
        if (!countryName || !stateName) return [];
        const key = `${countryName}-${stateName}`;
        if (this.citiesCache[key]) return this.citiesCache[key];

        const offlineCities = getCitiesForState(countryName, stateName);
        if (offlineCities && offlineCities.length > 0) {
            this.citiesCache[key] = offlineCities;
            return offlineCities;
        }

        const fetchRemote = async (): Promise<string[]> => {
            const response = await apiClient.get('/locations/cities', {
                params: { country: countryName, state: stateName },
                timeout: LOCATION_REQUEST_TIMEOUT_MS,
            });
            return listFrom<unknown>(response).filter(
                (name): name is string => typeof name === 'string',
            );
        };

        try {
            const cities = await fetchRemote();
            if (cities.length > 0) {
                this.citiesCache[key] = cities;
                return cities;
            }
        } catch {
            try {
                await new Promise((resolve) => setTimeout(resolve, 500));
                const retryCities = await fetchRemote();
                if (retryCities.length > 0) {
                    this.citiesCache[key] = retryCities;
                    return retryCities;
                }
            } catch {
                // Return empty so caller can offer free-text entry gracefully
            }
        }

        return [];
    }
}

export const locationService = new LocationService();
