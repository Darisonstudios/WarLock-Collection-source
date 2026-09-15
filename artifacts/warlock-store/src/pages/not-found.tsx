import { Link } from "wouter";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[70vh] px-4 text-center">
      <div className="w-24 h-24 bg-slate-100 rounded-full flex items-center justify-center mb-8 mx-auto">
        <span className="text-4xl font-serif font-bold text-slate-400">?</span>
      </div>
      <h1 className="text-6xl md:text-8xl font-bold font-serif mb-6 text-slate-900">404</h1>
      <h2 className="text-2xl md:text-3xl font-bold mb-6">Page Not Found</h2>
      <p className="text-muted-foreground mb-10 text-lg max-w-md mx-auto leading-relaxed">
        The page you are looking for might have been removed, had its name changed, or is temporarily unavailable.
      </p>
      <Link href="/">
        <Button size="lg" className="rounded-none uppercase tracking-widest font-bold px-12 h-14 bg-primary text-primary-foreground hover:bg-primary/90">
          Return to Homepage
        </Button>
      </Link>
    </div>
  );
}
