import { Link } from 'wouter';
import { Product } from '@workspace/api-client-react';
import { Badge } from '@/components/ui/badge';
import { formatCurrency } from '@/lib/utils';

export default function ProductCard({ product }: { product: Product }) {
  const discount = product.salePrice 
    ? Math.round(((product.price - product.salePrice) / product.price) * 100) 
    : 0;

  return (
    <Link href={`/product/${product.slug}`} className="group flex flex-col h-full bg-card rounded-none overflow-hidden hover:shadow-xl transition-all duration-500 border-none">
      <div className="relative aspect-[3/4] bg-slate-100 overflow-hidden">
        {product.primaryImage ? (
          <img 
            src={product.primaryImage} 
            alt={product.name} 
            className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-700 ease-out"
            onError={(e) => {
              const target = e.currentTarget;
              target.style.display = 'none';
              const placeholder = target.nextElementSibling as HTMLElement | null;
              if (placeholder) placeholder.style.display = 'flex';
            }}
          />
        ) : null}
        <div
          className="w-full h-full flex-col items-center justify-center gap-3 bg-slate-900"
          style={{ display: product.primaryImage ? 'none' : 'flex' }}
        >
          <svg width="48" height="48" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <path d="M8 12L16 36L24 20L32 36L40 12" stroke="#FF3C00" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
          <span className="text-[10px] tracking-[0.25em] uppercase text-slate-400 font-medium">Warlock</span>
        </div>
        
        <div className="absolute top-3 left-3 flex flex-col gap-2">
          {product.newArrival && <Badge className="bg-primary rounded-none px-3 py-1 font-bold tracking-widest shadow-none">NEW</Badge>}
          {product.onSale && <Badge className="bg-destructive rounded-none px-3 py-1 font-bold tracking-widest shadow-none">-{discount}%</Badge>}
          {product.featured && <Badge className="bg-secondary text-secondary-foreground rounded-none px-3 py-1 font-bold tracking-widest shadow-none">HOT</Badge>}
        </div>
      </div>
      
      <div className="p-5 flex flex-col flex-1 bg-white border border-t-0 border-slate-100">
        <p className="text-[10px] text-muted-foreground mb-2 uppercase tracking-widest font-bold">{product.categoryName || 'General'}</p>
        <h3 className="font-bold text-lg leading-snug mb-3 group-hover:text-secondary transition-colors line-clamp-2 font-serif">{product.name}</h3>
        
        <div className="mt-auto flex items-end gap-3">
          {product.salePrice ? (
            <>
              <span className="text-xl font-bold text-destructive">{formatCurrency(product.salePrice)}</span>
              <span className="text-sm text-muted-foreground line-through mb-1">{formatCurrency(product.price)}</span>
            </>
          ) : (
            <span className="text-xl font-bold text-primary">{formatCurrency(product.price)}</span>
          )}
        </div>
      </div>
    </Link>
  );
}
