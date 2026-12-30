import test from 'node:test';
import assert from 'node:assert/strict';
import { errorHandler } from '../../middleware/errorHandler.js';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'projecthive-unit-test-secret-that-is-never-used-in-production';
process.env.SUPABASE_URL = 'https://test-project.supabase.co';
process.env.SUPABASE_ANON_KEY = 'test-anon-key';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';

const [
  { buildDirectRoomId },
  { togglePinConversation },
  { markAsRead, sendDirectMessage, reactToMessage },
  messagesFacade,
  { computeRelationshipState },
  { sendFriendRequest, unfriendUser },
  { followUser, blockUser },
  friendsFacade,
  { cleanDescription, normalizeTeamSummary },
  { kickMember, addMember, transferLeadership },
  teamsFacade,
] = await Promise.all([
  import('../../controllers/messages.shared.js'),
  import('../../controllers/messages.conversations.controller.js'),
  import('../../controllers/messages.direct.controller.js'),
  import('../../controllers/messages.controller.js'),
  import('../../controllers/friends.graph.controller.js'),
  import('../../controllers/friends.requests.controller.js'),
  import('../../controllers/friends.social.controller.js'),
  import('../../controllers/friends.controller.js'),
  import('../../controllers/teams.shared.js'),
  import('../../controllers/teams.membership.controller.js'),
  import('../../controllers/teams.controller.js'),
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

test('messages, friends, and teams facades preserve all exported handlers', () => {
  for (const name of [
    'getTeamConversations', 'getTeamMessages', 'saveMessage', 'getDmHistory',
    'getConversations', 'markAsRead', 'togglePinConversation', 'sendDirectMessage',
    'getMessageRequests', 'acceptMessageRequest', 'declineMessageRequest',
    'deleteMessage', 'deleteConversation', 'reactToMessage', 'updateMessage',
  ]) {
    assert.equal(typeof messagesFacade[name], 'function', `Expected messages.${name}`);
  }

  for (const name of [
    'computeRelationshipState', 'getRelationshipStatus', 'sendFriendRequest',
    'cancelFriendRequest', 'acceptFriendRequest', 'rejectFriendRequest',
    'unfriendUser', 'followUser', 'unfollowUser', 'blockUser', 'unblockUser',
    'getFriends', 'getPendingRequests', 'getSentRequests', 'getFollowers',
    'getFollowing', 'getBlockedUsers', 'getDMHistory', 'getRecommendedFriends',
    'getMutualFriends', 'getMutualFriendsEndpoint',
  ]) {
    assert.equal(typeof friendsFacade[name], 'function', `Expected friends.${name}`);
  }

  for (const name of [
    'createTeam', 'getTeams', 'getTeamDetail', 'updateTeam',
    'postJoinRequest', 'acceptJoinRequest', 'rejectJoinRequest',
    'getTeamRequests', 'getMyTeams', 'leaveTeam', 'kickMember',
    'deleteTeam', 'addMember', 'transferLeadership',
  ]) {
    assert.equal(typeof teamsFacade[name], 'function', `Expected teams.${name}`);
  }
});

test('messages helpers and handlers enforce room IDs and required inputs', async () => {
  assert.equal(buildDirectRoomId('user-b', 'user-a'), 'user-a_user-b');

  const resRead = createResponse();
  await markAsRead({ user: { id: 'u1' }, body: {} }, resRead, (err) => errorHandler(err, {}, resRead));
  assert.equal(resRead.statusCode, 400);

  const resPin = createResponse();
  await togglePinConversation({ user: { id: 'u1' }, params: {}, body: {} }, resPin, (err) => errorHandler(err, {}, resPin));
  assert.equal(resPin.statusCode, 400);

  const resDm = createResponse();
  await sendDirectMessage({ user: { id: 'u1' }, body: { receiverId: 'u2', content: '   ' } }, resDm, (err) => errorHandler(err, {}, resDm));
  assert.equal(resDm.statusCode, 400);

  const resReact = createResponse();
  await reactToMessage({ user: { id: 'u1' }, params: { id: 'm1' }, body: {} }, resReact, (err) => errorHandler(err, {}, resReact));
  assert.equal(resReact.statusCode, 400);
});

test('friends graph and self-targeting guards enforce invariants', async () => {
  assert.equal(await computeRelationshipState('u1', 'u1'), 'SELF');

  const resReq = createResponse();
  await sendFriendRequest({ user: { id: 'u1' }, params: { userId: 'u1' } }, resReq, (err) => errorHandler(err, {}, resReq));
  assert.equal(resReq.statusCode, 400);

  const resFollow = createResponse();
  await followUser({ user: { id: 'u1' }, params: { userId: 'u1' } }, resFollow, (err) => errorHandler(err, {}, resFollow));
  assert.equal(resFollow.statusCode, 400);

  const resBlock = createResponse();
  await blockUser({ user: { id: 'u1' }, params: { userId: 'u1' } }, resBlock, (err) => errorHandler(err, {}, resBlock));
  assert.equal(resBlock.statusCode, 400);

  const resUnfriend = createResponse();
  await unfriendUser({ user: { id: 'u1' }, params: {} }, resUnfriend, (err) => errorHandler(err, {}, resUnfriend));
  assert.equal(resUnfriend.statusCode, 400);
});

test('teams helpers and membership validation work cleanly', async () => {
  assert.equal(cleanDescription('{"description":"Drone squad"}'), 'Drone squad');
  assert.equal(cleanDescription('Plain text'), 'Plain text');

  const summary = normalizeTeamSummary(
    {
      id: 't1',
      leader_id: 'u1',
      max_size: 5,
      description: '{"text":"AI team"}',
      team_members: [{ user_id: 'u1', role: 'leader' }, { user_id: 'u2', role: 'member' }],
    },
    'u2',
    new Set(['t1'])
  );
  assert.equal(summary.description, 'AI team');
  assert.equal(summary.member_count, 2);
  assert.equal(summary.open_roles, 3);
  assert.equal(summary.isLeader, false);
  assert.equal(summary.isMember, true);
  assert.equal(summary.hasPendingRequest, true);

  const resKickSelf = createResponse();
  await kickMember({ user: { id: 'u1' }, params: { id: 't1', memberId: 'u1' } }, resKickSelf, (err) => errorHandler(err, {}, resKickSelf));
  assert.equal(resKickSelf.statusCode, 400);

  const resAddMissing = createResponse();
  await addMember({ user: { id: 'u1' }, params: { id: 't1' }, body: {} }, resAddMissing, (err) => errorHandler(err, {}, resAddMissing));
  assert.equal(resAddMissing.statusCode, 400);

  const resTransferSelf = createResponse();
  await transferLeadership({ user: { id: 'u1' }, params: { id: 't1' }, body: { newLeaderId: 'u1' } }, resTransferSelf, (err) => errorHandler(err, {}, resTransferSelf));
  assert.equal(resTransferSelf.statusCode, 400);
});
