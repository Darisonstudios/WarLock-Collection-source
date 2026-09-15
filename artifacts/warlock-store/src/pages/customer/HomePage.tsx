import { Link } from 'wouter';
import { useListCategories, getListCategoriesQueryKey, useListFeaturedProducts, getListFeaturedProductsQueryKey, useListNewArrivals, getListNewArrivalsQueryKey } from '@workspace/api-client-react';
import { Button } from '@/components/ui/button';
import heroImagePath from "@assets/Home-page_1786455547102.jpg";
import { ArrowRight, Truck, ShieldCheck, Clock } from 'lucide-react';
import ProductCard from '@/components/ProductCard';
import { usePageMeta } from '@/hooks/use-page-meta';

export default function HomePage() {
  usePageMeta(
    "WarLock Collection | Men's Fashion & Footwear in Ghana",
    "WarLock Collection offers men's clothing, sneakers and flip flops in Damongo, Savannah Region, Ghana.",
  );
  const { data: categories } = useListCategories({ query: { queryKey: getListCategoriesQueryKey() } });
  const { data: featured } = useListFeaturedProducts({ query: { queryKey: getListFeaturedProductsQueryKey() } });
  const { data: newArrivals } = useListNewArrivals({ query: { queryKey: getListNewArrivalsQueryKey() } });

  return (
    <div className="w-full">
      {/* Hero Section */}
      <section 
        className="relative h-[85vh] min-h-[600px] flex items-center justify-center bg-cover bg-center bg-no-repeat"
        style={{ backgroundImage: `url(${heroImagePath})` }}
      >
        <div className="absolute inset-0 bg-primary/80 mix-blend-multiply" />
        <div className="relative z-10 text-center text-primary-foreground max-w-4xl px-4 flex flex-col items-center">
          <span className="text-secondary font-bold tracking-[0.3em] uppercase text-sm mb-6 block">Est. Damongo</span>
          <h1 className="text-6xl md:text-8xl font-bold tracking-tighter mb-6 font-serif">
            OWN YOUR <span className="text-secondary italic">STYLE</span>
          </h1>
          <p className="text-lg md:text-xl mb-10 text-primary-foreground/80 leading-relaxed max-w-2xl mx-auto font-medium">
            Premium men's clothing and footwear designed for the modern gentleman. Curated collections bringing city-cool to the Savannah Region.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link href="/collections">
              <Button size="lg" className="w-full sm:w-auto bg-secondary text-secondary-foreground hover:bg-secondary/90 text-md h-14 px-10 rounded-none uppercase tracking-widest font-bold">
                Shop Collection
              </Button>
            </Link>
            <Link href="/collections?newArrival=true">
              <Button size="lg" variant="outline" className="w-full sm:w-auto text-primary-foreground border-primary-foreground/30 hover:bg-primary-foreground hover:text-primary text-md h-14 px-10 rounded-none uppercase tracking-widest font-bold backdrop-blur-sm bg-foreground">
                New Arrivals
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Categories */}
      {categories && categories.length > 0 && (
        <section className="py-24 px-4 md:px-6 container mx-auto">
          <div className="flex flex-col md:flex-row justify-between items-end mb-12 border-b pb-4">
            <div>
              <span className="text-secondary font-bold tracking-[0.2em] uppercase text-xs mb-2 block">Departments</span>
              <h2 className="text-4xl font-bold font-serif">Shop by Category</h2>
            </div>
            <Link href="/collections" className="text-primary font-bold tracking-widest uppercase text-sm flex items-center gap-2 hover:text-secondary transition-colors mt-4 md:mt-0 pb-1 border-b-2 border-transparent hover:border-secondary">
              View All <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {categories.slice(0, 3).map(cat => (
              <Link key={cat.id} href={`/collections/${cat.slug}`} className="group relative overflow-hidden rounded-none aspect-[4/5] bg-muted block">
                {cat.image ? (
                  <img src={cat.image} alt={cat.name} className="object-cover w-full h-full transition-transform duration-700 ease-out group-hover:scale-105" />
                ) : (
                  <div className="w-full h-full bg-slate-200 flex items-center justify-center">
                    <span className="text-slate-400 font-bold tracking-widest uppercase">{cat.name}</span>
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-primary/90 via-primary/20 to-transparent opacity-80 group-hover:opacity-100 transition-opacity duration-500" />
                <div className="absolute bottom-8 left-8 text-primary-foreground transform translate-y-4 group-hover:translate-y-0 transition-transform duration-500">
                  <h3 className="text-3xl font-bold mb-2 font-serif">{cat.name}</h3>
                  <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity duration-500 delay-100">
                    <span className="text-sm font-bold tracking-widest uppercase text-secondary">Shop Now</span>
                    <ArrowRight className="w-4 h-4 text-secondary" />
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Featured Products */}
      {featured && featured.length > 0 && (
        <section className="py-24 bg-slate-50">
          <div className="container mx-auto px-4 md:px-6">
             <div className="text-center mb-16">
               <span className="text-secondary font-bold tracking-[0.2em] uppercase text-xs mb-3 block">Signature</span>
               <h2 className="text-4xl font-bold mb-6 font-serif">Featured Pieces</h2>
               <p className="text-muted-foreground max-w-xl mx-auto text-lg">Hand-picked selections that define the WarLock standard of quality and bold aesthetics.</p>
             </div>
             <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
               {featured.slice(0, 4).map(product => (
                 <ProductCard key={product.id} product={product} />
               ))}
             </div>
          </div>
        </section>
      )}

      {/* Why Shop With Us */}
      <section className="py-24 bg-primary text-primary-foreground border-y-[12px] border-secondary">
        <div className="container mx-auto px-4 md:px-6">
          <div className="text-center mb-16">
            <h2 className="text-3xl font-bold font-serif mb-4">The WarLock Promise</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-12 text-center">
            <div className="flex flex-col items-center">
              <div className="w-20 h-20 bg-secondary/10 text-secondary flex items-center justify-center mb-8 border border-secondary/20">
                <Truck className="w-8 h-8" />
              </div>
              <h3 className="text-xl font-bold mb-4 tracking-wider uppercase text-secondary">Fast Delivery</h3>
              <p className="text-primary-foreground/70 leading-relaxed">Reliable shipping across Ghana. Get your gear when you need it without the hassle.</p>
            </div>
            <div className="flex flex-col items-center">
              <div className="w-20 h-20 bg-secondary/10 text-secondary flex items-center justify-center mb-8 border border-secondary/20">
                <ShieldCheck className="w-8 h-8" />
              </div>
              <h3 className="text-xl font-bold mb-4 tracking-wider uppercase text-secondary">Premium Quality</h3>
              <p className="text-primary-foreground/70 leading-relaxed">Every piece is verified for fabric and finish. We only sell what we'd wear.</p>
            </div>
            <div className="flex flex-col items-center">
              <div className="w-20 h-20 bg-secondary/10 text-secondary flex items-center justify-center mb-8 border border-secondary/20">
                <Clock className="w-8 h-8" />
              </div>
              <h3 className="text-xl font-bold mb-4 tracking-wider uppercase text-secondary">Always Fresh</h3>
              <p className="text-primary-foreground/70 leading-relaxed">Constant rotation of new styles. Stay ahead of the curve with our latest drops.</p>
            </div>
          </div>
        </div>
      </section>

      {/* New Arrivals */}
      {newArrivals && newArrivals.length > 0 && (
        <section className="py-24 px-4 md:px-6 container mx-auto">
          <div className="flex flex-col md:flex-row justify-between items-end mb-12 border-b pb-4">
            <div>
              <span className="text-secondary font-bold tracking-[0.2em] uppercase text-xs mb-2 block">Latest Drops</span>
              <h2 className="text-4xl font-bold font-serif">New Arrivals</h2>
            </div>
            <Link href="/collections?newArrival=true" className="text-primary font-bold tracking-widest uppercase text-sm flex items-center gap-2 hover:text-secondary transition-colors mt-4 md:mt-0 pb-1 border-b-2 border-transparent hover:border-secondary">
              View All <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
            {newArrivals.slice(0, 4).map(product => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </section>
      )}

      {/* Promo Banner */}
      <section className="bg-secondary text-secondary-foreground py-24 text-center px-4 relative overflow-hidden">
        <div className="absolute inset-0 opacity-10 bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] mix-blend-overlay"></div>
        <div className="container mx-auto relative z-10">
          <h2 className="text-4xl md:text-6xl font-bold mb-6 font-serif">Upgrade Your Wardrobe</h2>
          <p className="text-lg md:text-xl mb-10 max-w-2xl mx-auto font-medium text-secondary-foreground/90">Visit us at 7-7 Junction, Damongo, or shop the full collection online right now.</p>
          <Link href="/collections">
            <Button size="lg" className="bg-primary text-primary-foreground hover:bg-primary/90 h-14 px-12 rounded-none uppercase tracking-widest font-bold text-lg">
              Start Shopping
            </Button>
          </Link>
        </div>
      </section>
    </div>
  );
}
