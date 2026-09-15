import { useGetProduct, getGetProductQueryKey, useListRelatedProducts, getListRelatedProductsQueryKey, useAddCartItem, getGetCartQueryKey } from '@workspace/api-client-react';
import { useState, useMemo } from 'react';
import { useParams, useLocation, Link } from 'wouter';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Loader2, Minus, Plus, ShoppingBag, ArrowLeft } from 'lucide-react';
import ProductCard from '@/components/ProductCard';
import { formatCurrency } from '@/lib/utils';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';

export default function ProductPage() {
  const { slug } = useParams<{ slug: string }>();
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  
  const { data: product, isLoading, isError } = useGetProduct(slug, {
    query: {
      queryKey: getGetProductQueryKey(slug),
      enabled: !!slug
    }
  });

  const { data: relatedProducts } = useListRelatedProducts(slug, {
    query: {
      queryKey: getListRelatedProductsQueryKey(slug),
      enabled: !!slug
    }
  });

  const addToCart = useAddCartItem();

  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [selectedSize, setSelectedSize] = useState<string | null>(null);
  const [selectedColor, setSelectedColor] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);

  const images = useMemo(() => {
    if (!product) return [];
    return [...product.images].sort((a, b) => a.sortOrder - b.sortOrder);
  }, [product]);

  const sizes = useMemo(() => {
    if (!product) return [];
    const s = new Set(product.variants.map(v => v.size).filter(Boolean) as string[]);
    return Array.from(s);
  }, [product]);

  const colors = useMemo(() => {
    if (!product) return [];
    const c = new Set(product.variants.map(v => v.color).filter(Boolean) as string[]);
    return Array.from(c);
  }, [product]);

  // Find exact variant
  const selectedVariant = useMemo(() => {
    if (!product) return null;
    return product.variants.find(v => 
      (v.size === selectedSize || (!v.size && !selectedSize)) &&
      (v.color === selectedColor || (!v.color && !selectedColor))
    );
  }, [product, selectedSize, selectedColor]);

  const activeImage = selectedImage || (images.length > 0 ? images[0].imageUrl : null);

  if (isLoading) return <div className="flex h-[60vh] items-center justify-center"><Loader2 className="h-10 w-10 animate-spin text-primary" /></div>;
  if (isError || !product) return (
    <div className="container mx-auto px-4 py-24 text-center">
      <h2 className="text-4xl font-bold mb-6 font-serif">Piece Not Found</h2>
      <p className="text-muted-foreground mb-10 text-lg">The item you're looking for doesn't exist or has been removed.</p>
      <Link href="/collections">
        <Button className="rounded-none uppercase tracking-widest font-bold h-14 px-10">Return to Shop</Button>
      </Link>
    </div>
  );

  const displayPrice = selectedVariant?.priceOverride || product.salePrice || product.price;

  const handleAddToCart = () => {
    if ((sizes.length > 0 && !selectedSize) || (colors.length > 0 && !selectedColor)) {
      toast.error('Please select size and color preferences.');
      return;
    }

    addToCart.mutate({
      data: {
        productId: product.id,
        variantId: selectedVariant?.id,
        quantity
      }
    }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetCartQueryKey() });
        toast.success(`${product.name} added to cart!`);
      }
    });
  };

  const handleBuyNow = () => {
    if ((sizes.length > 0 && !selectedSize) || (colors.length > 0 && !selectedColor)) {
      toast.error('Please select size and color preferences.');
      return;
    }

    addToCart.mutate({
      data: {
        productId: product.id,
        variantId: selectedVariant?.id,
        quantity
      }
    }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetCartQueryKey() });
        setLocation('/cart');
      }
    });
  };

  return (
    <div className="container mx-auto px-4 md:px-6 py-10">
      <Link href="/collections" className="inline-flex items-center text-xs font-bold tracking-widest uppercase text-muted-foreground hover:text-primary mb-8 transition-colors">
        <ArrowLeft className="mr-2 h-4 w-4" /> Back to Collection
      </Link>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-12 lg:gap-24 mb-24">
        {/* Images */}
        <div className="flex flex-col gap-4">
          <div className="aspect-[3/4] bg-slate-100 overflow-hidden relative">
            {activeImage ? (
              <img src={activeImage} alt={product.name} className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-muted-foreground font-bold tracking-widest uppercase text-xs">No Image</div>
            )}
            <div className="absolute top-4 left-4 flex flex-col gap-2">
              {product.newArrival && <Badge className="bg-primary rounded-none px-3 py-1 font-bold tracking-widest shadow-none">NEW</Badge>}
              {product.onSale && <Badge className="bg-destructive rounded-none px-3 py-1 font-bold tracking-widest shadow-none">SALE</Badge>}
            </div>
          </div>
          {images.length > 1 && (
            <div className="flex gap-4 overflow-x-auto pb-2">
              {images.map(img => (
                <button 
                  key={img.id} 
                  onClick={() => setSelectedImage(img.imageUrl)}
                  className={`relative flex-shrink-0 w-24 aspect-[3/4] overflow-hidden border-2 transition-colors ${activeImage === img.imageUrl ? 'border-primary' : 'border-transparent'}`}
                >
                  <img src={img.imageUrl} alt={img.altText || ''} className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Details */}
        <div className="flex flex-col pt-4">
          <div className="mb-10 border-b pb-8">
            <span className="text-secondary font-bold tracking-[0.2em] uppercase text-xs mb-3 block">{product.categoryName}</span>
            <h1 className="text-4xl md:text-5xl font-bold font-serif mb-6 leading-tight">{product.name}</h1>
            <div className="flex items-end gap-4 mb-6">
              <span className="text-3xl font-bold text-primary">{formatCurrency(displayPrice)}</span>
              {(product.salePrice && !selectedVariant?.priceOverride) && (
                <span className="text-lg text-muted-foreground line-through mb-1">{formatCurrency(product.price)}</span>
              )}
            </div>
            {product.description && (
              <p className="text-muted-foreground text-lg leading-relaxed whitespace-pre-wrap">{product.description}</p>
            )}
          </div>

          <div className="space-y-10 flex-1">
            {colors.length > 0 && (
              <div>
                <div className="flex justify-between items-center mb-3">
                  <h3 className="font-bold tracking-widest uppercase text-xs">Color</h3>
                  <span className="text-xs text-muted-foreground">{selectedColor || 'Select a color'}</span>
                </div>
                <div className="flex flex-wrap gap-3">
                  {colors.map(color => (
                    <button
                      key={color}
                      onClick={() => setSelectedColor(color)}
                      className={`h-12 px-6 border text-sm font-bold uppercase tracking-wider transition-all rounded-none ${
                        selectedColor === color 
                          ? 'border-primary bg-primary text-primary-foreground' 
                          : 'border-slate-300 bg-white hover:border-primary hover:text-primary text-slate-600'
                      }`}
                    >
                      {color}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {sizes.length > 0 && (
              <div>
                <div className="flex justify-between items-center mb-3">
                  <h3 className="font-bold tracking-widest uppercase text-xs">Size</h3>
                  <span className="text-xs text-muted-foreground">{selectedSize || 'Select a size'}</span>
                </div>
                <div className="flex flex-wrap gap-3">
                  {sizes.map(size => (
                    <button
                      key={size}
                      onClick={() => setSelectedSize(size)}
                      className={`h-12 min-w-[3.5rem] px-4 border text-sm font-bold uppercase tracking-wider transition-all rounded-none ${
                        selectedSize === size 
                          ? 'border-primary bg-primary text-primary-foreground' 
                          : 'border-slate-300 bg-white hover:border-primary hover:text-primary text-slate-600'
                      }`}
                    >
                      {size}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="pt-2">
              <h3 className="font-bold tracking-widest uppercase text-xs mb-3">Quantity</h3>
              <div className="flex items-center gap-6">
                <div className="flex items-center border border-slate-300 h-14 w-40 bg-white">
                  <button 
                    onClick={() => setQuantity(q => Math.max(1, q - 1))}
                    className="flex-1 h-full flex items-center justify-center text-slate-500 hover:text-primary hover:bg-slate-50 transition-colors"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="flex-1 text-center font-bold text-lg font-mono">{quantity}</span>
                  <button 
                    onClick={() => setQuantity(q => q + 1)}
                    className="flex-1 h-full flex items-center justify-center text-slate-500 hover:text-primary hover:bg-slate-50 transition-colors"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
                
                {selectedVariant && (
                  <span className={`text-sm font-bold tracking-widest uppercase ${selectedVariant.stock > 0 ? 'text-secondary' : 'text-destructive'}`}>
                    {selectedVariant.stock > 0 ? `${selectedVariant.stock} in stock` : 'Out of stock'}
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-4 pt-6">
              <Button 
                size="lg" 
                variant="outline"
                className="flex-1 h-14 rounded-none border-primary text-primary hover:bg-primary hover:text-primary-foreground uppercase tracking-widest font-bold text-sm"
                onClick={handleAddToCart}
                disabled={selectedVariant?.stock === 0}
              >
                <ShoppingBag className="mr-3 h-5 w-5" />
                Add to Cart
              </Button>
              <Button 
                size="lg" 
                className="flex-1 h-14 rounded-none bg-secondary text-secondary-foreground hover:bg-secondary/90 uppercase tracking-widest font-bold text-sm shadow-none"
                onClick={handleBuyNow}
                disabled={selectedVariant?.stock === 0}
              >
                Buy It Now
              </Button>
            </div>
            
            <div className="pt-8 text-sm text-muted-foreground flex flex-col gap-3 font-medium">
              <p>SKU: <span className="text-primary font-mono">{selectedVariant?.sku || product.sku || 'N/A'}</span></p>
              <p>Free delivery in Damongo on orders over ₵500. Standard shipping 2-4 business days.</p>
            </div>
          </div>
        </div>
      </div>

      {/* Related Products */}
      {relatedProducts && relatedProducts.length > 0 && (
        <section className="border-t pt-20 mt-12">
          <div className="text-center mb-16">
            <span className="text-secondary font-bold tracking-[0.2em] uppercase text-xs mb-3 block">Recommendations</span>
            <h2 className="text-4xl font-bold font-serif mb-4">Complete The Look</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
            {relatedProducts.slice(0, 4).map(prod => (
              <ProductCard key={prod.id} product={prod} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
