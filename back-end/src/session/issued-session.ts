const issuedSessions = new Map<string, string>();

export function rememberIssuedSession(token: string, userId: string): void {
  issuedSessions.set(token, userId);
}

export function userIdForIssuedToken(token: string): string | undefined {
  return issuedSessions.get(token);
}

export function clearIssuedSessions(): void {
  issuedSessions.clear();
}
