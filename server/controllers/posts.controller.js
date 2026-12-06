// Domain controllers are kept separate; this module preserves existing imports.
export {
  getFeed,
  createPost,
  deletePost,
  getPostById,
  getUserPosts,
  editPost,
  savePost,
  getSavedPosts,
} from './posts.feed.controller.js';
export {
  reactToPost,
  getPostReactions,
  getComments,
  addComment,
  editComment,
  deleteComment,
  votePoll,
} from './posts.engagement.controller.js';
export { scrapeMetadata } from './posts.metadata.controller.js';
