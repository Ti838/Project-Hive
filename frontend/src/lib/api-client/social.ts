// Social API client endpoints: messaging, notifications, feed posts, stories, and friends.

import type {
  Conversation,
  FriendRequest,
  Message,
  Notification,
  Post,
  PostComment,
  ReactionType,
  RelationshipState,
  User,
} from '@/types';
import { request } from './client';

export const messagesApi = {
  getRoom: (roomIdOrFriendId: string, limit = 50, skip = 0) =>
    request<{ messages: Message[]; roomId?: string; room_id?: string }>(`/messages/${roomIdOrFriendId}?limit=${limit}&skip=${skip}`),
  getTeamMessages: (teamId: string, limit = 50, skip = 0) =>
    request<{ ok?: boolean; messages: Message[] }>(`/messages/teams/${teamId}?limit=${limit}&skip=${skip}`),
  sendTeamMessage: (body: { roomId: string; content: string; type?: string }) =>
    request<Omit<Message, 'status'>>('/messages', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  getDMs: () =>
    request<{ conversations: Conversation[] }>('/messages/conversations'),
  getConversations: () =>
    request<{ conversations: Conversation[] }>('/messages/conversations'),
  togglePin: (roomId: string) =>
    request<{ ok: boolean; pinned: boolean; roomId: string }>(`/messages/conversations/${roomId}/pin`, {
      method: 'POST',
    }),
  react: (id: string, emoji: string) =>
    request<{ ok: boolean; action: 'added' | 'removed' }>(`/messages/${id}/react`, {
      method: 'POST',
      body: JSON.stringify({ emoji }),
    }),
  sendDirectMessage: (body: {
    receiverId: string;
    content: string;
    roomId?: string;
    reply_to?: string;
    reply_to_content?: string;
    reply_to_sender?: string;
  }) =>
    request<{ message: Message; roomId: string; isRequest?: boolean }>('/messages/direct', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  markAsRead: (friendIdOrRoomId: string) =>
    request<{ ok: boolean }>('/messages/read', {
      method: 'POST',
      body: JSON.stringify({
        friendId: friendIdOrRoomId.includes('_') ? undefined : friendIdOrRoomId,
        roomId: friendIdOrRoomId.includes('_') ? friendIdOrRoomId : undefined,
      }),
    }),
};

export const notificationsApi = {
  list: () => request<{ notifications: Notification[] }>('/notifications'),
  markRead: (id: string) =>
    request<{ message: string }>(`/notifications/${id}/read`, { method: 'PUT' }),
  markAllRead: () =>
    request<{ message: string }>('/notifications/read-all', { method: 'PUT' }),
};

export const postsApi = {
  list: (page = 1, limit = 20, sortBy?: 'recent' | 'popular') =>
    request<{ posts: Post[]; total: number; page: number; limit: number }>(`/posts?page=${page}&limit=${limit}${sortBy ? `&sortBy=${sortBy}` : ''}`),
  create: (data: {
    content: string;
    type?: string;
    postType?: string;
    post_type?: string;
    images?: string[];
    mediaUrls?: string[];
    media_urls?: string[];
    codeSnippet?: { code: string; language: string; title?: string };
    code_snippet?: { code: string; language: string; title?: string };
    pollData?: { question: string; options: Array<{ id: string; text: string; votes?: string[] }>; expiresAt?: string };
    poll_data?: { question: string; options: Array<{ id: string; text: string; votes?: string[] }>; expiresAt?: string };
    poll_options?: string[] | Array<{ text: string }>;
  }) =>
    request<{ post: Post }>('/posts', { method: 'POST', body: JSON.stringify(data) }),
  getById: (id: string) =>
    request<{ post: Post }>(`/posts/${id}`),
  edit: (id: string, data: { content: string; codeSnippet?: any; code_snippet?: any }) =>
    request<{ post: Post }>(`/posts/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  delete: (id: string) =>
    request<{ message: string }>(`/posts/${id}`, { method: 'DELETE' }),
  react: (id: string, type: ReactionType) =>
    request<{
      action: 'added' | 'removed' | 'switched';
      type: ReactionType | null;
      reaction: ReactionType | null;
      reactionCounts: Record<string, number>;
    }>(`/posts/${id}/react`, { method: 'POST', body: JSON.stringify({ type }) }),
  getReactions: (id: string) =>
    request<{ reactions: Array<{ id: string; type: ReactionType; createdAt: string; user: User }>; total: number }>(`/posts/${id}/reactions`),
  getComments: (id: string) =>
    request<{ comments: PostComment[]; total?: number }>(`/posts/${id}/comments`),
  comment: (id: string, content: string, parentCommentId?: string) =>
    request<{ comment: PostComment }>(`/posts/${id}/comments`, { method: 'POST', body: JSON.stringify({ content, parentCommentId }) }),
  addComment: (id: string, content: string, parentCommentId?: string) =>
    request<{ comment: PostComment }>(`/posts/${id}/comments`, { method: 'POST', body: JSON.stringify({ content, parentCommentId }) }),
  editComment: (postId: string, commentId: string, content: string) =>
    request<{ comment: PostComment }>(`/posts/${postId}/comments/${commentId}`, { method: 'PATCH', body: JSON.stringify({ content }) }),
  deleteComment: (postId: string, commentId: string) =>
    request<{ message: string }>(`/posts/${postId}/comments/${commentId}`, { method: 'DELETE' }),
  votePoll: (id: string, optionIdOrText: string) =>
    request<{ post: Post; pollData: any }>(`/posts/${id}/poll/vote`, {
      method: 'POST',
      body: JSON.stringify({ optionId: optionIdOrText, optionText: optionIdOrText }),
    }),
  save: (id: string) =>
    request<{ saved: boolean; message: string }>(`/posts/${id}/save`, { method: 'POST' }),
  getSaved: (page = 1, limit = 20) =>
    request<{ posts: Post[]; total: number }>(`/posts/saved?page=${page}&limit=${limit}`),
};

export const storiesApi = {
  list: () =>
    request<{ groups: Array<{ author: User; stories: Array<{ id: string; mediaUrl: string; mediaType: string; caption?: string; createdAt: string; expiresAt: string; viewCount: number; hasViewed: boolean }>; hasUnviewed: boolean }> }>('/stories'),
  create: (data: { mediaUrl: string; mediaType?: 'image' | 'video'; caption?: string }) =>
    request<{ story: any }>('/stories', { method: 'POST', body: JSON.stringify(data) }),
  view: (id: string) =>
    request<{ message: string }>(`/stories/${id}/view`, { method: 'POST' }),
};

export const friendsApi = {
  list: () => request<{ friends: User[] }>('/friends'),
  requests: {
    incoming: () => request<{ requests: FriendRequest[] }>('/friends/requests'),
    outgoing: () => request<{ requests: FriendRequest[] }>('/friends/requests/sent'),
    send: (userId: string) =>
      request<{ message: string; request?: FriendRequest }>(`/friends/request/${userId}`, { method: 'POST' }),
    cancel: (userId: string) =>
      request<{ message: string; ok?: boolean }>(`/friends/request/${userId}/cancel`, { method: 'DELETE' }),
    accept: (requestId: string) =>
      request<{ message: string }>(`/friends/accept/${requestId}`, { method: 'POST' }),
    reject: (requestId: string) =>
      request<{ message: string }>(`/friends/reject/${requestId}`, { method: 'POST' }),
  },
  sendRequest: (userId: string) =>
    request<{ message: string; request?: FriendRequest }>(`/friends/request/${userId}`, { method: 'POST' }),
  cancelRequest: (userId: string) =>
    request<{ message: string; ok?: boolean }>(`/friends/request/${userId}/cancel`, { method: 'DELETE' }),
  acceptRequest: (requestId: string) =>
    request<{ message: string }>(`/friends/accept/${requestId}`, { method: 'POST' }),
  rejectRequest: (requestId: string) =>
    request<{ message: string }>(`/friends/reject/${requestId}`, { method: 'POST' }),
  remove: (userId: string) =>
    request<{ message: string; ok?: boolean }>(`/friends/${userId}`, { method: 'DELETE' }),
  unfriend: (userId: string) =>
    request<{ message: string; ok?: boolean }>(`/friends/${userId}`, { method: 'DELETE' }),
  getMutual: (userId: string) =>
    request<{ mutualCount: number; mutualFriends: User[] }>(`/friends/mutual/${userId}`),
  getRelationship: (userId: string) =>
    request<{ relationship: RelationshipState }>(`/friends/relationship/${userId}`),
  follow: (userId: string) =>
    request<{ message: string; ok?: boolean }>(`/friends/follow/${userId}`, { method: 'POST' }),
  unfollow: (userId: string) =>
    request<{ message: string; ok?: boolean }>(`/friends/follow/${userId}`, { method: 'DELETE' }),
  block: (userId: string) =>
    request<{ message: string; ok?: boolean }>(`/friends/block/${userId}`, { method: 'POST' }),
  unblock: (userId: string) =>
    request<{ message: string; ok?: boolean }>(`/friends/block/${userId}`, { method: 'DELETE' }),
};
