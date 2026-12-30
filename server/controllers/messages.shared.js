// Shared messaging helper: deterministic DM room IDs.

export function buildDirectRoomId(userA, userB) {
  return [userA, userB].sort().join('_');
}

