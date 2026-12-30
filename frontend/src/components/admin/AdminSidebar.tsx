'use client';

import React from 'react';
import Link from 'next/link';
import {
  LayoutDashboard,
  Users,
  ShieldAlert,
  Layers,
  FolderKanban,
  Sliders,
  ScrollText,
  MessageSquare,
  LogOut,
  Shield,
  ExternalLink,
  GraduationCap,
  Megaphone,
  Sparkles,
  Bell,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { BrandLogo } from '@/components/brand';

export interface AdminNavItem {
  name: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  exact?: boolean;
  permission?: string;
}

export const ADMIN_NAV_ITEMS: AdminNavItem[] = [
  { name: 'Dashboard Overview', href: '/admin', icon: LayoutDashboard, exact: true, permission: 'analytics.read' },
  { name: 'User Management', href: '/admin/users', icon: Users, permission: 'users.read' },
  { name: 'Universities', href: '/admin/universities', icon: GraduationCap, permission: 'universities.manage' },
  { name: 'Squads & Teams', href: '/admin/teams', icon: Layers, permission: 'teams.moderate' },
  { name: 'Projects Showcase', href: '/admin/projects', icon: FolderKanban, permission: 'projects.moderate' },
  { name: 'Content Moderation', href: '/admin/moderation', icon: ShieldAlert, permission: 'content.moderate' },
  { name: 'Announcements', href: '/admin/announcements', icon: Megaphone, permission: 'announcements.manage' },
  { name: 'AI Usage', href: '/admin/ai-usage', icon: Sparkles, permission: 'ai.read' },
  { name: 'Notification Health', href: '/admin/notifications', icon: Bell, permission: 'system.read' },
  { name: 'Security & Access', href: '/admin/security', icon: Shield, permission: 'system.read' },
  { name: 'Support Tickets', href: '/admin/support', icon: MessageSquare, permission: 'tickets.manage' },
  { name: 'System Settings', href: '/admin/system', icon: Sliders, permission: 'system.read' },
  { name: 'Audit Logs', href: '/admin/audit', icon: ScrollText, permission: 'audit.read' },
];

interface AdminSidebarProps {
  pathname: string;
  user: any;
  permissions?: string[] | null;
  unreadSupportCount: number;
  onSignOut: () => void;
}

export function AdminSidebar({
  pathname,
  user,
  permissions,
  unreadSupportCount,
  onSignOut,
}: AdminSidebarProps) {
  const visibleItems = Array.isArray(permissions)
    ? ADMIN_NAV_ITEMS.filter((item) => !item.permission || permissions.includes(item.permission))
    : ADMIN_NAV_ITEMS;

  const roleLabel = String(user?.role || 'staff')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

  return (
    <aside className="hidden lg:flex w-64 shrink-0 bg-card border-r border-border flex-col justify-between h-full z-40 select-none transition-colors">
      <div className="flex flex-col h-full min-h-0 overflow-hidden">
        {/* Top Brand Header */}
        <div className="px-4 py-3.5 border-b border-border shrink-0">
          <BrandLogo variant="full" size="md" subtext="Admin Console" linkTo="/admin" />
        </div>

        {/* Navigation Items */}
        <nav className="p-2.5 space-y-0.5 overflow-y-auto flex-1 min-h-0">
          {visibleItems.map((item) => {
            const Icon = item.icon;
            const isActive = item.exact
              ? pathname === item.href
              : pathname.startsWith(item.href);

            const isSupport = item.href === '/admin/support';

            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-all group cursor-pointer',
                  isActive
                    ? 'bg-primary/15 text-primary font-bold border border-primary/30 shadow-xs'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted/60'
                )}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={cn(
                      'w-4 h-4 shrink-0 transition-transform group-hover:scale-110',
                      isActive ? 'text-primary' : 'text-muted-foreground group-hover:text-foreground'
                    )}
                  />
                  <span className="truncate">{item.name}</span>
                </div>

                {isSupport && unreadSupportCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-primary text-primary-foreground shrink-0">
                    {unreadSupportCount}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        {/* Bottom User Clearance & Portal Exit */}
        <div className="p-2.5 border-t border-border shrink-0 space-y-2 bg-muted/20">
          <div className="p-2 rounded-xl bg-card border border-border flex items-center justify-between">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-primary/10 border border-primary/20 text-primary flex items-center justify-center font-bold text-xs shrink-0">
                {user?.first_name?.[0] || 'A'}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-foreground truncate">
                  {user?.first_name} {user?.last_name}
                </p>
                <p className="text-[10px] text-muted-foreground truncate font-mono">
                  {roleLabel}
                </p>
              </div>
            </div>
            <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" title="Active clearance" />
          </div>

          <div className="flex items-center gap-1.5">
            <Link
              href="/"
              className="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer border border-border"
              title="Open Public Landing Page"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Public Site</span>
            </Link>

            <button
              type="button"
              onClick={onSignOut}
              className="flex items-center justify-center p-2 rounded-lg text-destructive hover:bg-destructive/10 transition-colors cursor-pointer border border-destructive/20"
              title="Terminate Admin Session"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
