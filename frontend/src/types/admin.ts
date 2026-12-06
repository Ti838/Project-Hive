// Admin console, moderation report, audit log, support ticket, and telemetry types.

export interface ContentReport {
  id: string;
  reporter_id: string | null;
  reporter?: {
    id: string;
    first_name?: string;
    last_name?: string;
    email?: string;
    avatar?: string;
  };
  target_type: 'post' | 'comment' | 'user' | 'team';
  target_id: string;
  target?: any;
  reason: string;
  details?: string;
  status: 'pending' | 'resolved' | 'dismissed';
  resolved_by?: string | null;
  resolver?: {
    id: string;
    first_name?: string;
    last_name?: string;
  };
  resolution_notes?: string;
  created_at: string;
  updated_at: string;
}

export interface UserStrike {
  id: string;
  user_id: string;
  issued_by: string | null;
  issuer?: {
    id: string;
    first_name?: string;
    last_name?: string;
  };
  reason: string;
  severity: 'warning' | 'temporary_suspension' | 'permanent_ban';
  created_at: string;
}

export interface AdminAuditLog {
  id: string;
  admin_id: string | null;
  admin?: {
    id: string;
    first_name?: string;
    last_name?: string;
    email?: string;
  };
  action: string;
  target_type?: string;
  target_id?: string;
  details?: any;
  ip_address?: string;
  created_at: string;
}

export interface SystemFlags {
  maintenanceMode: boolean;
  registrationEnabled: boolean;
  emailVerification: boolean;
  allowPublicProjects: boolean;
  rateLimitStrict: boolean;
  aiReviewEnabled?: boolean;
}

export interface AdminStats {
  users: {
    total: number;
    students: number;
    verified?: number;
    unverified?: number;
    banned: number;
    activeToday: number;
  };
  posts: { total: number; today: number };
  teams: { total: number };
  projects: { total: number };
  reports: { pending: number; total: number };
  verifiedUsers?: number;
  unverifiedUsers?: number;
  bannedUsers?: number;
  totalUsers?: number;
  totalTeams?: number;
  totalProjects?: number;
  onlineUsers?: number;
  activeSockets?: number;
  securityPosture?: { score: number; postureStatus: string };
  cpuUsage?: number;
  memoryUsage?: number;
}

export interface AdminHealthService {
  name: string;
  status: string;
  ping?: string;
  ok?: boolean;
  badge?: string;
  activeCalls?: number;
  url?: string | null;
}

export interface AdminHealth {
  status: string;
  timestamp: string;
  uptimeSeconds?: number;
  database: { status: string; latencyMs: number };
  sockets: { activeConnections: number };
  server: { uptime: number; memoryUsage: NodeJS.MemoryUsage };
  services?: AdminHealthService[];
}
