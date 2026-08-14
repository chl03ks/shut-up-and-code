import time
from dataclasses import dataclass


@dataclass
class Session:
    token: str
    user_id: str
    expires_at: float


class SessionStore:
    def __init__(self):
        self._sessions: dict[str, Session] = {}

    def get(self, token: str) -> Session | None:
        s = self._sessions.get(token)
        if s is None:
            return None
        if s.expires_at < time.time():
            del self._sessions[token]
            return None
        return s

    def put(self, session: Session) -> None:
        self._sessions[session.token] = session
