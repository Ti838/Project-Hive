'use client';

import React, { useEffect, useState } from 'react';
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
  PanelLeftClose,
  PanelLeftOpen,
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

const COLLAPSE_KEY = 'ph_admin_sidebar_collapsed';

export function AdminSidebar({
  pathname,
  user,
  permissions,
  unreadSupportCount,
  onSignOut,
}: AdminSidebarProps) {
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem(COLLAPSE_KEY) === '1');
    } catch { /* ignore storage errors */ }
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(COLLAPSE_KEY, next ? '1' : '0');
      } catch { /* ignore storage errors */ }
      return next;
    });
  };

  const visibleItems = Array.isArray(permissions)
    ? ADMIN_NAV_ITEMS.filter((item) => !item.permission || permissions.includes(item.permission))
    : ADMIN_NAV_ITEMS;

  const roleLabel = String(user?.role || 'staff')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

  return (
    <aside
      className={cn(
        'hidden lg:flex shrink-0 bg-card border-r border-border flex-col justify-between h-full z-40 select-none transition-[width] duration-200 ease-out',
        collapsed ? 'w-[68px]' : 'w-64'
      )}
    >
      <div className="flex flex-col h-full min-h-0 overflow-hidden">
        {/* Top Brand Header + Collapse Toggle */}
        <div
          className={cn(
            'border-b border-border shrink-0 flex items-center',
            collapsed ? 'px-2 py-3 flex-col gap-2 justify-center' : 'px-3.5 py-3 justify-between gap-2'
          )}
        >
          {collapsed ? (
            <BrandLogo variant="mark" size="sm" linkTo="/admin" />
          ) : (
            <div className="min-w-0">
              <BrandLogo variant="full" size="md" subtext="Admin Console" linkTo="/admin" />
            </div>
          )}
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="w-7 h-7 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer shrink-0 border border-transparent hover:border-border"
          >
            {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        </div>

        {/* Navigation Items */}
        <nav className={cn('p-2 space-y-0.5 overflow-y-auto flex-1 min-h-0 scrollbar-none')}>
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
                title={collapsed ? item.name : undefined}
                className={cn(
                  'relative flex items-center rounded-xl text-xs font-medium transition-colors group cursor-pointer',
                  collapsed ? 'justify-center p-2.5' : 'justify-between px-3 py-1.5',
                  isActive
                    ? 'bg-foreground text-background font-semibold'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted/70'
                )}
              >
                <div className={cn('flex items-center min-w-0', collapsed ? 'justify-center' : 'gap-2.5')}>
                  <Icon
                    className={cn(
                      'w-4 h-4 shrink-0',
                      isActive ? 'text-background' : 'text-muted-foreground group-hover:text-foreground'
                    )}
                  />
                  {!collapsed && <span className="truncate">{item.name}</span>}
                </div>

                {isSupport && unreadSupportCount > 0 && (
                  collapsed ? (
                    <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-primary" />
                  ) : (
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-primary text-primary-foreground shrink-0">
                      {unreadSupportCount}
                    </span>
                  )
                )}
              </Link>
            );
          })}
        </nav>

        {/* Bottom User Clearance & Portal Exit */}
        <div className="p-2 border-t border-border shrink-0 space-y-1.5 bg-muted/20">
          {collapsed ? (
            <div className="flex flex-col items-center gap-1.5">
              <div
                className="w-8 h-8 rounded-lg bg-primary/10 border border-primary/20 text-primary flex items-center justify-center font-bold text-xs relative"
                title={`${user?.first_name || 'Admin'} ${user?.last_name || ''} (${roleLabel})`.trim()}
              >
                {user?.first_name?.[0] || 'A'}
                <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-500 border border-card" />
              </div>
              <Link
                href="/"
                className="w-8 h-8 flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors border border-border"
                title="Open Public Landing Page"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
              <button
                type="button"
                onClick={onSignOut}
                className="w-8 h-8 flex items-center justify-center rounded-lg text-destructive hover:bg-destructive/10 transition-colors cursor-pointer border border-destructive/20"
                title="Terminate Admin Session"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <>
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
            </>
          )}
        </div>
      </div>
    </aside>
  );
}
