import { Link } from 'wouter';
import { Button } from '@/components/ui/button';
import heroImagePath from "@assets/Home-page_1786455547102.jpg";

export default function AboutPage() {
  return (
    <div className="w-full">
      <section 
        className="relative h-[50vh] min-h-[400px] flex items-center justify-center bg-cover bg-center"
        style={{ backgroundImage: `url(${heroImagePath})` }}
      >
        <div className="absolute inset-0 bg-primary/80 mix-blend-multiply" />
        <div className="relative z-10 text-center text-primary-foreground max-w-3xl px-4">
          <span className="text-secondary font-bold tracking-[0.3em] uppercase text-sm mb-4 block">The Brand</span>
          <h1 className="text-5xl md:text-7xl font-bold tracking-tighter mb-4 font-serif">OUR STORY</h1>
        </div>
      </section>
      
      <section className="py-24 px-4 md:px-6 container mx-auto max-w-4xl text-lg leading-relaxed text-slate-700">
        <h2 className="text-4xl font-bold mb-8 font-serif text-slate-900 text-center">Bringing City-Cool to Damongo</h2>
        
        <div className="prose prose-lg mx-auto prose-p:mb-8 prose-h3:text-2xl prose-h3:font-serif prose-h3:text-slate-900 prose-h3:mt-12 prose-h3:mb-6">
          <p>
            WarLock Collection started with a simple, unyielding idea: premium men's fashion shouldn't be restricted to the big cities. Located at 7-7 Junction in Damongo, the heart of the Savannah Region, we've curated a collection of high-quality clothing and footwear that speaks confidence, modernity, and bold aesthetics.
          </p>
          <p>
            From crisp shirts and perfectly fitted trousers to statement sneakers and comfortable casual wear, every single item in our store is hand-picked. We don't believe in generic filler. We believe that what you wear is a direct extension of who you are, and our mission is to help you own your style.
          </p>
          
          <h3>The Standard</h3>
          <p>
            When you walk into WarLock, or when you open a package from us, you're experiencing a standard. We obsess over fabric quality, stitching, durability, and fit. Our selections are designed for the man who wants to look sharp without shouting, who understands that true style is about the details.
          </p>
          
          <h3>Beyond Clothing</h3>
          <p>
            We're not just selling garments; we're providing a wardrobe upgrade service. Our team is dedicated to helping you find exactly what works for your build, your event, and your personal taste. Whether you're dressing for a casual weekend or an important occasion, WarLock has you covered.
          </p>
        </div>

        <div className="mt-20 p-12 bg-slate-50 border border-slate-200 text-center relative overflow-hidden">
          <div className="absolute inset-0 opacity-5 bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] mix-blend-overlay"></div>
          <div className="relative z-10">
            <h3 className="text-3xl font-bold mb-4 font-serif text-slate-900">Visit The Store</h3>
            <p className="mb-8 text-slate-600 max-w-md mx-auto">Experience the collection in person. Feel the fabrics, try on the fits, and find your next staple piece.</p>
            <p className="font-bold tracking-widest uppercase text-sm mb-10 text-primary">7-7 Junction, Damongo, Savannah Region</p>
            <Link href="/collections">
              <Button size="lg" className="rounded-none font-bold tracking-widest uppercase px-12 h-14 bg-primary text-primary-foreground hover:bg-primary/90">Shop The Collection Online</Button>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
