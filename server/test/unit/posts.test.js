import test from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'projecthive-unit-test-secret-that-is-never-used-in-production';
process.env.SUPABASE_URL = 'https://test-project.supabase.co';
process.env.SUPABASE_ANON_KEY = 'test-anon-key';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';

const [
  { normPost, validateScrapeTargetUrl },
  { createPost },
  { reactToPost, addComment, votePoll },
  postsControllerFacade,
] = await Promise.all([
  import('../../controllers/posts.shared.js'),
  import('../../controllers/posts.feed.controller.js'),
  import('../../controllers/posts.engagement.controller.js'),
  import('../../controllers/posts.controller.js'),
]);

function createResponse() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

test('posts.controller preserves its full exported handler surface', () => {
  const expectedExports = [
    'getFeed',
    'createPost',
    'deletePost',
    'reactToPost',
    'getPostReactions',
    'getComments',
    'addComment',
    'deleteComment',
    'getPostById',
    'scrapeMetadata',
    'getUserPosts',
    'editPost',
    'editComment',
    'savePost',
    'getSavedPosts',
    'votePoll',
  ];

  for (const name of expectedExports) {
    assert.equal(typeof postsControllerFacade[name], 'function', `Expected ${name} export`);
  }
});

test('normPost normalizes media arrays, reaction totals, and author fields', () => {
  const normalized = normPost({
    id: 'post-1',
    content: 'Hello campus!',
    post_type: 'achievement',
    media_urls: ['https://cdn.example.com/a.png', 'https://cdn.example.com/b.png'],
    reactions: { like: 3, fire: 2 },
    comments_count: 4,
    author: {
      id: 'u1',
      first_name: 'Rafi',
      last_name: 'Ahmed',
    },
  });

  assert.equal(normalized.postType, 'achievement');
  assert.equal(normalized.imageUrl, 'https://cdn.example.com/a.png');
  assert.equal(normalized.mediaUrls.length, 2);
  assert.equal(normalized.reactionCount, 5);
  assert.equal(normalized.commentsCount, 4);
  assert.equal(normalized.author.firstName, 'Rafi');
});

test('validateScrapeTargetUrl blocks loopback, private networks, and internal hostnames', () => {
  assert.equal(validateScrapeTargetUrl('').valid, false);
  assert.equal(validateScrapeTargetUrl('http://localhost:3000').valid, false);
  assert.equal(validateScrapeTargetUrl('http://127.0.0.1/admin').valid, false);
  assert.equal(validateScrapeTargetUrl('http://169.254.169.254/latest/meta-data').valid, false);
  assert.equal(validateScrapeTargetUrl('https://10.0.0.5/secret').valid, false);
  assert.equal(validateScrapeTargetUrl('https://192.168.1.1').valid, false);
  assert.equal(validateScrapeTargetUrl('https://service.internal').valid, false);
  assert.equal(validateScrapeTargetUrl('https://backend.onrender.com').valid, false);
  assert.equal(validateScrapeTargetUrl('ftp://example.com').valid, false);

  const ok = validateScrapeTargetUrl('github.com/vercel/next.js');
  assert.equal(ok.valid, true);
  assert.equal(ok.targetUrl, 'https://github.com/vercel/next.js');
});

test('createPost, reactToPost, addComment, and votePoll validate required fields', async () => {
  const resPost = createResponse();
  await createPost({ user: { id: 'u1' }, body: { content: '   ' } }, resPost, () => {});
  assert.equal(resPost.statusCode, 400);

  const resReact = createResponse();
  await reactToPost({ user: { id: 'u1' }, params: { id: 'p1' }, body: { type: 'invalid_emoji' } }, resReact, () => {});
  assert.equal(resReact.statusCode, 400);

  const resComment = createResponse();
  await addComment({ user: { id: 'u1' }, params: { id: 'p1' }, body: { content: '' } }, resComment, () => {});
  assert.equal(resComment.statusCode, 400);

  const resPoll = createResponse();
  await votePoll({ user: { id: 'u1' }, params: { id: 'p1' }, body: {} }, resPoll, () => {});
  assert.equal(resPoll.statusCode, 400);
});
