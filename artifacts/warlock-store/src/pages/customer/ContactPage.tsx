import { useSubmitContact } from '@workspace/api-client-react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { Mail, MapPin, Phone, Loader2, Send } from 'lucide-react';

const formSchema = z.object({
  name: z.string().min(2, 'Name is required'),
  email: z.string().email('Valid email is required'),
  phone: z.string().optional(),
  subject: z.string().min(2, 'Subject is required'),
  message: z.string().min(10, 'Message must be at least 10 characters'),
});

import { usePageMeta } from '@/hooks/use-page-meta';

export default function ContactPage() {
  usePageMeta(
    'Contact WarLock Collection',
    "Contact WarLock Collection in Damongo, Savannah Region, Ghana for men's clothing and footwear.",
  );
  const submitContact = useSubmitContact();
  
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema)
  });

  const onSubmit = (data: z.infer<typeof formSchema>) => {
    submitContact.mutate({ data }, {
      onSuccess: () => {
        toast.success('Message sent successfully! We will get back to you soon.');
        reset();
      },
      onError: () => {
        toast.error('Failed to send message. Please try again later.');
      }
    });
  };

  return (
    <div className="container mx-auto px-4 md:px-6 py-16 lg:py-24 max-w-6xl">
      <div className="mb-16 text-center max-w-2xl mx-auto">
        <span className="text-secondary font-bold tracking-[0.3em] uppercase text-xs mb-4 block">Get In Touch</span>
        <h1 className="text-4xl md:text-5xl font-bold font-serif mb-6 text-slate-900">Contact Us</h1>
        <p className="text-lg text-slate-600">Have a question about an order, a specific product, or just want to say hi? We're here to help.</p>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-12 lg:gap-20">
        <div className="lg:col-span-2 space-y-10">
          <div className="bg-slate-50 p-8 border border-slate-200">
            <h3 className="text-2xl font-bold font-serif mb-8 text-slate-900 border-b border-slate-200 pb-4">Store Information</h3>
            
            <div className="space-y-8">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 bg-white rounded-full flex items-center justify-center border border-slate-200 flex-shrink-0 text-primary">
                  <MapPin className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-bold tracking-widest uppercase text-xs mb-2 text-slate-900">Location</h4>
                  <p className="text-slate-600 leading-relaxed">
                    7-7 Junction, Damongo<br />
                    Savannah Region<br />
                    Ghana
                  </p>
                </div>
              </div>
              
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 bg-white rounded-full flex items-center justify-center border border-slate-200 flex-shrink-0 text-primary">
                  <Phone className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-bold tracking-widest uppercase text-xs mb-2 text-slate-900">Phone</h4>
                  <p className="text-slate-600 leading-relaxed">+233 54 315 9607</p>
                </div>
              </div>
              
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 bg-white rounded-full flex items-center justify-center border border-slate-200 flex-shrink-0 text-primary">
                  <Mail className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-bold tracking-widest uppercase text-xs mb-2 text-slate-900">Email</h4>
                  <p className="text-slate-600 leading-relaxed">support@warlockcollection.com</p>
                </div>
              </div>
            </div>
            
            <div className="mt-10 pt-8 border-t border-slate-200">
              <h4 className="font-bold tracking-widest uppercase text-xs mb-4 text-slate-900">Business Hours</h4>
              <ul className="space-y-2 text-sm text-slate-600">
                <li className="flex justify-between"><span>Monday - Saturday</span> <span className="font-medium">9:00 AM - 8:00 PM</span></li>
                <li className="flex justify-between"><span>Sunday</span> <span className="font-medium text-destructive">Closed</span></li>
              </ul>
            </div>
          </div>
        </div>

        <div className="lg:col-span-3">
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-8 bg-white border border-slate-200 p-8 md:p-10 shadow-sm">
            <h3 className="text-2xl font-bold font-serif mb-8 text-slate-900 border-b border-slate-200 pb-4">Send a Message</h3>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <Label htmlFor="name" className="font-bold uppercase tracking-wider text-xs">Full Name *</Label>
                <Input id="name" {...register('name')} className="rounded-none h-12 border-slate-300" />
                {errors.name && <p className="text-xs text-destructive font-medium">{errors.name.message}</p>}
              </div>
              <div className="space-y-2">
                <Label htmlFor="email" className="font-bold uppercase tracking-wider text-xs">Email Address *</Label>
                <Input id="email" type="email" {...register('email')} className="rounded-none h-12 border-slate-300" />
                {errors.email && <p className="text-xs text-destructive font-medium">{errors.email.message}</p>}
              </div>
              <div className="space-y-2">
                <Label htmlFor="phone" className="font-bold uppercase tracking-wider text-xs">Phone Number</Label>
                <Input id="phone" type="tel" {...register('phone')} className="rounded-none h-12 border-slate-300" />
                {errors.phone && <p className="text-xs text-destructive font-medium">{errors.phone.message}</p>}
              </div>
              <div className="space-y-2">
                <Label htmlFor="subject" className="font-bold uppercase tracking-wider text-xs">Subject *</Label>
                <Input id="subject" {...register('subject')} className="rounded-none h-12 border-slate-300" />
                {errors.subject && <p className="text-xs text-destructive font-medium">{errors.subject.message}</p>}
              </div>
              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="message" className="font-bold uppercase tracking-wider text-xs">Message *</Label>
                <Textarea id="message" {...register('message')} className="rounded-none min-h-[150px] border-slate-300 resize-y" />
                {errors.message && <p className="text-xs text-destructive font-medium">{errors.message.message}</p>}
              </div>
            </div>

            <Button 
              type="submit" 
              disabled={isSubmitting}
              className="w-full md:w-auto h-14 rounded-none bg-primary hover:bg-primary/90 text-primary-foreground px-10 uppercase tracking-widest font-bold flex items-center justify-center gap-3 ml-auto"
            >
              {isSubmitting ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <>Send Message <Send className="w-4 h-4" /></>
              )}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
