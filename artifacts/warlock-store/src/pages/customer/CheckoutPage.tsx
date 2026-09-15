import { useGetCart, getGetCartQueryKey, useInitializeCheckout } from '@workspace/api-client-react';
import { useLocation, Link } from 'wouter';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { formatCurrency } from '@/lib/utils';
import { toast } from 'sonner';
import { Loader2, ShieldCheck, Lock } from 'lucide-react';

const formSchema = z.object({
  customerName: z.string().min(2, 'Name is required'),
  customerEmail: z.string().email('Valid email is required'),
  customerPhone: z.string().min(9, 'Valid phone number is required'),
  deliveryRegion: z.string().min(2, 'Region is required'),
  deliveryCity: z.string().min(2, 'City is required'),
  deliveryAddress: z.string().min(5, 'Delivery address is required'),
  deliveryInstructions: z.string().optional(),
});

export default function CheckoutPage() {
  const [, setLocation] = useLocation();
  const { data: cart, isLoading: isCartLoading } = useGetCart({ query: { queryKey: getGetCartQueryKey() } });
  const initCheckout = useInitializeCheckout();
  
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema)
  });

  const onSubmit = (data: z.infer<typeof formSchema>) => {
    if (!cart || cart.items.length === 0) {
      toast.error('Your cart is empty');
      return;
    }

    initCheckout.mutate({
      data: {
        customerName: data.customerName,
        customerEmail: data.customerEmail,
        customerPhone: data.customerPhone,
        delivery: {
          region: data.deliveryRegion,
          city: data.deliveryCity,
          address: data.deliveryAddress,
          instructions: data.deliveryInstructions || undefined
        }
      }
    }, {
      onSuccess: (res) => {
        window.location.href = res.authorizationUrl;
      },
      onError: () => {
        toast.error('Failed to initialize checkout. Please try again.');
      }
    });
  };

  if (isCartLoading) return <div className="flex h-[60vh] items-center justify-center font-bold tracking-widest uppercase text-sm">Loading checkout...</div>;
  if (!cart || cart.items.length === 0) {
    return (
      <div className="container mx-auto px-4 py-24 text-center">
        <h2 className="text-4xl font-bold mb-6 font-serif">Your Cart is Empty</h2>
        <p className="text-muted-foreground mb-10 text-lg">Add some items before checking out.</p>
        <Link href="/collections">
          <Button className="rounded-none uppercase tracking-widest font-bold h-14 px-10">Return to Shop</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 md:px-6 py-12 lg:py-20">
      <div className="mb-12 border-b border-slate-200 pb-8">
        <h1 className="text-4xl md:text-5xl font-bold font-serif mb-4">Checkout</h1>
        <p className="text-muted-foreground text-lg flex items-center gap-2">
          <Lock className="w-4 h-4" /> Secure payment powered by Paystack
        </p>
      </div>

      <div className="flex flex-col lg:flex-row gap-16 items-start">
        <div className="flex-1 w-full">
          <form id="checkout-form" onSubmit={handleSubmit(onSubmit)} className="space-y-10">
            <div>
              <h2 className="text-2xl font-bold font-serif mb-6">Contact Information</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <Label htmlFor="customerName" className="font-bold uppercase tracking-wider text-xs">Full Name</Label>
                  <Input id="customerName" {...register('customerName')} className="rounded-none h-12 border-slate-300" />
                  {errors.customerName && <p className="text-xs text-destructive">{errors.customerName.message}</p>}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="customerEmail" className="font-bold uppercase tracking-wider text-xs">Email Address</Label>
                  <Input id="customerEmail" type="email" {...register('customerEmail')} className="rounded-none h-12 border-slate-300" />
                  {errors.customerEmail && <p className="text-xs text-destructive">{errors.customerEmail.message}</p>}
                </div>
                <div className="space-y-2 md:col-span-2">
                  <Label htmlFor="customerPhone" className="font-bold uppercase tracking-wider text-xs">Phone Number (e.g., 024XXXXXXX)</Label>
                  <Input id="customerPhone" type="tel" {...register('customerPhone')} className="rounded-none h-12 border-slate-300" />
                  {errors.customerPhone && <p className="text-xs text-destructive">{errors.customerPhone.message}</p>}
                </div>
              </div>
            </div>

            <div className="border-t border-slate-200 pt-10">
              <h2 className="text-2xl font-bold font-serif mb-6">Delivery Details</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <Label htmlFor="deliveryRegion" className="font-bold uppercase tracking-wider text-xs">Region</Label>
                  <Input id="deliveryRegion" {...register('deliveryRegion')} className="rounded-none h-12 border-slate-300" />
                  {errors.deliveryRegion && <p className="text-xs text-destructive">{errors.deliveryRegion.message}</p>}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="deliveryCity" className="font-bold uppercase tracking-wider text-xs">City / Town</Label>
                  <Input id="deliveryCity" {...register('deliveryCity')} className="rounded-none h-12 border-slate-300" />
                  {errors.deliveryCity && <p className="text-xs text-destructive">{errors.deliveryCity.message}</p>}
                </div>
                <div className="space-y-2 md:col-span-2">
                  <Label htmlFor="deliveryAddress" className="font-bold uppercase tracking-wider text-xs">Street Address / Landmark</Label>
                  <Textarea id="deliveryAddress" {...register('deliveryAddress')} className="rounded-none min-h-[100px] border-slate-300" />
                  {errors.deliveryAddress && <p className="text-xs text-destructive">{errors.deliveryAddress.message}</p>}
                </div>
                <div className="space-y-2 md:col-span-2">
                  <Label htmlFor="deliveryInstructions" className="font-bold uppercase tracking-wider text-xs">Delivery Instructions (Optional)</Label>
                  <Textarea id="deliveryInstructions" {...register('deliveryInstructions')} placeholder="Any specific details for the rider..." className="rounded-none min-h-[80px] border-slate-300" />
                </div>
              </div>
            </div>
          </form>
        </div>

        <div className="w-full lg:w-[450px] bg-slate-50 p-8 border border-slate-200 sticky top-24">
          <h3 className="text-2xl font-bold font-serif mb-6 border-b border-slate-200 pb-4">Your Order</h3>
          
          <div className="space-y-6 mb-8 max-h-[40vh] overflow-y-auto pr-2">
            {cart.items.map(item => (
              <div key={item.itemId} className="flex gap-4">
                <div className="w-16 aspect-[3/4] bg-slate-200 flex-shrink-0 relative">
                  {item.image && <img src={item.image} alt={item.productName} className="w-full h-full object-cover" />}
                  <div className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-primary text-primary-foreground text-xs flex items-center justify-center font-bold">
                    {item.quantity}
                  </div>
                </div>
                <div className="flex-1 flex flex-col justify-center">
                  <h4 className="font-bold text-sm leading-tight mb-1 font-serif line-clamp-2">{item.productName}</h4>
                  <div className="text-xs text-muted-foreground mb-1">
                    {item.color && <span>{item.color}</span>}
                    {item.color && item.size && <span> / </span>}
                    {item.size && <span>{item.size}</span>}
                  </div>
                  <div className="font-bold text-primary">{formatCurrency(item.totalPrice)}</div>
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-4 mb-8 pt-6 border-t border-slate-200 text-lg">
            <div className="flex justify-between">
              <span className="text-muted-foreground font-medium">Subtotal</span>
              <span className="font-bold">{formatCurrency(cart.subtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground font-medium">Delivery</span>
              <span className="font-bold">{cart.deliveryFee === 0 ? 'Free' : formatCurrency(cart.deliveryFee)}</span>
            </div>
          </div>
          
          <div className="border-t border-slate-200 pt-6 mb-10">
            <div className="flex justify-between items-end mb-4">
              <span className="text-xl font-bold font-serif">Total</span>
              <span className="text-3xl font-bold text-primary">{formatCurrency(cart.total)}</span>
            </div>
            <p className="text-xs text-muted-foreground text-right">Includes all taxes</p>
          </div>

          <Button 
            type="submit" 
            form="checkout-form"
            disabled={isSubmitting}
            className="w-full h-16 rounded-none bg-primary hover:bg-primary/90 text-primary-foreground text-sm uppercase tracking-widest font-bold flex items-center justify-center gap-3"
          >
            {isSubmitting ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <>Pay {formatCurrency(cart.total)}</>
            )}
          </Button>

          <div className="mt-6 flex items-center justify-center gap-2 text-xs text-muted-foreground font-medium uppercase tracking-wider">
            <ShieldCheck className="w-4 h-4 text-green-600" />
            Secure Encrypted Checkout
          </div>
        </div>
      </div>
    </div>
  );
}
