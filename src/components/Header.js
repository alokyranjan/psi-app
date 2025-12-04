'use client';

import { ThemeToggle } from './ThemeToggle';
// No additional imports needed - ThemeToggle handles its own dependencies

export default function Header() {
  return (
    <header className="sticky top-0 z-50 flex h-20 items-center gap-4 border-b border-border/30 bg-gradient-to-r from-background/95 via-background/90 to-background/95 backdrop-blur-xl supports-[backdrop-filter]:bg-background/80 px-4 lg:px-6 shadow-sm">
      <div className="flex-1"></div>
      
      {/* Theme Toggle */}
      <ThemeToggle />
    </header>
  );
} 