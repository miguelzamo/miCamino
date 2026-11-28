const COMMUNITY_BRANCHES = Object.freeze([
  'profiles', 'posts', 'reports', 'notifications', 'contactRequests',
  'conversations', 'userConversations', 'groups', 'blocks', 'userLocations',
]);
const COMMUNITY_SOURCE_PATHS = Object.freeze({
  communityProfiles: 'profiles',
  communityPosts: 'posts',
  communityReports: 'reports',
  communityNotifications: 'notifications',
  communityContactRequests: 'contactRequests',
  communityConversations: 'conversations',
  communityUserConversations: 'userConversations',
  communityGroups: 'groups',
  communityBlocks: 'blocks',
  communityUserLocations: 'userLocations',
});
export const COMMUNITY_EXPORT_PATHS = Object.freeze({
  communityProfiles: 'providers/micamino/community/profiles',
  communityPosts: 'providers/micamino/community/posts',
  communityReports: 'providers/micamino/community/reports',
  communityNotifications: 'providers/micamino/community/notifications',
  communityContactRequests: 'providers/micamino/community/contactRequests',
  communityConversations: 'providers/micamino/community/conversations',
  communityUserConversations: 'providers/micamino/community/userConversations',
  communityGroups: 'providers/micamino/community/groups',
  communityBlocks: 'providers/micamino/community/blocks',
  communityUserLocations: 'providers/micamino/community/userLocations',
});
const MAX_BYTES = 2 * 1024 * 1024;
const MAX_RECORDS = 10000;

function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

function assertExportLimits(data, recordCount, code) {
  const bytes = new TextEncoder().encode(JSON.stringify(data)).byteLength;
  if (bytes > MAX_BYTES || recordCount > MAX_RECORDS) throw new Error(`${code}_TOO_LARGE`);
  return {bytes, sha256Input: canonical(data)};
}

export function buildCommunityMigrationPayload(raw) {
  if (raw !== null && (typeof raw !== 'object' || Array.isArray(raw))) throw new Error('COMMUNITY_ROOT_SHAPE_INVALID');
  const source = raw || {};
  if (Object.keys(source).some(key => !Object.hasOwn(COMMUNITY_SOURCE_PATHS, key))) throw new Error('COMMUNITY_BRANCH_UNMAPPED');
  const data = Object.fromEntries(Object.entries(COMMUNITY_SOURCE_PATHS).map(([sourcePath, branch]) => {
    const rows = source[sourcePath] ?? {};
    if (!rows || typeof rows !== 'object' || Array.isArray(rows)) throw new Error('COMMUNITY_BRANCH_SHAPE_INVALID');
    const normalized = {};
    for (const [id, value] of Object.entries(rows)) {
      if (!id || id.length > 180 || !value || typeof value !== 'object' || Array.isArray(value)) {
        throw new Error('COMMUNITY_RECORD_SHAPE_INVALID');
      }
      if (value.providerId && value.providerId !== 'micamino') throw new Error('COMMUNITY_PROVIDER_MISMATCH');
      normalized[id] = {...value, providerId: 'micamino'};
    }
    return [branch, normalized];
  }));
  const recordCount = Object.values(data).reduce((count, rows) => count + Object.keys(rows).length, 0);
  if (!recordCount) throw new Error('COMMUNITY_EXPORT_EMPTY');
  const {bytes} = assertExportLimits(data, recordCount, 'COMMUNITY_EXPORT');
  const populatedEntities = Object.fromEntries(Object.entries(data).filter(([, rows]) => Object.keys(rows).length > 0));
  return {data, recordCount, bytes, canonical: canonical(populatedEntities), canonicalAllBranches: canonical(data)};
}

export function buildAirMessageMigrationPayload(raw) {
  if (raw !== null && (typeof raw !== 'object' || Array.isArray(raw))) throw new Error('AIR_MESSAGE_ROOT_SHAPE_INVALID');
  const messages = {};
  let excludedOtherProviders = 0;
  for (const [id, value] of Object.entries(raw || {})) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('AIR_MESSAGE_RECORD_SHAPE_INVALID');
    if ((value.providerId && value.providerId !== 'micamino') || (value.segmentId && value.segmentId !== 'micamino')) {
      excludedOtherProviders++;
      continue;
    }
    if (!id || id.length > 180 || value.id !== id || typeof value.title !== 'string' || !value.title.trim() || value.title.length > 80
        || typeof value.body !== 'string' || !value.body.trim() || value.body.length > 500
        || typeof value.authorUid !== 'string' || !value.authorUid
        || !Number.isFinite(Number(value.latitude)) || Number(value.latitude) < -90 || Number(value.latitude) > 90
        || !Number.isFinite(Number(value.longitude)) || Number(value.longitude) < -180 || Number(value.longitude) > 180
        || !Number.isFinite(Number(value.radiusMeters)) || Number(value.radiusMeters) < 25 || Number(value.radiusMeters) > 500
        || !Number.isFinite(Number(value.createdAt)) || !Number.isFinite(Number(value.expiresAt))
        || Number(value.expiresAt) <= Number(value.createdAt) || !Number.isFinite(Number(value.reports || 0)) || Number(value.reports || 0) < 0) {
      throw new Error('AIR_MESSAGE_RECORD_INVALID');
    }
    messages[id] = {...value, providerId: 'micamino'};
  }
  const data = {air_messages: messages};
  if (!Object.keys(messages).length) throw new Error('AIR_MESSAGE_EXPORT_EMPTY');
  const {bytes, sha256Input} = assertExportLimits(data, Object.keys(messages).length, 'AIR_MESSAGE_EXPORT');
  return {data, recordCount: Object.keys(messages).length, excludedOtherProviders, bytes, canonical: sha256Input};
}
