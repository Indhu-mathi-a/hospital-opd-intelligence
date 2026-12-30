import threading
from contextlib import contextmanager
from typing import Dict, Iterator


class ConcurrencyManager:
    """Provides named re-entrant locks to serialize critical Google Sheets mutations.

    Because Google Sheets is not an ACID transactional database, concurrent operations
    such as appointment slot booking, token number assignment, and schedule approvals
    must acquire consistent resource locks to prevent duplicate bookings or colliding tokens.
    """

    def __init__(self, max_cached_locks: int = 256) -> None:
        self._guard = threading.Lock()
        self._max_cached_locks = max_cached_locks
        self._locks: Dict[str, tuple[threading.RLock, int]] = {}

    @contextmanager
    def acquire(self, *keys: str) -> Iterator[None]:
        """Acquire one or more named locks in deterministic sorted order to avoid deadlocks."""
        ordered_keys = sorted(set(keys))
        acquired: list[tuple[str, threading.RLock]] = []
        with self._guard:
            for key in ordered_keys:
                entry = self._locks.get(key)
                if entry is None:
                    lock = threading.RLock()
                    self._locks[key] = (lock, 1)
                else:
                    lock, refs = entry
                    self._locks[key] = (lock, refs + 1)
                acquired.append((key, lock))

        entered: list[threading.RLock] = []
        try:
            for _, lock in acquired:
                lock.acquire()
                entered.append(lock)
            yield
        finally:
            for lock in reversed(entered):
                lock.release()
            with self._guard:
                for key, lock in acquired:
                    entry = self._locks.get(key)
                    if entry is not None:
                        _, refs = entry
                        remaining = refs - 1
                        if remaining <= 0 and len(self._locks) > self._max_cached_locks:
                            self._locks.pop(key, None)
                        else:
                            self._locks[key] = (lock, max(0, remaining))


concurrency_manager = ConcurrencyManager()
