/** Extracts an entry id from GET /api/knowledge/:module/entry/:id/questions. */
export function demoKnowledgeEntryId(apiPath: string): string | null {
  const match = /^\/api\/knowledge\/[^/]+\/entry\/([^/]+)\/questions$/.exec(apiPath);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]!);
  } catch {
    return null;
  }
}
