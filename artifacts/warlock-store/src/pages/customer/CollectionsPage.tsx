import { useListProducts, getListProductsQueryKey, useListCategories, getListCategoriesQueryKey } from '@workspace/api-client-react';
import { useState, useEffect } from 'react';
import { useLocation, useParams } from 'wouter';
import ProductCard from '@/components/ProductCard';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Search, Loader2, SlidersHorizontal } from 'lucide-react';
import { usePageMeta } from '@/hooks/use-page-meta';

export default function CollectionsPage() {
  usePageMeta(
    "Men's Collection | WarLock Collection",
    "Shop men's clothing, sneakers and flip flops from WarLock Collection in Damongo, Savannah Region, Ghana.",
  );
  const [location] = useLocation();
  const params = useParams();
  const searchParams = new URLSearchParams(window.location.search);
  
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [debouncedSearch, setDebouncedSearch] = useState(search);
  const [sort, setSort] = useState(searchParams.get('sort') || 'newest');
  const [page, setPage] = useState(1);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 500);
    return () => clearTimeout(timer);
  }, [search]);

  const { data: categories } = useListCategories({ query: { queryKey: getListCategoriesQueryKey() } });
  
  const currentCategory = categories?.find(c => c.slug === params.category);
  const categoryId = currentCategory?.id;

  const { data: productsData, isLoading } = useListProducts(
    { 
      categoryId: categoryId || undefined, 
      search: debouncedSearch || undefined, 
      sort: sort as any, 
      page, 
      limit: 12,
      newArrival: searchParams.get('newArrival') === 'true' ? true : undefined
    },
    { query: { queryKey: getListProductsQueryKey({ categoryId, search: debouncedSearch, sort: sort as any, page, limit: 12 }) } }
  );

  return (
    <div className="container mx-auto px-4 md:px-6 py-12">
      <div className="mb-10 text-center md:text-left">
        <h1 className="text-4xl md:text-5xl font-bold font-serif mb-4">
          {currentCategory ? currentCategory.name : (searchParams.get('newArrival') ? 'New Arrivals' : 'Full Collection')}
        </h1>
        {currentCategory?.description && (
          <p className="text-muted-foreground max-w-2xl text-lg">{currentCategory.description}</p>
        )}
      </div>

      <div className="flex flex-col md:flex-row gap-10 items-start">
        {/* Mobile Filter Toggle */}
        <Button 
          variant="outline" 
          className="md:hidden w-full mb-4 flex items-center justify-between rounded-none border-primary text-primary h-12"
          onClick={() => setIsFilterOpen(!isFilterOpen)}
        >
          <span className="font-bold tracking-widest uppercase">Filters & Sort</span>
          <SlidersHorizontal className="h-4 w-4" />
        </Button>

        {/* Sidebar Filters */}
        <aside className={`w-full md:w-64 flex-shrink-0 space-y-10 ${isFilterOpen ? 'block' : 'hidden md:block'}`}>
          <div>
            <h3 className="font-bold tracking-widest uppercase text-sm mb-4 border-b pb-2">Search</h3>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input 
                placeholder="Search products..." 
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 h-12 rounded-none border-slate-300 focus-visible:ring-secondary focus-visible:border-secondary"
              />
            </div>
          </div>

          <div>
            <h3 className="font-bold tracking-widest uppercase text-sm mb-4 border-b pb-2">Categories</h3>
            <div className="space-y-3">
              <a href="/collections" className={`block text-sm py-1 hover:text-secondary transition-colors ${!params.category ? 'font-bold text-primary' : 'text-muted-foreground'}`}>
                All Products
              </a>
              {categories?.map(cat => (
                <a 
                  key={cat.id} 
                  href={`/collections/${cat.slug}`}
                  className={`block text-sm py-1 hover:text-secondary transition-colors ${params.category === cat.slug ? 'font-bold text-primary' : 'text-muted-foreground'}`}
                >
                  {cat.name}
                </a>
              ))}
            </div>
          </div>

          <div>
            <h3 className="font-bold tracking-widest uppercase text-sm mb-4 border-b pb-2">Sort By</h3>
            <select 
              value={sort}
              onChange={(e) => { setSort(e.target.value); setPage(1); }}
              className="w-full h-12 border border-slate-300 bg-white px-4 text-sm rounded-none focus:outline-none focus:ring-2 focus:ring-secondary cursor-pointer"
            >
              <option value="newest">Newest Arrivals</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
            </select>
          </div>
        </aside>

        {/* Product Grid */}
        <div className="flex-1 w-full">
          {isLoading ? (
            <div className="flex justify-center items-center py-32">
              <Loader2 className="h-10 w-10 animate-spin text-secondary" />
            </div>
          ) : productsData?.products.length === 0 ? (
            <div className="text-center py-20 bg-slate-50 border border-dashed border-slate-300 p-8">
              <h3 className="text-2xl font-bold mb-3 font-serif">No products found</h3>
              <p className="text-muted-foreground mb-8 text-lg">Try changing your filters or search term to find what you're looking for.</p>
              <Button onClick={() => { setSearch(''); setSort('newest'); }} variant="outline" className="rounded-none font-bold tracking-widest uppercase h-12 px-8">Clear All Filters</Button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8 mb-16">
                {productsData?.products.map(product => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
              
              {/* Pagination */}
              {productsData && productsData.total > productsData.limit && (
                <div className="flex justify-center items-center gap-4 border-t pt-10">
                  <Button 
                    variant="outline" 
                    disabled={page === 1}
                    onClick={() => setPage(p => Math.max(1, p - 1))}
                    className="rounded-none uppercase tracking-widest font-bold text-xs h-10"
                  >
                    Previous
                  </Button>
                  <span className="text-sm font-bold tracking-widest px-4 font-mono">
                    {page} / {Math.ceil(productsData.total / productsData.limit)}
                  </span>
                  <Button 
                    variant="outline" 
                    disabled={page >= Math.ceil(productsData.total / productsData.limit)}
                    onClick={() => setPage(p => p + 1)}
                    className="rounded-none uppercase tracking-widest font-bold text-xs h-10"
                  >
                    Next
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
