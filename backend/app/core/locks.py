import threading
from contextlib import contextmanager
from typing import Dict, Iterator


class ConcurrencyManager:
    """Provides named re-entrant locks to serialize critical Google Sheets mutations.

    Because Google Sheets is not an ACID transactional database, concurrent operations
    such as appointment slot booking, token number assignment, and schedule approvals
    must acquire consistent resource locks to prevent duplicate bookings or colliding tokens.
    """

    def __init__(self) -> None:
        self._guard = threading.Lock()
        self._locks: Dict[str, threading.RLock] = {}

    def _get_lock(self, key: str) -> threading.RLock:
        with self._guard:
            if key not in self._locks:
                self._locks[key] = threading.RLock()
            return self._locks[key]

    @contextmanager
    def acquire(self, *keys: str) -> Iterator[None]:
        """Acquire one or more named locks in deterministic sorted order to avoid deadlocks."""
        ordered_keys = sorted(set(keys))
        acquired: list[threading.RLock] = []
        try:
            for key in ordered_keys:
                lock = self._get_lock(key)
                lock.acquire()
                acquired.append(lock)
            yield
        finally:
            for lock in reversed(acquired):
                lock.release()


concurrency_manager = ConcurrencyManager()
