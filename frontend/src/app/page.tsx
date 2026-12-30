import dynamic from 'next/dynamic';
import { SmoothScroll } from '@/components/landing/SmoothScroll';
import { Navbar } from '@/components/landing/Navbar';
import { Hero } from '@/components/landing/Hero';

const Showcase = dynamic(() => import('@/components/landing/Showcase').then((m) => m.Showcase));
const BentoGrid = dynamic(() => import('@/components/landing/BentoGrid').then((m) => m.BentoGrid));
const Testimonials = dynamic(() => import('@/components/landing/Testimonials').then((m) => m.Testimonials));
const FAQ = dynamic(() => import('@/components/landing/FAQ').then((m) => m.FAQ));
const CTA = dynamic(() => import('@/components/landing/CTA').then((m) => m.CTA));
const Footer = dynamic(() => import('@/components/landing/Footer').then((m) => m.Footer));

export default function LandingPage() {
  return (
    <SmoothScroll>
      <div className="relative bg-background text-foreground overflow-hidden font-sans selection:bg-primary/20 selection:text-foreground">
        <div className="bg-noise fixed inset-0 pointer-events-none opacity-20 z-50" />
        <Navbar />
        <main className="relative z-10 flex flex-col items-center justify-center w-full">
          <Hero />
          <Showcase />
          <BentoGrid />
          <Testimonials />
          <FAQ />
          <CTA />
        </main>
        <Footer />
      </div>
    </SmoothScroll>
  );
}
