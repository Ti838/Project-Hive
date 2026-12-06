'use client';

// Project submission modal: handles metadata, category selection, links, and tech stack tags.

import type React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, X } from 'lucide-react';

export interface ProjectSubmissionForm {
  title: string;
  description: string;
  category: string;
  techStack: string[];
  demoURL: string;
  githubURL: string;
  thumbnail: string;
}

interface ProjectSubmitModalProps {
  isOpen: boolean;
  formData: ProjectSubmissionForm;
  setFormData: React.Dispatch<React.SetStateAction<ProjectSubmissionForm>>;
  tagInput: string;
  setTagInput: (value: string) => void;
  submitting: boolean;
  submitError: string | null;
  onClose: () => void;
  onAddTag: () => void;
  onRemoveTag: (tag: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function ProjectSubmitModal({
  isOpen,
  formData,
  setFormData,
  tagInput,
  setTagInput,
  submitting,
  submitError,
  onClose,
  onAddTag,
  onRemoveTag,
  onSubmit,
}: ProjectSubmitModalProps) {
  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/60 backdrop-blur-sm">
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            className="w-full max-w-xl bg-card border border-border rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold">Launch a Project</h2>
                <p className="text-xs text-muted-foreground mt-0.5">Showcase your squad&apos;s work to the campus community</p>
              </div>
              <button
                onClick={onClose}
                className="p-2 hover:bg-muted rounded-xl text-muted-foreground hover:text-foreground"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {submitError && (
              <div className="p-3 bg-destructive/10 border border-destructive/20 text-destructive text-xs rounded-xl flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{submitError}</span>
              </div>
            )}

            <form onSubmit={onSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">Project Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. HiveSync — Peer Collaborative IDE"
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  className="w-full h-11 px-4 text-sm bg-muted/60 border border-border/80 rounded-xl focus:border-primary focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">Short Pitch / Description *</label>
                <textarea
                  rows={3}
                  required
                  placeholder="Explain what problem this solves and what technologies make it stand out…"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="w-full p-3 text-sm bg-muted/60 border border-border/80 rounded-xl focus:border-primary focus:outline-none resize-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">Category</label>
                  <select
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    className="w-full h-11 px-3.5 text-sm bg-muted/60 border border-border/80 rounded-xl focus:border-primary focus:outline-none"
                  >
                    <option value="Web & Mobile">Web & Mobile</option>
                    <option value="AI & Machine Learning">AI & Machine Learning</option>
                    <option value="Hardware/Robotics">Hardware & IoT</option>
                    <option value="Open Source">Open Source Tools</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">Cover Image URL (Optional)</label>
                  <input
                    type="url"
                    placeholder="https://images.unsplash.com/..."
                    value={formData.thumbnail}
                    onChange={(e) => setFormData({ ...formData, thumbnail: e.target.value })}
                    className="w-full h-11 px-4 text-sm bg-muted/60 border border-border/80 rounded-xl focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">Live Demo Link</label>
                  <input
                    type="url"
                    placeholder="https://myproject.vercel.app"
                    value={formData.demoURL}
                    onChange={(e) => setFormData({ ...formData, demoURL: e.target.value })}
                    className="w-full h-11 px-4 text-sm bg-muted/60 border border-border/80 rounded-xl focus:border-primary focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">GitHub Repo Link</label>
                  <input
                    type="url"
                    placeholder="https://github.com/org/repo"
                    value={formData.githubURL}
                    onChange={(e) => setFormData({ ...formData, githubURL: e.target.value })}
                    className="w-full h-11 px-4 text-sm bg-muted/60 border border-border/80 rounded-xl focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">Tech Stack Tags</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Add tag (e.g. Next.js, FastAPI, OpenCV) and hit Add"
                    value={tagInput}
                    onChange={(e) => setTagInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), onAddTag())}
                    className="flex-1 h-11 px-4 text-sm bg-muted/60 border border-border/80 rounded-xl focus:border-primary focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={onAddTag}
                    className="px-4 py-2.5 bg-muted hover:bg-muted/80 text-foreground font-semibold rounded-xl text-xs cursor-pointer"
                  >
                    Add
                  </button>
                </div>
                {formData.techStack.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-2">
                    {formData.techStack.map((tag) => (
                      <span
                        key={tag}
                        className="text-xs px-2.5 py-1 bg-primary/10 text-primary font-medium rounded-lg flex items-center gap-1.5"
                      >
                        {tag}
                        <button type="button" onClick={() => onRemoveTag(tag)} className="hover:text-destructive">
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-4 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2.5 text-xs font-semibold text-muted-foreground hover:text-foreground"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-2.5 bg-primary text-primary-foreground font-bold text-xs rounded-xl hover:bg-primary/90 tap-press shadow-xs disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? 'Publishing…' : 'Publish Showcase'}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
