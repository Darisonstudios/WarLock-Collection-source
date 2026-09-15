import { useAdminGetSettings, getAdminGetSettingsQueryKey, useAdminUpdateSettings } from '@workspace/api-client-react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';

const formSchema = z.object({
  storeName: z.string().min(2, 'Required'),
  location: z.string().min(2, 'Required'),
  email: z.string().email(),
  phone: z.string().min(9),
  socialFacebook: z.string().optional(),
  socialInstagram: z.string().optional(),
  socialTwitter: z.string().optional(),
  deliveryFee: z.coerce.number().min(0)
});

export default function SettingsPage() {
  const queryClient = useQueryClient();
  const { data: settings, isLoading } = useAdminGetSettings({
    query: { queryKey: getAdminGetSettingsQueryKey() }
  });
  const updateSettings = useAdminUpdateSettings();

  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema)
  });

  useEffect(() => {
    if (settings) {
      reset({
        storeName: settings.storeName,
        location: settings.location,
        email: settings.email,
        phone: settings.phone,
        socialFacebook: settings.socialFacebook || '',
        socialInstagram: settings.socialInstagram || '',
        socialTwitter: settings.socialTwitter || '',
        deliveryFee: settings.deliveryFee || 0
      });
    }
  }, [settings, reset]);

  const onSubmit = (data: z.infer<typeof formSchema>) => {
    updateSettings.mutate({ data }, {
      onSuccess: () => {
        toast.success('Settings updated successfully');
        queryClient.invalidateQueries({ queryKey: getAdminGetSettingsQueryKey() });
      }
    });
  };

  if (isLoading) return <div className="flex h-64 items-center justify-center"><Loader2 className="w-8 h-8 animate-spin text-slate-400" /></div>;

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-3xl font-bold font-serif text-slate-900 mb-2">Store Settings</h1>
        <p className="text-slate-500">Manage global configuration for your store.</p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-8 bg-white border border-slate-200 p-8 rounded-md shadow-sm">
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-2 md:col-span-2 border-b border-slate-200 pb-4 mb-2">
            <h3 className="text-lg font-bold font-serif">General Information</h3>
          </div>

          <div className="space-y-2">
            <Label htmlFor="storeName" className="font-bold text-xs uppercase tracking-wider text-slate-700">Store Name</Label>
            <Input id="storeName" {...register('storeName')} className="rounded-none border-slate-300 h-10" />
          </div>
          
          <div className="space-y-2">
            <Label htmlFor="location" className="font-bold text-xs uppercase tracking-wider text-slate-700">Location</Label>
            <Input id="location" {...register('location')} className="rounded-none border-slate-300 h-10" />
          </div>
          
          <div className="space-y-2">
            <Label htmlFor="email" className="font-bold text-xs uppercase tracking-wider text-slate-700">Contact Email</Label>
            <Input id="email" type="email" {...register('email')} className="rounded-none border-slate-300 h-10" />
          </div>
          
          <div className="space-y-2">
            <Label htmlFor="phone" className="font-bold text-xs uppercase tracking-wider text-slate-700">Contact Phone</Label>
            <Input id="phone" {...register('phone')} className="rounded-none border-slate-300 h-10" />
          </div>

          <div className="space-y-2 md:col-span-2 border-b border-slate-200 pb-4 mt-6 mb-2">
            <h3 className="text-lg font-bold font-serif">Delivery Settings</h3>
          </div>

          <div className="space-y-2 md:col-span-2">
            <Label htmlFor="deliveryFee" className="font-bold text-xs uppercase tracking-wider text-slate-700">Flat Delivery Fee (₵)</Label>
            <Input id="deliveryFee" type="number" step="0.01" {...register('deliveryFee')} className="rounded-none border-slate-300 h-10 max-w-xs" />
            <p className="text-xs text-slate-500 mt-1">Applied to all orders at checkout across Ghana.</p>
          </div>
        </div>

        <div className="pt-8 border-t border-slate-200 flex justify-end">
          <Button 
            type="submit" 
            disabled={isSubmitting}
            className="bg-amber-600 hover:bg-amber-700 text-white rounded-none uppercase tracking-widest font-bold px-8 h-12"
          >
            {isSubmitting ? <Loader2 className="w-5 h-5 animate-spin mr-2" /> : null}
            Save Settings
          </Button>
        </div>
      </form>
    </div>
  );
}
