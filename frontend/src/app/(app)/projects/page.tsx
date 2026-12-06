'use client';
// ─── Project Showcase with ProductHunt-Grade Upvotes ──────────────────────────

import { useEffect, useState, useMemo } from 'react';
import { FolderKanban, Plus, Search, Sparkles, X } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';
import { useSocket } from '@/hooks/useSocket';
import { useAuthStore } from '@/lib/store';
import { cn } from '@/lib/utils';
import { ProjectShowcaseCard } from '@/features/projects/components/ProjectShowcaseCard';
import {
  ProjectSubmitModal,
  type ProjectSubmissionForm,
} from '@/features/projects/components/ProjectSubmitModal';
import type { Project } from '@/types';

const CATEGORY_PILLS = [
  { id: 'all', label: 'All Projects' },
  { id: 'trending', label: '🔥 Trending on Campus' },
  { id: 'Web & Mobile', label: 'Web & Mobile' },
  { id: 'AI & Machine Learning', label: 'AI & Machine Learning' },
  { id: 'Hardware/Robotics', label: 'Hardware & IoT' },
  { id: 'Open Source', label: 'Open Source Tools' },
];

export default function ProjectsPage() {
  const searchParams = useSearchParams();
  const initialSearch = searchParams?.get('search') || searchParams?.get('q') || '';
  const { user } = useAuthStore();
  const [projects, setProjects] = useState<Project[]>([]);
  const [search, setSearch] = useState(initialSearch);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [upvotingIds, setUpvotingIds] = useState<Set<string>>(new Set());

  // Sync if URL search query param changes
  useEffect(() => {
    const q = searchParams?.get('search') || searchParams?.get('q');
    if (q !== null && q !== undefined) {
      setSearch(q);
    }
  }, [searchParams]);

  // Submission modal state
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [tagInput, setTagInput] = useState('');

  const [formData, setFormData] = useState<ProjectSubmissionForm>({
    title: '',
    description: '',
    category: 'Web & Mobile',
    techStack: [],
    demoURL: '',
    githubURL: '',
    thumbnail: '',
  });

  const fetchProjects = async (cat = selectedCategory, silent = false) => {
    if (!silent) setLoading(true);
    try {
      const filters: Record<string, string> = {};
      if (cat === 'trending') {
        filters.sortBy = 'trending';
      } else if (cat !== 'all') {
        filters.category = cat;
      }
      const res = await api.projects.list(filters);
      if (res.ok && res.projects) {
        setProjects(res.projects);
      }
    } catch (err) {
      console.error('Failed to load projects', err);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useSocket({
    onStatsInvalidate: ({ section }) => {
      if (!section || section === 'projects' || section === 'all') {
        fetchProjects(selectedCategory, true);
      }
    },
  });

  useEffect(() => {
    fetchProjects(selectedCategory);
  }, [selectedCategory]);

  // ProductHunt-Style Upvote Handler
  const handleUpvote = async (e: React.MouseEvent, projectId: string) => {
    e.preventDefault();
    e.stopPropagation();

    if (upvotingIds.has(projectId)) return;
    setUpvotingIds((prev) => new Set(prev).add(projectId));

    // Optimistic Update
    setProjects((prev) =>
      prev.map((p) => {
        if (p.id !== projectId) return p;
        const currentUpvoted = p.isUpvoted ?? p.is_upvoted ?? p.is_liked ?? p.isLiked ?? false;
        const nextUpvoted = !currentUpvoted;
        const currentCount = p.upvotes ?? p.upvote_count ?? p.likes_count ?? p.likes ?? 0;
        const nextCount = nextUpvoted ? currentCount + 1 : Math.max(0, currentCount - 1);

        return {
          ...p,
          isUpvoted: nextUpvoted,
          is_upvoted: nextUpvoted,
          isLiked: nextUpvoted,
          is_liked: nextUpvoted,
          upvotes: nextCount,
          upvote_count: nextCount,
          likes: nextCount,
          likes_count: nextCount,
        };
      })
    );

    try {
      await api.projects.upvote(projectId);
    } catch (err) {
      console.error('Upvote failed:', err);
      // Revert if network error
      await fetchProjects(selectedCategory);
    } finally {
      setUpvotingIds((prev) => {
        const next = new Set(prev);
        next.delete(projectId);
        return next;
      });
    }
  };

  const handleAddTag = () => {
    const trimmed = tagInput.trim();
    if (trimmed && !formData.techStack.includes(trimmed)) {
      setFormData((prev) => ({ ...prev, techStack: [...prev.techStack, trimmed] }));
      setTagInput('');
    }
  };

  const handleRemoveTag = (tagToRemove: string) => {
    setFormData((prev) => ({
      ...prev,
      techStack: prev.techStack.filter((t) => t !== tagToRemove),
    }));
  };

  const handleSubmitProject = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!formData.title.trim()) {
      setSubmitError('Project title is required.');
      return;
    }
    if (!formData.description.trim()) {
      setSubmitError('Project description is required.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.projects.create({
        title: formData.title.trim(),
        description: formData.description.trim(),
        category: formData.category,
        tech_stack: formData.techStack,
        demo_url: formData.demoURL.trim() || undefined,
        repo_url: formData.githubURL.trim() || undefined,
        image_url: formData.thumbnail.trim() || undefined,
      } as any);

      if (res.ok) {
        setShowSubmitModal(false);
        setFormData({
          title: '',
          description: '',
          category: 'Web & Mobile',
          techStack: [],
          demoURL: '',
          githubURL: '',
          thumbnail: '',
        });
        await fetchProjects(selectedCategory);
      } else {
        setSubmitError(res.error || 'Failed to submit project. Please try again.');
      }
    } catch {
      setSubmitError('Network error while submitting project.');
    } finally {
      setSubmitting(false);
    }
  };

  const filtered = useMemo(() => {
    return projects.filter(
      (p) =>
        p.title?.toLowerCase().includes(search.toLowerCase()) ||
        p.description?.toLowerCase().includes(search.toLowerCase()) ||
        (p.tech_stack || p.techStack)?.some((t) => t.toLowerCase().includes(search.toLowerCase())) ||
        p.owner?.first_name?.toLowerCase().includes(search.toLowerCase())
    );
  }, [projects, search]);

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-8">
      {/* Hero Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-linear-to-r from-primary/10 via-primary/5 to-transparent p-6 sm:p-8 rounded-3xl border border-primary/20">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/15 text-primary text-xs font-bold tracking-wide uppercase">
            <Sparkles className="w-3.5 h-3.5" /> Campus Innovation Hub
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
            Project Showcase & Upvotes
          </h1>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Discover cutting-edge student projects, collaborate with squads, and upvote the top campus builds.
          </p>
        </div>

        <button
          onClick={() => setShowSubmitModal(true)}
          className="flex items-center justify-center gap-2 px-5 py-3 bg-primary text-primary-foreground text-sm font-bold rounded-2xl tap-press shadow-lg shadow-primary/25 hover:bg-primary/90 transition-all self-start md:self-auto shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Launch Project</span>
        </button>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search by title, tech stack (React, PyTorch...), or creator…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full h-11 pl-10 pr-10 text-sm bg-card border border-border/80 rounded-2xl focus:border-primary focus:outline-none transition-colors shadow-2xs"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                title="Clear search"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Category Pills */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
          {CATEGORY_PILLS.map((pill) => (
            <button
              key={pill.id}
              onClick={() => setSelectedCategory(pill.id)}
              className={cn(
                'px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer',
                selectedCategory === pill.id
                  ? 'bg-foreground text-background shadow-xs scale-102 font-bold'
                  : 'bg-card border border-border/70 hover:bg-muted text-muted-foreground hover:text-foreground'
              )}
            >
              {pill.label}
            </button>
          ))}
        </div>
      </div>

      {/* Projects Showcase Grid */}
      {loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-80 rounded-3xl bg-muted/60 animate-pulse border border-border/40" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-20 text-muted-foreground border border-dashed border-border/80 rounded-3xl bg-card/30">
          <FolderKanban className="w-12 h-12 mx-auto mb-3 opacity-30 text-primary" />
          <h2 className="font-bold text-base text-foreground">No projects found</h2>
          <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">
            {search ? 'Try adjusting your search query or filters.' : 'Be the first student to publish a showcase project!'}
          </p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((proj) => (
            <ProjectShowcaseCard key={proj.id} project={proj} onUpvote={handleUpvote} />
          ))}
        </div>
      )}

      {/* Project Submission Modal */}
      <ProjectSubmitModal
        isOpen={showSubmitModal}
        formData={formData}
        setFormData={setFormData}
        tagInput={tagInput}
        setTagInput={setTagInput}
        submitting={submitting}
        submitError={submitError}
        onClose={() => setShowSubmitModal(false)}
        onAddTag={handleAddTag}
        onRemoveTag={handleRemoveTag}
        onSubmit={handleSubmitProject}
      />
    </div>
  );
}

