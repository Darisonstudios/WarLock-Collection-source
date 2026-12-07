import { useAdminLogin, getAdminGetMeQueryKey } from '@workspace/api-client-react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { useLocation } from 'wouter';
import { Eye, EyeOff, Loader2, Shield } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

const formSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

export default function LoginPage() {
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const login = useAdminLogin();
  const [showPassword, setShowPassword] = useState(false);
  
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema)
  });

  const onSubmit = (data: z.infer<typeof formSchema>) => {
    login.mutate({ data }, {
      onSuccess: () => {
        toast.success('Login successful');
        queryClient.invalidateQueries({ queryKey: getAdminGetMeQueryKey() });
        setLocation('/admin/dashboard');
      },
      onError: () => {
        toast.error('Invalid credentials. Please try again.');
      }
    });
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
      <div className="w-full max-w-md bg-white border border-slate-200 shadow-xl overflow-hidden">
        <div className="bg-slate-900 px-8 py-10 text-center relative overflow-hidden">
          <div className="absolute inset-0 opacity-10 bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] mix-blend-overlay"></div>
          <div className="relative z-10">
            <Shield className="w-12 h-12 text-secondary mx-auto mb-4" />
            <h1 className="text-2xl font-bold font-serif text-white tracking-wider mb-2">WARLOCK ADMIN</h1>
            <p className="text-slate-400 text-sm">Secure access for authorized personnel only.</p>
          </div>
        </div>
        
        <div className="p-8">
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor="email" className="font-bold uppercase tracking-wider text-xs text-slate-700">Email Address</Label>
              <Input 
                id="email" 
                type="email" 
                {...register('email')} 
                className="h-12 rounded-none border-slate-300 focus-visible:ring-slate-900 focus-visible:border-slate-900" 
                placeholder="admin@warlock.com"
              />
              {errors.email && <p className="text-xs text-destructive font-medium">{errors.email.message}</p>}
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="password" className="font-bold uppercase tracking-wider text-xs text-slate-700">Password</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  {...register('password')}
                  className="h-12 rounded-none border-slate-300 pr-12 focus-visible:ring-slate-900 focus-visible:border-slate-900"
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  aria-controls="password"
                  onClick={() => setShowPassword((visible) => !visible)}
                  className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-500 hover:text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-slate-900"
                >
                  {showPassword ? <EyeOff aria-hidden="true" className="h-5 w-5" /> : <Eye aria-hidden="true" className="h-5 w-5" />}
                </button>
              </div>
              {errors.password && <p className="text-xs text-destructive font-medium">{errors.password.message}</p>}
            </div>
            
            <Button 
              type="submit" 
              disabled={isSubmitting}
              className="w-full h-12 rounded-none bg-secondary hover:bg-amber-600 text-white font-bold tracking-widest uppercase transition-colors"
            >
              {isSubmitting ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Sign In to Dashboard'}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
