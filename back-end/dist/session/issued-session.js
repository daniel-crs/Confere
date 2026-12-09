const issuedSessions = new Map();
export function rememberIssuedSession(token, userId) {
    issuedSessions.set(token, userId);
}
export function userIdForIssuedToken(token) {
    return issuedSessions.get(token);
}
export function clearIssuedSessions() {
    issuedSessions.clear();
}
//# sourceMappingURL=issued-session.js.map