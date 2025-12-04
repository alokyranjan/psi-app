'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { LayoutDashboard, History, Zap, TrendingUp } from 'lucide-react';

const links = [
  { 
    name: 'Dashboard', 
    href: '/', 
    icon: LayoutDashboard,
    description: 'Start new analysis'
  },
  { 
    name: 'History', 
    href: '/history', 
    icon: History,
    description: 'View past runs'
  },
];

export default function Sidebar() {
  const pathname = usePathname();

  return (
    <div className="flex flex-col h-full bg-gradient-to-b from-background to-muted/30">
      {/* Branding Section */}
      <div className="p-6 border-b border-border/50">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-xl flex items-center justify-center shadow-lg">
            <Zap className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="font-bold text-lg bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent">
              PSI Dashboard
            </h1>
            <p className="text-xs text-muted-foreground">PageSpeed Insights</p>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 p-4 space-y-2">
        <div className="mb-4">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider px-3 mb-3">
            Navigation
          </p>
        </div>
        
        {links.map((link) => {
          const LinkIcon = link.icon;
          const isActive = pathname === link.href;
          
          return (
            <Link key={link.name} href={link.href}>
              <div className={cn(
                "group relative flex items-center space-x-3 rounded-xl px-3 py-3 text-sm font-medium transition-all duration-200 hover:bg-accent/50",
                isActive 
                  ? "bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-950/50 dark:to-indigo-950/50 text-blue-700 dark:text-blue-300 shadow-sm border border-blue-200/50 dark:border-blue-800/50" 
                  : "text-muted-foreground hover:text-foreground"
              )}>
                {/* Active indicator */}
                {isActive && (
                  <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-6 bg-gradient-to-b from-blue-500 to-indigo-600 rounded-r-full" />
                )}
                
                <div className={cn(
                  "flex items-center justify-center w-8 h-8 rounded-lg transition-all duration-200",
                  isActive 
                    ? "bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-md" 
                    : "bg-muted/50 group-hover:bg-muted"
                )}>
                  <LinkIcon className="w-4 h-4" />
                </div>
                
                <div className="flex-1 min-w-0">
                  <p className={cn(
                    "font-medium truncate",
                    isActive ? "text-blue-700 dark:text-blue-300" : ""
                  )}>
                    {link.name}
                  </p>
                  <p className="text-xs text-muted-foreground truncate">
                    {link.description}
                  </p>
                </div>
                
                {/* Hover indicator */}
                <div className={cn(
                  "w-1.5 h-1.5 rounded-full bg-blue-500 transition-opacity duration-200",
                  isActive ? "opacity-100" : "opacity-0 group-hover:opacity-50"
                )} />
              </div>
            </Link>
          );
        })}
      </nav>

      {/* Footer Section */}
      <div className="p-4 border-t border-border/50">
        <div className="bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-950/30 dark:to-indigo-950/30 rounded-xl p-4 border border-blue-200/50 dark:border-blue-800/50">
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 bg-gradient-to-br from-green-500 to-emerald-500 rounded-lg flex items-center justify-center">
              <TrendingUp className="w-4 h-4 text-white" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-blue-700 dark:text-blue-300">
                Performance Analytics
              </p>
              <p className="text-xs text-muted-foreground">
                Optimize your websites
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
} 