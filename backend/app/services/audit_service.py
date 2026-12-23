import json
from typing import Any, Dict, List, Optional

from app.services.common import new_id, utc_now_iso
from app.storage.sheets_client import BaseSheetRepository
from app.storage.sheets_schema import SHEET_AUDIT_LOG


class AuditService:
    """Records critical administrative and operational mutations in the AuditLog worksheet."""

    def __init__(self, repo: BaseSheetRepository) -> None:
        self.repo = repo

    def log(
        self,
        *,
        actor_id: str,
        actor_role: str,
        action: str,
        entity_type: str,
        entity_id: str,
        details: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, str]:
        record = {
            "audit_id": new_id("aud"),
            "actor_id": actor_id,
            "actor_role": actor_role,
            "action": action,
            "entity_type": entity_type,
            "entity_id": entity_id,
            "details_json": json.dumps(details or {}, default=str),
            "created_at": utc_now_iso(),
        }
        return self.repo.append_row(SHEET_AUDIT_LOG, record)

    def list_logs(self, limit: int = 100) -> List[Dict[str, str]]:
        rows = self.repo.get_all_records(SHEET_AUDIT_LOG)
        rows.sort(key=lambda r: r.get("created_at", ""), reverse=True)
        return rows[:limit]
