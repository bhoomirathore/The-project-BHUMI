import React from 'react';
import Navbar from '../components/Navbar';
import Hero from '../components/Hero';
import Features from '../components/Features';
import Services from '../components/Services';
import Footer from '../components/Footer';

export default function LandingPage() {
  return (
    <div className="relative min-h-screen overflow-x-hidden bg-transparent text-foreground">
      <Navbar />
      <main className="w-full">
        <Hero />
        <Features />
        <Services />
      </main>
      <Footer />
    </div>
  );
}
