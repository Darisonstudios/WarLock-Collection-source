import { useGetCart, getGetCartQueryKey, useUpdateCartItem, useRemoveCartItem } from '@workspace/api-client-react';
import { Link, useLocation } from 'wouter';
import { Button } from '@/components/ui/button';
import { Trash2, Minus, Plus, ArrowRight } from 'lucide-react';
import { formatCurrency } from '@/lib/utils';
import { useQueryClient } from '@tanstack/react-query';

export default function CartPage() {
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const { data: cart, isLoading } = useGetCart({ query: { queryKey: getGetCartQueryKey() } });
  
  const updateItem = useUpdateCartItem();
  const removeItem = useRemoveCartItem();

  const handleUpdateQuantity = (itemId: string, newQuantity: number) => {
    if (newQuantity < 1) return;
    updateItem.mutate({ itemId, data: { quantity: newQuantity } }, {
      onSuccess: () => queryClient.invalidateQueries({ queryKey: getGetCartQueryKey() })
    });
  };

  const handleRemove = (itemId: string) => {
    removeItem.mutate({ itemId }, {
      onSuccess: () => queryClient.invalidateQueries({ queryKey: getGetCartQueryKey() })
    });
  };

  if (isLoading) return <div className="flex h-[60vh] items-center justify-center font-bold tracking-widest uppercase text-sm">Loading cart...</div>;

  const isEmpty = !cart || cart.items.length === 0;

  return (
    <div className="container mx-auto px-4 md:px-6 py-16 lg:py-24">
      <h1 className="text-4xl md:text-6xl font-bold font-serif mb-16 text-center">Your Cart</h1>
      
      {isEmpty ? (
        <div className="text-center py-24 bg-slate-50 border border-slate-200">
          <p className="text-xl text-muted-foreground mb-10 font-serif">Your cart is currently empty.</p>
          <Link href="/collections">
            <Button size="lg" className="rounded-none uppercase tracking-widest font-bold px-12 h-14 bg-primary text-primary-foreground">
              Continue Shopping
            </Button>
          </Link>
        </div>
      ) : (
        <div className="flex flex-col lg:flex-row gap-16 items-start">
          <div className="flex-1 w-full space-y-0">
            <div className="hidden md:grid grid-cols-12 gap-4 pb-6 border-b-2 border-primary text-xs font-bold tracking-[0.2em] uppercase text-primary">
              <div className="col-span-6">Product</div>
              <div className="col-span-3 text-center">Quantity</div>
              <div className="col-span-2 text-right">Total</div>
              <div className="col-span-1"></div>
            </div>
            
            {cart.items.map(item => (
              <div key={item.itemId} className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center py-8 border-b border-slate-200">
                <div className="col-span-1 md:col-span-6 flex gap-6">
                  <Link href={`/product/${item.productSlug}`} className="w-28 aspect-[3/4] bg-slate-100 flex-shrink-0 block overflow-hidden">
                    {item.image && <img src={item.image} alt={item.productName} className="w-full h-full object-cover hover:scale-105 transition-transform duration-500" />}
                  </Link>
                  <div className="flex flex-col justify-center py-2">
                    <Link href={`/product/${item.productSlug}`} className="font-bold font-serif text-xl hover:text-secondary transition-colors mb-2">
                      {item.productName}
                    </Link>
                    <div className="text-sm font-medium text-muted-foreground flex flex-col gap-1">
                      {item.color && <span>Color: {item.color}</span>}
                      {item.size && <span>Size: {item.size}</span>}
                    </div>
                    <div className="text-primary font-bold mt-4 md:hidden text-lg">
                      {formatCurrency(item.unitPrice)}
                    </div>
                  </div>
                </div>
                
                <div className="col-span-1 md:col-span-3 flex md:justify-center items-center">
                  <div className="flex items-center border border-slate-300 h-12 w-32 bg-white">
                    <button 
                      onClick={() => handleUpdateQuantity(item.itemId, item.quantity - 1)}
                      className="flex-1 h-full flex items-center justify-center text-slate-500 hover:text-primary hover:bg-slate-50 transition-colors"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="flex-1 text-center font-bold text-sm font-mono">{item.quantity}</span>
                    <button 
                      onClick={() => handleUpdateQuantity(item.itemId, item.quantity + 1)}
                      className="flex-1 h-full flex items-center justify-center text-slate-500 hover:text-primary hover:bg-slate-50 transition-colors"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                </div>
                
                <div className="hidden md:block col-span-2 text-right font-bold text-xl">
                  {formatCurrency(item.totalPrice)}
                </div>
                
                <div className="hidden md:flex col-span-1 justify-end">
                  <button onClick={() => handleRemove(item.itemId)} className="text-slate-300 hover:text-destructive transition-colors p-2">
                    <Trash2 className="h-5 w-5" />
                  </button>
                </div>
                
                {/* Mobile actions */}
                <div className="flex md:hidden justify-between items-center w-full mt-4 pt-4 border-t border-slate-100">
                  <button onClick={() => handleRemove(item.itemId)} className="text-xs text-destructive font-bold tracking-widest uppercase">
                    Remove
                  </button>
                  <span className="font-bold text-xl">{formatCurrency(item.totalPrice)}</span>
                </div>
              </div>
            ))}
          </div>
          
          <div className="w-full lg:w-[400px] bg-slate-50 p-8 border border-slate-200">
            <h3 className="text-2xl font-bold font-serif mb-8 border-b border-slate-200 pb-4">Order Summary</h3>
            <div className="space-y-4 mb-8 text-lg">
              <div className="flex justify-between">
                <span className="text-muted-foreground font-medium">Subtotal</span>
                <span className="font-bold">{formatCurrency(cart.subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground font-medium">Delivery</span>
                <span className="font-bold">{cart.deliveryFee === 0 ? 'Calculated at checkout' : formatCurrency(cart.deliveryFee)}</span>
              </div>
            </div>
            <div className="border-t border-slate-200 pt-6 mb-10">
              <div className="flex justify-between items-end">
                <span className="text-xl font-bold font-serif">Total</span>
                <span className="text-3xl font-bold text-primary">{formatCurrency(cart.total)}</span>
              </div>
            </div>
            <Link href="/checkout">
              <Button className="w-full h-16 rounded-none bg-primary hover:bg-primary/90 text-primary-foreground text-sm uppercase tracking-widest font-bold flex items-center justify-center gap-3">
                Proceed to Checkout <ArrowRight className="h-5 w-5" />
              </Button>
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
