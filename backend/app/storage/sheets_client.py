import json
import logging
import threading
import time
from abc import ABC, abstractmethod
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Tuple, TypeVar

import google_auth_httplib2
import httplib2
from google.oauth2 import service_account
from googleapiclient.discovery import build
from googleapiclient.errors import HttpError

from app.core.config import Settings
from app.core.locks import concurrency_manager
from app.storage.sheets_schema import PRIMARY_KEY_COLUMNS, WORKSHEET_SCHEMAS

logger = logging.getLogger(__name__)
T = TypeVar("T")

SCOPES = ["https://www.googleapis.com/auth/spreadsheets"]


class SheetsStorageError(RuntimeError):
    """Raised when Google Sheets communication or schema validation fails."""


def _col_index_to_letter(index: int) -> str:
    """Convert 1-based column index to A1 column letters (e.g., 1 -> A, 27 -> AA)."""
    result = ""
    while index > 0:
        index, remainder = divmod(index - 1, 26)
        result = chr(65 + remainder) + result
    return result


def _normalize_cell(value: Any) -> str:
    if value is None:
        return ""
    if isinstance(value, bool):
        return "true" if value else "false"
    return str(value)


class BaseSheetRepository(ABC):
    """Abstract repository interface implemented by both GoogleSheetsClient and InMemorySheetRepository."""

    @abstractmethod
    def ensure_worksheets_exist(self) -> List[str]:
        """Ensure all approved worksheets and headers exist. Returns list of created sheets."""

    @abstractmethod
    def get_all_records(self, sheet_name: str) -> List[Dict[str, str]]:
        """Read all rows from the named worksheet as dicts keyed by schema headers."""

    @abstractmethod
    def append_row(self, sheet_name: str, row_data: Dict[str, Any]) -> Dict[str, str]:
        """Append a single row to the named worksheet."""

    @abstractmethod
    def update_row_by_key(
        self,
        sheet_name: str,
        key_column: str,
        key_value: str,
        updates: Dict[str, Any],
    ) -> Dict[str, str]:
        """Update an existing row matching key_column == key_value."""

    @abstractmethod
    def find_rows(self, sheet_name: str, **filters: Any) -> List[Dict[str, str]]:
        """Return rows matching all provided column filters."""

    def get_by_id(self, sheet_name: str, key_value: str) -> Optional[Dict[str, str]]:
        pk = PRIMARY_KEY_COLUMNS[sheet_name]
        matches = self.find_rows(sheet_name, **{pk: key_value})
        return matches[0] if matches else None


class GoogleSheetsClient(BaseSheetRepository):
    """Production Google Sheets API repository with locking, schema enforcement, and retry backoff."""

    def __init__(
        self,
        settings: Settings,
        max_retries: int = 3,
        http_timeout: int = 8,
        read_cache_ttl: float = 60.0,
    ) -> None:
        self.settings = settings
        self.max_retries = max_retries
        self.http_timeout = http_timeout
        self.read_cache_ttl = read_cache_ttl
        self._service = None
        self._thread_local = threading.local()
        self._cache: Dict[str, Tuple[float, List[Dict[str, str]]]] = {}
        self._cache_lock = threading.Lock()

    def _get_cached_records(self, sheet_name: str) -> Optional[List[Dict[str, str]]]:
        if self.read_cache_ttl <= 0:
            return None
        with self._cache_lock:
            entry = self._cache.get(sheet_name)
            if not entry:
                return None
            cached_at, rows = entry
            if time.monotonic() - cached_at >= self.read_cache_ttl:
                self._cache.pop(sheet_name, None)
                return None
            return [dict(r) for r in rows]

    def _set_cached_records(self, sheet_name: str, records: List[Dict[str, str]]) -> None:
        if self.read_cache_ttl <= 0:
            return
        with self._cache_lock:
            self._cache[sheet_name] = (time.monotonic(), [dict(r) for r in records])

    def _invalidate_cache(self, sheet_name: Optional[str] = None) -> None:
        with self._cache_lock:
            if sheet_name is None:
                self._cache.clear()
            else:
                self._cache.pop(sheet_name, None)

    def _load_credentials(self):
        if self.settings.google_service_account_json:
            try:
                info = json.loads(self.settings.google_service_account_json)
                return service_account.Credentials.from_service_account_info(info, scopes=SCOPES)
            except json.JSONDecodeError as exc:
                raise SheetsStorageError("GOOGLE_SERVICE_ACCOUNT_JSON is not valid JSON.") from exc

        if self.settings.google_service_account_file:
            sa_path = Path(self.settings.google_service_account_file)
            if not sa_path.exists():
                raise SheetsStorageError(
                    f"Google service account file not found: {self.settings.google_service_account_file}"
                )
            return service_account.Credentials.from_service_account_file(str(sa_path), scopes=SCOPES)

        raise SheetsStorageError(
            "Google Sheets credentials are not configured. Set GOOGLE_SERVICE_ACCOUNT_FILE or GOOGLE_SERVICE_ACCOUNT_JSON."
        )

    def _get_service(self):
        if not self.settings.google_spreadsheet_id:
            raise SheetsStorageError("GOOGLE_SPREADSHEET_ID is not configured.")
        if self._service is not None:
            return self._service
        service = getattr(self._thread_local, "service", None)
        if service is None:
            # googleapiclient / httplib2 is not thread-safe; give each worker thread
            # its own Credentials, Http(timeout=...), and Resource instance.
            creds = self._load_credentials()
            authed_http = google_auth_httplib2.AuthorizedHttp(
                creds, http=httplib2.Http(timeout=self.http_timeout)
            )
            service = build("sheets", "v4", http=authed_http, cache_discovery=False)
            self._thread_local.service = service
        return service

    def _reset_thread_service(self) -> None:
        if self._service is None and hasattr(self._thread_local, "service"):
            try:
                del self._thread_local.service
            except AttributeError:
                pass

    def _execute_with_retry(self, fn: Callable[[], T]) -> T:
        delay = 0.6
        for attempt in range(1, self.max_retries + 1):
            try:
                return fn()
            except HttpError as exc:
                status_code = getattr(exc.resp, "status", None)
                if status_code in {429, 500, 502, 503, 504} and attempt < self.max_retries:
                    logger.warning("Transient Google Sheets API error (%s), retrying in %.1fs...", status_code, delay)
                    time.sleep(delay)
                    delay *= 2
                    continue
                raise SheetsStorageError(f"Google Sheets API error (status={status_code}): {exc}") from exc
            except SheetsStorageError:
                raise
            except Exception as exc:
                if attempt < self.max_retries:
                    logger.warning("Transient Google Sheets transport error (%s), resetting socket & retrying...", exc)
                    self._reset_thread_service()
                    time.sleep(delay)
                    delay *= 2
                    continue
                raise SheetsStorageError(f"Google Sheets operation failed: {exc}") from exc
        raise SheetsStorageError("Google Sheets operation failed after retries.")

    def _validate_sheet_name(self, sheet_name: str) -> List[str]:
        if sheet_name not in WORKSHEET_SCHEMAS:
            raise SheetsStorageError(f"Unknown worksheet '{sheet_name}'.")
        return WORKSHEET_SCHEMAS[sheet_name]

    def ensure_worksheets_exist(self) -> List[str]:
        with concurrency_manager.acquire("sheets:schema"):
            spreadsheet_id = self.settings.google_spreadsheet_id
            meta = self._execute_with_retry(
                lambda: self._get_service().spreadsheets().get(spreadsheetId=spreadsheet_id).execute()
            )
            existing_titles = {
                sheet["properties"]["title"] for sheet in meta.get("sheets", [])
            }

            created: List[str] = []
            missing = [title for title in WORKSHEET_SCHEMAS if title not in existing_titles]
            if missing:
                requests = [{"addSheet": {"properties": {"title": title}}} for title in missing]
                self._execute_with_retry(
                    lambda: self._get_service()
                    .spreadsheets()
                    .batchUpdate(spreadsheetId=spreadsheet_id, body={"requests": requests})
                    .execute()
                )
                created.extend(missing)

            for title, headers in WORKSHEET_SCHEMAS.items():
                range_name = f"{title}!A1:{_col_index_to_letter(len(headers))}1"
                existing_header_resp = self._execute_with_retry(
                    lambda r=range_name: self._get_service()
                    .spreadsheets()
                    .values()
                    .get(spreadsheetId=spreadsheet_id, range=r)
                    .execute()
                )
                existing_values = existing_header_resp.get("values", [])
                if existing_values and existing_values[0] != headers:
                    current_hdr = existing_values[0]
                    if len(current_hdr) > len(headers) or headers[: len(current_hdr)] != current_hdr:
                        raise SheetsStorageError(
                            f"Cannot safely migrate worksheet '{title}' header: existing columns {current_hdr} are not a prefix of {headers}."
                        )
                if not existing_values or existing_values[0] != headers:
                    self._execute_with_retry(
                        lambda r=range_name, h=headers: self._get_service()
                        .spreadsheets()
                        .values()
                        .update(
                            spreadsheetId=spreadsheet_id,
                            range=r,
                            valueInputOption="RAW",
                            body={"values": [h]},
                        )
                        .execute()
                    )
            self._invalidate_cache()
            return created

    def _parse_sheet_values(
        self, headers: List[str], values: List[List[Any]]
    ) -> List[Dict[str, str]]:
        if len(values) <= 1:
            return []
        sheet_headers = values[0]
        records: List[Dict[str, str]] = []
        for raw_row in values[1:]:
            if not any(str(cell).strip() for cell in raw_row):
                continue
            row_dict: Dict[str, str] = {}
            for idx, col_name in enumerate(sheet_headers):
                row_dict[col_name] = str(raw_row[idx]) if idx < len(raw_row) else ""
            for expected_col in headers:
                row_dict.setdefault(expected_col, "")
            records.append(row_dict)
        return records

    def preload_all_sheets(self) -> int:
        """Warm the read cache for all worksheets in a single Google Sheets batchGet call."""
        if self.read_cache_ttl <= 0:
            return 0
        with concurrency_manager.acquire("sheets:batch_preload"):
            sheet_names = list(WORKSHEET_SCHEMAS.keys())
            ranges = [
                f"{name}!A:{_col_index_to_letter(len(WORKSHEET_SCHEMAS[name]))}"
                for name in sheet_names
            ]
            resp = self._execute_with_retry(
                lambda: self._get_service()
                .spreadsheets()
                .values()
                .batchGet(
                    spreadsheetId=self.settings.google_spreadsheet_id,
                    ranges=ranges,
                )
                .execute()
            )
            value_ranges = resp.get("valueRanges", [])
            loaded = 0
            for idx, sheet_name in enumerate(sheet_names):
                values = value_ranges[idx].get("values", []) if idx < len(value_ranges) else []
                records = self._parse_sheet_values(WORKSHEET_SCHEMAS[sheet_name], values)
                self._set_cached_records(sheet_name, records)
                loaded += 1
            return loaded

    def get_all_records(self, sheet_name: str) -> List[Dict[str, str]]:
        headers = self._validate_sheet_name(sheet_name)
        cached = self._get_cached_records(sheet_name)
        if cached is not None:
            return cached

        # On a completely cold cache with real Google Sheets, warm all 10 tabs in one batchGet round-trip.
        if self._service is None and self.read_cache_ttl > 0:
            with self._cache_lock:
                cache_empty = len(self._cache) == 0
            if cache_empty:
                try:
                    self.preload_all_sheets()
                    cached = self._get_cached_records(sheet_name)
                    if cached is not None:
                        return cached
                except Exception as exc:
                    logger.warning("Batch preload failed, falling back to single-sheet read: %s", exc)

        with concurrency_manager.acquire(f"sheet_read:{sheet_name}"):
            cached = self._get_cached_records(sheet_name)
            if cached is not None:
                return cached

            end_col = _col_index_to_letter(len(headers))
            range_name = f"{sheet_name}!A:{end_col}"
            resp = self._execute_with_retry(
                lambda: self._get_service()
                .spreadsheets()
                .values()
                .get(spreadsheetId=self.settings.google_spreadsheet_id, range=range_name)
                .execute()
            )
            records = self._parse_sheet_values(headers, resp.get("values", []))
            self._set_cached_records(sheet_name, records)
            return records

    def append_row(self, sheet_name: str, row_data: Dict[str, Any]) -> Dict[str, str]:
        headers = self._validate_sheet_name(sheet_name)
        with concurrency_manager.acquire(f"sheet:{sheet_name}"):
            ordered_row = [_normalize_cell(row_data.get(col, "")) for col in headers]
            end_col = _col_index_to_letter(len(headers))
            range_name = f"{sheet_name}!A:{end_col}"
            self._execute_with_retry(
                lambda: self._get_service()
                .spreadsheets()
                .values()
                .append(
                    spreadsheetId=self.settings.google_spreadsheet_id,
                    range=range_name,
                    valueInputOption="RAW",
                    insertDataOption="INSERT_ROWS",
                    body={"values": [ordered_row]},
                )
                .execute()
            )
            self._invalidate_cache(sheet_name)
            return dict(zip(headers, ordered_row))

    def update_row_by_key(
        self,
        sheet_name: str,
        key_column: str,
        key_value: str,
        updates: Dict[str, Any],
    ) -> Dict[str, str]:
        headers = self._validate_sheet_name(sheet_name)
        if key_column not in headers:
            raise SheetsStorageError(f"Column '{key_column}' not in worksheet '{sheet_name}'.")

        with concurrency_manager.acquire(f"sheet:{sheet_name}"):
            end_col = _col_index_to_letter(len(headers))
            range_name = f"{sheet_name}!A:{end_col}"
            resp = self._execute_with_retry(
                lambda: self._get_service()
                .spreadsheets()
                .values()
                .get(spreadsheetId=self.settings.google_spreadsheet_id, range=range_name)
                .execute()
            )
            values = resp.get("values", [])
            if len(values) <= 1:
                raise SheetsStorageError(f"Record {key_column}={key_value} not found in {sheet_name}.")

            sheet_headers = values[0]
            key_idx = sheet_headers.index(key_column)
            target_row_number: Optional[int] = None
            current_record: Optional[Dict[str, str]] = None

            for row_idx, raw_row in enumerate(values[1:], start=2):
                cell_val = str(raw_row[key_idx]) if key_idx < len(raw_row) else ""
                if cell_val == str(key_value):
                    target_row_number = row_idx
                    current_record = {
                        col: (str(raw_row[i]) if i < len(raw_row) else "")
                        for i, col in enumerate(sheet_headers)
                    }
                    break

            if target_row_number is None or current_record is None:
                raise SheetsStorageError(f"Record {key_column}={key_value} not found in {sheet_name}.")

            for k, v in updates.items():
                if k in headers:
                    current_record[k] = _normalize_cell(v)

            updated_row = [_normalize_cell(current_record.get(col, "")) for col in headers]
            update_range = f"{sheet_name}!A{target_row_number}:{end_col}{target_row_number}"
            self._execute_with_retry(
                lambda: self._get_service()
                .spreadsheets()
                .values()
                .update(
                    spreadsheetId=self.settings.google_spreadsheet_id,
                    range=update_range,
                    valueInputOption="RAW",
                    body={"values": [updated_row]},
                )
                .execute()
            )
            self._invalidate_cache(sheet_name)
            return dict(zip(headers, updated_row))

    def find_rows(self, sheet_name: str, **filters: Any) -> List[Dict[str, str]]:
        records = self.get_all_records(sheet_name)
        if not filters:
            return records
        normalized_filters = {k: _normalize_cell(v) for k, v in filters.items() if v is not None}
        return [
            row
            for row in records
            if all(row.get(k, "") == v for k, v in normalized_filters.items())
        ]


class InMemorySheetRepository(BaseSheetRepository):
    """Thread-safe in-memory worksheet repository mirroring GoogleSheetsClient behavior for testing."""

    def __init__(self) -> None:
        self._sheets: Dict[str, List[Dict[str, str]]] = {
            name: [] for name in WORKSHEET_SCHEMAS
        }

    def ensure_worksheets_exist(self) -> List[str]:
        created: List[str] = []
        for name in WORKSHEET_SCHEMAS:
            if name not in self._sheets:
                self._sheets[name] = []
                created.append(name)
        return created

    def get_all_records(self, sheet_name: str) -> List[Dict[str, str]]:
        if sheet_name not in WORKSHEET_SCHEMAS:
            raise SheetsStorageError(f"Unknown worksheet '{sheet_name}'.")
        with concurrency_manager.acquire(f"sheet:{sheet_name}"):
            return [dict(row) for row in self._sheets.get(sheet_name, [])]

    def append_row(self, sheet_name: str, row_data: Dict[str, Any]) -> Dict[str, str]:
        if sheet_name not in WORKSHEET_SCHEMAS:
            raise SheetsStorageError(f"Unknown worksheet '{sheet_name}'.")
        headers = WORKSHEET_SCHEMAS[sheet_name]
        with concurrency_manager.acquire(f"sheet:{sheet_name}"):
            normalized = {col: _normalize_cell(row_data.get(col, "")) for col in headers}
            self._sheets.setdefault(sheet_name, []).append(normalized)
            return dict(normalized)

    def update_row_by_key(
        self,
        sheet_name: str,
        key_column: str,
        key_value: str,
        updates: Dict[str, Any],
    ) -> Dict[str, str]:
        if sheet_name not in WORKSHEET_SCHEMAS:
            raise SheetsStorageError(f"Unknown worksheet '{sheet_name}'.")
        headers = WORKSHEET_SCHEMAS[sheet_name]
        if key_column not in headers:
            raise SheetsStorageError(f"Column '{key_column}' not in worksheet '{sheet_name}'.")
        with concurrency_manager.acquire(f"sheet:{sheet_name}"):
            for row in self._sheets.get(sheet_name, []):
                if row.get(key_column) == str(key_value):
                    for k, v in updates.items():
                        if k in headers:
                            row[k] = _normalize_cell(v)
                    return dict(row)
        raise SheetsStorageError(f"Record {key_column}={key_value} not found in {sheet_name}.")

    def find_rows(self, sheet_name: str, **filters: Any) -> List[Dict[str, str]]:
        records = self.get_all_records(sheet_name)
        if not filters:
            return records
        normalized_filters = {k: _normalize_cell(v) for k, v in filters.items() if v is not None}
        return [
            row
            for row in records
            if all(row.get(k, "") == v for k, v in normalized_filters.items())
        ]
