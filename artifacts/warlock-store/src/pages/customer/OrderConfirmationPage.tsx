import {
  getGetOrderQueryKey,
  getVerifyPaymentQueryKey,
  useGetOrder,
  useVerifyPayment,
} from '@workspace/api-client-react';
import { useLocation, Link } from 'wouter';
import { Button } from '@/components/ui/button';
import { formatCurrency, formatDate } from '@/lib/utils';
import { CheckCircle2, Loader2, Package, MapPin } from 'lucide-react';
import { useEffect, useState } from 'react';

export default function OrderConfirmationPage() {
  const [location] = useLocation();
  const searchParams = new URLSearchParams(window.location.search);
  const reference = searchParams.get('reference');
  const orderNumberParam = searchParams.get('orderNumber');

  const [verifiedOrderNumber, setVerifiedOrderNumber] = useState<string | null>(orderNumberParam);

  const verifyPayment = useVerifyPayment(reference || '', {
    query: {
      queryKey: getVerifyPaymentQueryKey(reference || ''),
      enabled: !!reference,
      retry: false,
    }
  });

  useEffect(() => {
    if (verifyPayment.data?.order?.orderNumber) {
      setVerifiedOrderNumber(verifyPayment.data.order.orderNumber);
    }
  }, [verifyPayment.data]);

  const { data: order, isLoading: isOrderLoading, isError: isOrderError } = useGetOrder(verifiedOrderNumber || '', {
    query: {
      queryKey: getGetOrderQueryKey(verifiedOrderNumber || ''),
      enabled: !!verifiedOrderNumber,
    }
  });

  const isLoading = (!!reference && verifyPayment.isLoading) || isOrderLoading;
  const hasError = (!!reference && verifyPayment.isError) || (!reference && !verifiedOrderNumber) || isOrderError;
  const isPaid = order?.paymentStatus === 'paid';

  if (isLoading) {
    return (
      <div className="flex flex-col h-[60vh] items-center justify-center gap-6">
        <Loader2 className="h-12 w-12 animate-spin text-primary" />
        <p className="font-bold tracking-widest uppercase text-sm text-muted-foreground">Verifying your payment...</p>
      </div>
    );
  }

  if (hasError || !order) {
    return (
      <div className="container mx-auto px-4 py-24 text-center">
        <div className="w-20 h-20 bg-destructive/10 text-destructive rounded-full flex items-center justify-center mx-auto mb-8">
          <span className="text-3xl font-bold">!</span>
        </div>
        <h2 className="text-4xl font-bold mb-6 font-serif">Order Not Found</h2>
        <p className="text-muted-foreground mb-10 text-lg">We couldn't verify your order. If you've been charged, please contact us.</p>
        <Link href="/contact">
          <Button className="rounded-none uppercase tracking-widest font-bold h-14 px-10">Contact Support</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 md:px-6 py-16 lg:py-24 max-w-4xl">
      <div className="bg-white border border-slate-200 p-8 md:p-12 text-center mb-12 shadow-sm">
        <div className={`w-24 h-24 ${isPaid ? 'bg-green-50 text-green-600' : 'bg-amber-50 text-amber-600'} rounded-full flex items-center justify-center mx-auto mb-8`}>
          {isPaid ? <CheckCircle2 className="w-12 h-12" /> : <span className="text-3xl font-bold">!</span>}
        </div>
        <h1 className="text-4xl md:text-5xl font-bold font-serif mb-6 text-slate-900">
          {isPaid ? 'Thank You For Your Order' : 'Payment Not Confirmed'}
        </h1>
        <p className="text-lg text-slate-600 mb-8 max-w-2xl mx-auto">
          {isPaid
            ? 'Your payment was verified and your order is now being processed.'
            : "We haven't confirmed payment for this order yet. If you've already paid, please contact us."}
        </p>
        <div className="inline-block bg-slate-100 px-6 py-3 rounded-sm border border-slate-200">
          <p className="text-sm font-bold tracking-widest uppercase text-slate-500 mb-1">Order Number</p>
          <p className="text-2xl font-bold font-mono text-primary tracking-wider">{order.orderNumber}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-12">
        <div>
          <h3 className="text-xl font-bold font-serif mb-6 flex items-center gap-3 border-b border-slate-200 pb-3">
            <Package className="w-5 h-5 text-secondary" /> Order Items
          </h3>
          <div className="space-y-6">
            {order.items?.map((item) => (
              <div key={item.id} className="flex justify-between items-center py-2 border-b border-slate-100">
                <div className="flex-1 pr-4">
                  <p className="font-bold font-serif text-lg leading-tight mb-1">{item.productNameSnapshot}</p>
                  <div className="text-sm text-muted-foreground flex gap-4">
                    {item.variantSnapshot && <span>{item.variantSnapshot}</span>}
                    <span>Qty: {item.quantity}</span>
                  </div>
                </div>
                <div className="font-bold text-primary text-lg">
                  {formatCurrency(item.totalPrice)}
                </div>
              </div>
            ))}
          </div>
          
          <div className="mt-8 space-y-3 bg-slate-50 p-6 border border-slate-200">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span className="font-bold text-slate-900">{formatCurrency(order.subtotal)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Delivery Fee</span>
              <span className="font-bold text-slate-900">{formatCurrency(order.deliveryFee)}</span>
            </div>
            <div className="flex justify-between pt-4 border-t border-slate-200 mt-4">
              <span className="font-bold text-lg">Total</span>
              <span className="font-bold text-2xl text-primary">{formatCurrency(order.total)}</span>
            </div>
          </div>
        </div>

        <div>
          <h3 className="text-xl font-bold font-serif mb-6 flex items-center gap-3 border-b border-slate-200 pb-3">
            <MapPin className="w-5 h-5 text-secondary" /> Delivery Information
          </h3>
          <div className="bg-slate-50 p-6 border border-slate-200 space-y-6">
            <div>
              <p className="text-xs font-bold tracking-widest uppercase text-slate-500 mb-2">Customer</p>
              <p className="font-medium text-lg">{order.customerName}</p>
              <p className="text-slate-600">{order.customerPhone}</p>
            </div>
            
            <div>
              <p className="text-xs font-bold tracking-widest uppercase text-slate-500 mb-2">Address</p>
              <p className="text-slate-600 leading-relaxed">
                {order.deliveryAddress}<br />
                {order.deliveryCity}, {order.deliveryRegion}
              </p>
            </div>
            
            {order.deliveryInstructions && (
              <div>
                <p className="text-xs font-bold tracking-widest uppercase text-slate-500 mb-2">Instructions</p>
                <p className="text-slate-600 italic">"{order.deliveryInstructions}"</p>
              </div>
            )}
            
            <div className="pt-4 border-t border-slate-200 flex justify-between items-center">
              <div>
                <p className="text-xs font-bold tracking-widest uppercase text-slate-500 mb-1">Status</p>
                <p className="font-bold text-primary capitalize">{order.orderStatus.replace('_', ' ')}</p>
              </div>
              <div className="text-right">
                <p className="text-xs font-bold tracking-widest uppercase text-slate-500 mb-1">Date</p>
                <p className="font-medium">{formatDate(order.createdAt)}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
      
      <div className="mt-16 text-center">
        <Link href="/collections">
          <Button size="lg" variant="outline" className="rounded-none uppercase tracking-widest font-bold px-12 h-14 border-primary text-primary hover:bg-primary hover:text-primary-foreground">
            Continue Shopping
          </Button>
        </Link>
      </div>
    </div>
  );
}
