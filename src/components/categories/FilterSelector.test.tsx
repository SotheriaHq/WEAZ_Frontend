import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render as rawRender, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import FilterSelector, {type FilterSelection} from "./FilterSelector";
import { getSelectedFilterValueIds } from "@/utils/creatorMetadata";
import { EMPTY_MARKET_FILTERS, parseMarketUrlState, serializeMarketUrlState, toggleMarketDimensionValue } from "@/features/market-v2/marketFilterState";
import { brandApi } from "@/api/BrandApi";

vi.mock("@/api/BrandApi", () => ({
  brandApi: {
    getFilterDimensions: vi.fn(),
  },
}));

const dimensions = [
  {
    id: "dim-style",
    slug: "style",
    name: "Style",
    isMulti: true,
    appliesTo: ["COLLECTION", "DESIGN", "PRODUCT", "STORE_COLLECTION"],
    values: [{ id: "value-style", slug: "casual-streetwear", name: "Casual / Streetwear" }],
  },
  {
    id: "dim-heritage",
    slug: "heritage",
    name: "Heritage",
    isMulti: true,
    appliesTo: ["COLLECTION", "DESIGN", "PRODUCT", "STORE_COLLECTION"],
    values: [{ id: "value-heritage", slug: "ankara", name: "Ankara" }],
  },
  {
    id: "dim-occasion",
    slug: "occasion",
    name: "Occasion",
    isMulti: true,
    appliesTo: ["COLLECTION", "DESIGN", "PRODUCT", "STORE_COLLECTION"],
    values: [{ id: "value-occasion", slug: "wedding", name: "Wedding" }],
  },
  {
    id: "dim-fabric",
    slug: "fabric",
    name: "Fabric",
    isMulti: true,
    appliesTo: ["COLLECTION", "DESIGN", "PRODUCT", "STORE_COLLECTION"],
    values: [{ id: "value-fabric", slug: "lace", name: "Lace" },{id:"value-adire",slug:"adire",name:"Adire"}],
  },
  {
    id: "dim-color",
    slug: "color-family",
    name: "Color Family",
    isMulti: true,
    appliesTo: ["COLLECTION", "DESIGN", "PRODUCT", "STORE_COLLECTION"],
    values: [{ id: "value-color", slug: "gold", name: "Gold" },{id:"value-blue",slug:"blue",name:"Blue"},{id:"value-white",slug:"white",name:"White"},{id:"value-multicolor",slug:"multicolor",name:"Multicolor"}],
  },
  {
    id: "dim-fit",
    slug: "fit",
    name: "Fit",
    isMulti: true,
    appliesTo: ["COLLECTION", "DESIGN", "PRODUCT", "STORE_COLLECTION"],
    values: [{ id: "value-fit", slug: "flowy", name: "Flowy" }],
  },
  {
    id: "dim-price",
    slug: "price-range",
    name: "Price Range",
    isMulti: false,
    appliesTo: ["COLLECTION", "DESIGN", "PRODUCT"],
    values: [{ id: "value-price", slug: "premium", name: "Premium" }],
  },
];

let client: QueryClient;
function render(ui: React.ReactElement) {
  return rawRender(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe("FilterSelector", () => {
  beforeEach(() => {
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    vi.clearAllMocks();
    vi.mocked(brandApi.getFilterDimensions).mockResolvedValue(dimensions as any);
  });

  it("renders the Phase 3 discovery dimensions and excludes legacy dimensions", async () => {
    render(<FilterSelector value={{}} onChange={vi.fn()} entityType="PRODUCT" />);

    expect(await screen.findAllByText("Style details")).toHaveLength(2);
    expect(screen.getByText("Cultural vibe")).toBeInTheDocument();
    expect(screen.getByText("Where would you wear it?")).toBeInTheDocument();
    expect(screen.getByText("Fabric")).toBeInTheDocument();
    expect(screen.getByText("Color family")).toBeInTheDocument();
    expect(screen.getByText("Fit")).toBeInTheDocument();
    expect(screen.queryByText("Price Range")).not.toBeInTheDocument();
  });

  it('shares one request and cached options across product and design selectors', async () => {
    render(<><FilterSelector value={{}} onChange={vi.fn()} entityType="PRODUCT" /><FilterSelector value={{}} onChange={vi.fn()} entityType="DESIGN" /></>);
    expect(await screen.findAllByText('Cultural vibe')).toHaveLength(2);
    expect(brandApi.getFilterDimensions).toHaveBeenCalledTimes(1);
  });

  it('shows the metadata error without caching it as an empty successful response', async () => {
    vi.mocked(brandApi.getFilterDimensions).mockRejectedValueOnce(new Error('offline'));
    render(<FilterSelector value={{}} onChange={vi.fn()} entityType="PRODUCT" />);
    expect(await screen.findByText(/Style details could not load/)).toBeInTheDocument();
  });

  it('selects multiple existing color families and Adire Fabric as discovery descriptors, separate from variants',async()=>{
    const observed=vi.fn();function Controlled(){const [value,setValue]=React.useState<FilterSelection>({});return <FilterSelector entityType="PRODUCT" value={value} onChange={next=>{setValue(next);observed(next);}}/>;}
    render(<Controlled/>);fireEvent.click(await screen.findByText('Color family'));
    for(const name of ['Blue','White','Multicolor'])fireEvent.click(await screen.findByText(name));
    fireEvent.click(screen.getByText('Fabric'));fireEvent.click(await screen.findByText('Adire'));
    const expected={'dim-color':['value-blue','value-white','value-multicolor'],'dim-fabric':['value-adire']};
    expect(observed).toHaveBeenLastCalledWith(expected);expect(getSelectedFilterValueIds(expected)).toHaveLength(4);
    let filters=EMPTY_MARKET_FILTERS;for(const color of ['blue','white','multicolor'])filters=toggleMarketDimensionValue(filters,'color-family',color,true);
    filters=toggleMarketDimensionValue(filters,'fabric','adire',true);
    const canonical=serializeMarketUrlState({filters,sort:null});expect(parseMarketUrlState(canonical).filters.dimensions).toEqual({'color-family':['blue','multicolor','white'],fabric:['adire']});
  });

  it.each(['DESIGN', 'PRODUCT', 'COLLECTION'] as const)('keeps %s discovery selection neutral, accessible and reversible', async (entityType) => {
    function Controlled() {
      const [value, setValue] = React.useState<FilterSelection>({});
      return <FilterSelector entityType={entityType} value={value} onChange={setValue} />;
    }
    render(<Controlled />);
    fireEvent.click(await screen.findByText('Color family'));
    const blue = await screen.findByRole('button', { name: 'Blue' });
    expect(blue).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(blue);
    expect(blue).toHaveAttribute('aria-pressed', 'true');
    expect(blue).toHaveClass('aru-selected', 'focus-visible:outline');
    expect(blue.className).not.toMatch(/neu-inset-chip|text-white|168,85,247/);
    expect(blue.querySelector('.bg-current')).not.toBeNull();
    expect(blue.querySelector('[class*="purple"],[class*="fuchsia"],[class*="gradient"]')).toBeNull();
    fireEvent.click(blue);
    expect(blue).toHaveAttribute('aria-pressed', 'false');
    expect(blue).not.toHaveClass('aru-selected');
  });

  it("maps selected values back into the filterSelection structure", async () => {
    const handleChange = vi.fn();
    render(<FilterSelector value={{}} onChange={handleChange} entityType="DESIGN" />);

    fireEvent.click(await screen.findByText("Cultural vibe"));
    fireEvent.click(await screen.findByText("Ankara"));

    await waitFor(() => {
      expect(handleChange).toHaveBeenCalledWith({
        "dim-heritage": ["value-heritage"],
      });
    });
  });
});
