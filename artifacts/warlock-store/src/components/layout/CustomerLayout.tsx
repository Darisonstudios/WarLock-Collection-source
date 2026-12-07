import { Link } from 'wouter';
import { useGetCart, getGetCartQueryKey } from '@workspace/api-client-react';
import { ShoppingBag, Menu, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

export default function CustomerLayout({ children }: { children: React.ReactNode }) {
  const { data: cart } = useGetCart({ query: { queryKey: getGetCartQueryKey() } });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const cartItemCount = cart?.items?.reduce((acc, item) => acc + item.quantity, 0) || 0;

  return (
    <div className="flex min-h-[100dvh] flex-col bg-background text-foreground">
      <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="container mx-auto flex h-16 items-center justify-between px-4 md:px-6">
          <Link href="/" className="flex items-center gap-2">
            <img src="/logo.png" alt="Warlock Collection" className="h-9 w-9 object-contain" />
            <span className="font-bold tracking-tighter text-primary font-serif text-[20px]">WARLOCK COLLECTION</span>
          </Link>
          
          {/* Desktop Nav */}
          <nav className="hidden md:flex gap-8">
            <Link href="/" className="text-sm font-medium hover:text-secondary transition-colors uppercase tracking-widest">Home</Link>
            <Link href="/collections" className="text-sm font-medium hover:text-secondary transition-colors uppercase tracking-widest">Shop</Link>
            <Link href="/about" className="text-sm font-medium hover:text-secondary transition-colors uppercase tracking-widest">About</Link>
            <Link href="/contact" className="text-sm font-medium hover:text-secondary transition-colors uppercase tracking-widest">Contact</Link>
          </nav>

          <div className="flex items-center gap-4">
            <Link href="/cart" className="relative p-2 hover:bg-muted rounded-full transition-colors text-primary hover:text-secondary">
              <ShoppingBag className="h-5 w-5" />
              {cartItemCount > 0 && (
                <Badge className="absolute -top-1 -right-1 h-5 w-5 flex items-center justify-center rounded-full p-0 text-[10px] bg-secondary text-secondary-foreground border-none">
                  {cartItemCount}
                </Badge>
              )}
            </Link>
            <Button variant="ghost" size="icon" className="md:hidden" onClick={() => setMobileMenuOpen(!mobileMenuOpen)}>
              {mobileMenuOpen ? <X /> : <Menu />}
            </Button>
          </div>
        </div>
      </header>
      {mobileMenuOpen && (
        <div className="md:hidden border-b bg-background px-4 py-4 space-y-4">
          <Link href="/" onClick={() => setMobileMenuOpen(false)} className="block text-sm font-medium">Home</Link>
          <Link href="/collections" onClick={() => setMobileMenuOpen(false)} className="block text-sm font-medium">Shop</Link>
          <Link href="/about" onClick={() => setMobileMenuOpen(false)} className="block text-sm font-medium">About</Link>
          <Link href="/contact" onClick={() => setMobileMenuOpen(false)} className="block text-sm font-medium">Contact</Link>
        </div>
      )}
      <main className="flex-1">{children}</main>
      <footer className="bg-primary text-primary-foreground">
        <div className="container mx-auto px-4 py-16 md:px-6">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-12">
            <div className="md:col-span-4">
              <h3 className="text-2xl font-bold mb-6 font-serif tracking-tighter">WARLOCK COLLECTION</h3>
              <p className="text-sm text-primary-foreground/80 leading-relaxed mb-6">
                Premium men's fashion and footwear. Delivering city-cool aesthetics with uncompromising quality.
              </p>
            </div>
            <div className="md:col-span-2 md:col-start-7">
              <h4 className="font-semibold mb-6 text-secondary tracking-widest text-sm uppercase">Quick Links</h4>
              <div className="flex flex-col gap-3 text-sm text-primary-foreground/80">
                <Link href="/collections" className="hover:text-secondary transition-colors">Shop</Link>
                <Link href="/about" className="hover:text-secondary transition-colors">About Us</Link>
                <Link href="/contact" className="hover:text-secondary transition-colors">Contact</Link>
              </div>
            </div>
            <div className="md:col-span-4">
              <h4 className="font-semibold mb-6 text-secondary tracking-widest text-sm uppercase">Visit Us</h4>
              <p className="text-sm text-primary-foreground/80 leading-relaxed">
                7-7 Junction, Damongo<br/>
                Savannah Region, Ghana<br/><br/>
                Mon - Sat: 9:00 AM - 8:00 PM<br/>
                Sun: Closed
              </p>
            </div>
          </div>
          <div className="mt-16 pt-8 border-t border-primary-foreground/10 text-center text-sm text-primary-foreground/40 font-medium">
            <span className="font-bold">&copy; 2026 WarLock Collection.</span>{' '}
            <span>Developed by Darison Studios | Software &amp; Technology</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
