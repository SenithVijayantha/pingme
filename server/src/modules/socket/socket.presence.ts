const onlineUsers = new Set<string>();

/**
 * @param userId - Authenticated account ID.
 * @returns The private delivery room shared by all sessions for this account.
 */
export function userRoom(userId: string) {
  return `user:${userId}`;
}

/** Record a connected account once across all its tabs and devices.
 * @param userId - Account that just joined its private room.
 */
export function markOnline(userId: string) {
  onlineUsers.add(userId);
}

/** Remove an account after Socket.IO has removed its last room member.
 * @param userId - Disconnecting account.
 * @param rooms - Adapter room membership after the disconnect.
 */
export function removeIfOffline(
  userId: string,
  rooms: ReadonlyMap<string, Set<string>>,
) {
  if (!rooms.has(userRoom(userId))) onlineUsers.delete(userId);
}

/** @returns A snapshot suitable for broadcasting to connected clients. */
export function getOnlineUsers() {
  return [...onlineUsers];
}
