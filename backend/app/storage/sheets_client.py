from collections import OrderedDict
import json
import logging
import threading
import time
from abc import ABC, abstractmethod
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Sequence, Tuple, TypeVar
from urllib.parse import quote

import google.auth.transport.requests
from google.oauth2 import service_account
from googleapiclient.errors import HttpError
import httpx

from app.core.config import Settings
from app.core.locks import concurrency_manager
from app.storage.sheets_schema import (
    PRIMARY_KEY_COLUMNS,
    SHEET_AUDIT_LOG,
    SHEET_DEPARTMENTS,
    SHEET_DOCTORS,
    SHEET_SHIFTS,
    SHEET_STAFF,
    WORKSHEET_SCHEMAS,
)

logger = logging.getLogger(__name__)
T = TypeVar("T")

SCOPES = ["https://www.googleapis.com/auth/spreadsheets"]
SHEETS_API_BASE = "https://sheets.googleapis.com/v4/spreadsheets"

# Small directory/config worksheets needed on startup; operational/log tabs are lazy-loaded.
CORE_PRELOAD_WORKSHEETS: Tuple[str, ...] = (
    SHEET_DEPARTMENTS,
    SHEET_DOCTORS,
    SHEET_SHIFTS,
    SHEET_STAFF,
)

# High-growth append-only logs are excluded from in-memory read caching by default.
DEFAULT_UNCACHEABLE_SHEETS: Tuple[str, ...] = (SHEET_AUDIT_LOG,)


class SheetsStorageError(RuntimeError):
    """Raised when Google Sheets communication or schema validation fails."""


class _TransientSheetsHTTPError(RuntimeError):
    """Internal retryable error raised for transient Google Sheets HTTP responses."""

    def __init__(self, status_code: int, message: str) -> None:
        self.status_code = status_code
        super().__init__(message)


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

    def close(self) -> None:
        """Release any underlying HTTP transport resources."""


class GoogleSheetsClient(BaseSheetRepository):
    """Production Google Sheets API v4 repository with bounded LRU read cache and lightweight REST transport."""

    def __init__(
        self,
        settings: Settings,
        max_retries: int = 3,
        http_timeout: int = 10,
        read_cache_ttl: float = 30.0,
        max_cache_entries: int = 8,
        max_cache_rows_per_sheet: int = 2500,
        uncacheable_sheets: Sequence[str] = DEFAULT_UNCACHEABLE_SHEETS,
    ) -> None:
        self.settings = settings
        self.max_retries = max_retries
        self.http_timeout = http_timeout
        self.read_cache_ttl = read_cache_ttl
        self.max_cache_entries = max_cache_entries
        self.max_cache_rows_per_sheet = max_cache_rows_per_sheet
        self.uncacheable_sheets = set(uncacheable_sheets)
        # Optional test/script override for googleapiclient Resource; production uses lightweight httpx REST.
        self._service = None
        self._thread_local = threading.local()
        self._auth_lock = threading.Lock()
        self._credentials = None
        self._auth_request = None
        self._http_lock = threading.Lock()
        self._http_client: Optional[httpx.Client] = None
        self._cache: "OrderedDict[str, Tuple[float, List[Dict[str, str]]]]" = OrderedDict()
        self._cache_lock = threading.Lock()

    def close(self) -> None:
        with self._http_lock:
            if self._http_client is not None and not self._http_client.is_closed:
                self._http_client.close()
                self._http_client = None

    def get_cache_stats(self) -> Dict[str, Any]:
        with self._cache_lock:
            now = time.monotonic()
            active_entries = 0
            total_rows = 0
            if self.read_cache_ttl > 0:
                expired = [
                    k
                    for k, (cached_at, _) in self._cache.items()
                    if now - cached_at >= self.read_cache_ttl
                ]
                for k in expired:
                    self._cache.pop(k, None)
                active_entries = len(self._cache)
                total_rows = sum(len(rows) for _, rows in self._cache.values())
            return {
                "entries": active_entries,
                "max_entries": self.max_cache_entries,
                "total_rows": total_rows,
                "max_rows_per_sheet": self.max_cache_rows_per_sheet,
                "ttl_seconds": self.read_cache_ttl,
            }

    def _should_cache_sheet(self, sheet_name: str, row_count: Optional[int] = None) -> bool:
        if self.read_cache_ttl <= 0 or self.max_cache_entries <= 0:
            return False
        if sheet_name in self.uncacheable_sheets:
            return False
        if (
            row_count is not None
            and self.max_cache_rows_per_sheet > 0
            and row_count > self.max_cache_rows_per_sheet
        ):
            return False
        return True

    def _get_cached_records(self, sheet_name: str) -> Optional[List[Dict[str, str]]]:
        if not self._should_cache_sheet(sheet_name):
            return None
        with self._cache_lock:
            entry = self._cache.get(sheet_name)
            if not entry:
                return None
            cached_at, rows = entry
            if time.monotonic() - cached_at >= self.read_cache_ttl:
                self._cache.pop(sheet_name, None)
                return None
            self._cache.move_to_end(sheet_name)
            return [dict(r) for r in rows]

    def _find_cached_rows(
        self, sheet_name: str, normalized_filters: Dict[str, str]
    ) -> Optional[List[Dict[str, str]]]:
        """Filter directly over cached rows so non-matching rows are not copied."""
        if not self._should_cache_sheet(sheet_name):
            return None
        with self._cache_lock:
            entry = self._cache.get(sheet_name)
            if not entry:
                return None
            cached_at, rows = entry
            if time.monotonic() - cached_at >= self.read_cache_ttl:
                self._cache.pop(sheet_name, None)
                return None
            self._cache.move_to_end(sheet_name)
            if not normalized_filters:
                return [dict(r) for r in rows]
            return [
                dict(row)
                for row in rows
                if all(row.get(k, "") == v for k, v in normalized_filters.items())
            ]

    def _set_cached_records(self, sheet_name: str, records: List[Dict[str, str]]) -> None:
        if not self._should_cache_sheet(sheet_name, row_count=len(records)):
            with self._cache_lock:
                self._cache.pop(sheet_name, None)
            return
        with self._cache_lock:
            self._cache[sheet_name] = (time.monotonic(), records)
            self._cache.move_to_end(sheet_name)
            while len(self._cache) > self.max_cache_entries:
                self._cache.popitem(last=False)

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

    def _get_access_token(self, force_refresh: bool = False) -> str:
        if not self.settings.google_spreadsheet_id:
            raise SheetsStorageError("GOOGLE_SPREADSHEET_ID is not configured.")
        with self._auth_lock:
            if self._credentials is None:
                self._credentials = self._load_credentials()
            if force_refresh or not self._credentials.valid or self._credentials.expired:
                if self._auth_request is None:
                    self._auth_request = google.auth.transport.requests.Request()
                self._credentials.refresh(self._auth_request)
            token = self._credentials.token
            if not token:
                raise SheetsStorageError("Unable to obtain Google OAuth access token.")
            return token

    def _get_http_client(self) -> httpx.Client:
        with self._http_lock:
            if self._http_client is None or self._http_client.is_closed:
                self._http_client = httpx.Client(
                    timeout=self.http_timeout,
                    limits=httpx.Limits(max_connections=12, max_keepalive_connections=6),
                )
            return self._http_client

    def _reset_http_client(self) -> None:
        with self._http_lock:
            if self._http_client is not None and not self._http_client.is_closed:
                try:
                    self._http_client.close()
                except Exception:
                    pass
            self._http_client = None

    def _rest_request(
        self,
        method: str,
        path: str = "",
        *,
        params: Any = None,
        json_body: Any = None,
    ) -> Dict[str, Any]:
        spreadsheet_id = self.settings.google_spreadsheet_id
        if not spreadsheet_id:
            raise SheetsStorageError("GOOGLE_SPREADSHEET_ID is not configured.")
        url = f"{SHEETS_API_BASE}/{quote(spreadsheet_id, safe='')}{path}"
        client = self._get_http_client()

        for auth_attempt in range(2):
            token = self._get_access_token(force_refresh=(auth_attempt == 1))
            resp = client.request(
                method,
                url,
                params=params,
                json=json_body,
                headers={"Authorization": f"Bearer {token}"},
            )
            if resp.status_code == 401 and auth_attempt == 0:
                continue
            if resp.status_code in {429, 500, 502, 503, 504}:
                raise _TransientSheetsHTTPError(
                    resp.status_code,
                    f"Google Sheets API error (status={resp.status_code}): {resp.text[:240]}",
                )
            if resp.status_code >= 400:
                raise SheetsStorageError(
                    f"Google Sheets API error (status={resp.status_code}): {resp.text[:240]}"
                )
            return resp.json() if resp.content else {}

        raise SheetsStorageError("Google Sheets authentication failed.")

    def _get_service(self):
        """Legacy googleapiclient Resource accessor kept for utility scripts and injected test doubles."""
        if not self.settings.google_spreadsheet_id:
            raise SheetsStorageError("GOOGLE_SPREADSHEET_ID is not configured.")
        if self._service is not None:
            return self._service
        service = getattr(self._thread_local, "service", None)
        if service is None:
            import google_auth_httplib2
            import httplib2
            from googleapiclient.discovery import build

            with self._auth_lock:
                if self._credentials is None:
                    self._credentials = self._load_credentials()
                creds = self._credentials
            authed_http = google_auth_httplib2.AuthorizedHttp(
                creds, http=httplib2.Http(timeout=self.http_timeout)
            )
            service = build("sheets", "v4", http=authed_http, cache_discovery=False)
            self._thread_local.service = service
        return service

    def _reset_thread_service(self) -> None:
        if self._service is None:
            self._reset_http_client()
            if hasattr(self._thread_local, "service"):
                try:
                    del self._thread_local.service
                except AttributeError:
                    pass

    def _execute_with_retry(self, fn: Callable[[], T]) -> T:
        delay = 0.6
        for attempt in range(1, self.max_retries + 1):
            try:
                return fn()
            except _TransientSheetsHTTPError as exc:
                if attempt < self.max_retries:
                    logger.warning(
                        "Transient Google Sheets API error (%s), retrying in %.1fs...",
                        exc.status_code,
                        delay,
                    )
                    time.sleep(delay)
                    delay *= 2
                    continue
                raise SheetsStorageError(str(exc)) from exc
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
            if self._service is not None:
                return self._ensure_worksheets_with_service()
            return self._ensure_worksheets_via_rest()

    def _ensure_worksheets_via_rest(self) -> List[str]:
        meta = self._execute_with_retry(
            lambda: self._rest_request(
                "GET",
                params={"includeGridData": "false", "fields": "sheets.properties.title"},
            )
        )
        existing_titles = {
            sheet["properties"]["title"] for sheet in meta.get("sheets", [])
        }

        created: List[str] = []
        missing = [title for title in WORKSHEET_SCHEMAS if title not in existing_titles]
        if missing:
            requests = [{"addSheet": {"properties": {"title": title}}} for title in missing]
            self._execute_with_retry(
                lambda: self._rest_request("POST", ":batchUpdate", json_body={"requests": requests})
            )
            created.extend(missing)

        header_ranges = [
            f"{title}!A1:{_col_index_to_letter(len(headers))}1"
            for title, headers in WORKSHEET_SCHEMAS.items()
        ]
        batch_headers = self._execute_with_retry(
            lambda: self._rest_request(
                "GET",
                "/values:batchGet",
                params=[("ranges", r) for r in header_ranges],
            )
        )
        value_ranges = batch_headers.get("valueRanges", [])

        for idx, (title, headers) in enumerate(WORKSHEET_SCHEMAS.items()):
            range_name = header_ranges[idx]
            existing_values = (
                value_ranges[idx].get("values", []) if idx < len(value_ranges) else []
            )
            if existing_values and existing_values[0] != headers:
                current_hdr = existing_values[0]
                if len(current_hdr) > len(headers) or headers[: len(current_hdr)] != current_hdr:
                    raise SheetsStorageError(
                        f"Cannot safely migrate worksheet '{title}' header: existing columns {current_hdr} are not a prefix of {headers}."
                    )
            if not existing_values or existing_values[0] != headers:
                encoded = quote(range_name, safe="!:")
                self._execute_with_retry(
                    lambda e=encoded, h=headers: self._rest_request(
                        "PUT",
                        f"/values/{e}",
                        params={"valueInputOption": "RAW"},
                        json_body={"values": [h]},
                    )
                )

        self._invalidate_cache()
        return created

    def _ensure_worksheets_with_service(self) -> List[str]:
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

    def preload_all_sheets(
        self,
        sheet_names: Optional[Sequence[str]] = None,
        *,
        include_cold_sheets: bool = False,
    ) -> int:
        """Warm the read cache for hot worksheets in a single Google Sheets batchGet call.

        By default loads only CORE_PRELOAD_WORKSHEETS (Departments, Doctors, Shifts, Staff)
        to minimize memory usage and startup bandwidth, leaving historical/log tabs lazy-loaded.
        """
        if self.read_cache_ttl <= 0 or self.max_cache_entries <= 0:
            return 0

        if sheet_names is not None:
            requested = list(sheet_names)
        elif include_cold_sheets:
            requested = list(WORKSHEET_SCHEMAS.keys())
        else:
            requested = list(CORE_PRELOAD_WORKSHEETS)

        target_sheets = [
            name
            for name in requested
            if self._validate_sheet_name(name) and self._should_cache_sheet(name)
        ]
        if not target_sheets:
            return 0

        with concurrency_manager.acquire("sheets:batch_preload"):
            ranges = [
                f"{name}!A:{_col_index_to_letter(len(WORKSHEET_SCHEMAS[name]))}"
                for name in target_sheets
            ]
            if self._service is not None:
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
            else:
                resp = self._execute_with_retry(
                    lambda: self._rest_request(
                        "GET",
                        "/values:batchGet",
                        params=[("ranges", r) for r in ranges],
                    )
                )

            value_ranges = resp.get("valueRanges", [])
            loaded = 0
            for idx, sheet_name in enumerate(target_sheets):
                values = value_ranges[idx].get("values", []) if idx < len(value_ranges) else []
                records = self._parse_sheet_values(WORKSHEET_SCHEMAS[sheet_name], values)
                self._set_cached_records(sheet_name, records)
                loaded += 1
            return loaded

    def _fetch_sheet_records(self, sheet_name: str, headers: List[str]) -> List[Dict[str, str]]:
        end_col = _col_index_to_letter(len(headers))
        range_name = f"{sheet_name}!A:{end_col}"
        if self._service is not None:
            resp = self._execute_with_retry(
                lambda: self._get_service()
                .spreadsheets()
                .values()
                .get(spreadsheetId=self.settings.google_spreadsheet_id, range=range_name)
                .execute()
            )
        else:
            encoded = quote(range_name, safe="!:")
            resp = self._execute_with_retry(
                lambda: self._rest_request("GET", f"/values/{encoded}")
            )
        return self._parse_sheet_values(headers, resp.get("values", []))

    def get_all_records(self, sheet_name: str) -> List[Dict[str, str]]:
        headers = self._validate_sheet_name(sheet_name)
        cached = self._get_cached_records(sheet_name)
        if cached is not None:
            return cached

        with concurrency_manager.acquire(f"sheet_read:{sheet_name}"):
            cached = self._get_cached_records(sheet_name)
            if cached is not None:
                return cached

            records = self._fetch_sheet_records(sheet_name, headers)
            if self._should_cache_sheet(sheet_name, row_count=len(records)):
                self._set_cached_records(sheet_name, records)
                return [dict(r) for r in records]
            return records

    def append_row(self, sheet_name: str, row_data: Dict[str, Any]) -> Dict[str, str]:
        headers = self._validate_sheet_name(sheet_name)
        with concurrency_manager.acquire(f"sheet:{sheet_name}"):
            ordered_row = [_normalize_cell(row_data.get(col, "")) for col in headers]
            end_col = _col_index_to_letter(len(headers))
            range_name = f"{sheet_name}!A:{end_col}"
            if self._service is not None:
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
            else:
                encoded = quote(range_name, safe="!:")
                self._execute_with_retry(
                    lambda: self._rest_request(
                        "POST",
                        f"/values/{encoded}:append",
                        params={"valueInputOption": "RAW", "insertDataOption": "INSERT_ROWS"},
                        json_body={"values": [ordered_row]},
                    )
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
            if self._service is not None:
                return self._update_row_with_service(
                    sheet_name, headers, key_column, key_value, updates
                )
            return self._update_row_via_rest(
                sheet_name, headers, key_column, key_value, updates
            )

    def _update_row_via_rest(
        self,
        sheet_name: str,
        headers: List[str],
        key_column: str,
        key_value: str,
        updates: Dict[str, Any],
    ) -> Dict[str, str]:
        """Locate and update a single row without downloading all columns for non-matching rows."""
        key_col_letter = _col_index_to_letter(headers.index(key_column) + 1)
        end_col = _col_index_to_letter(len(headers))
        header_range = f"{sheet_name}!1:1"
        key_range = f"{sheet_name}!{key_col_letter}:{key_col_letter}"

        lookup_resp = self._execute_with_retry(
            lambda: self._rest_request(
                "GET",
                "/values:batchGet",
                params=[("ranges", header_range), ("ranges", key_range)],
            )
        )
        value_ranges = lookup_resp.get("valueRanges", [])
        header_values = value_ranges[0].get("values", []) if len(value_ranges) > 0 else []
        key_values = value_ranges[1].get("values", []) if len(value_ranges) > 1 else []
        sheet_headers = header_values[0] if header_values else headers

        # Confirm key_column index matches header order if columns were ordered differently
        if key_column in sheet_headers and sheet_headers.index(key_column) != headers.index(key_column):
            actual_letter = _col_index_to_letter(sheet_headers.index(key_column) + 1)
            encoded_col = quote(f"{sheet_name}!{actual_letter}:{actual_letter}", safe="!:")
            col_resp = self._execute_with_retry(
                lambda: self._rest_request("GET", f"/values/{encoded_col}")
            )
            key_values = col_resp.get("values", [])

        if len(key_values) <= 1:
            raise SheetsStorageError(f"Record {key_column}={key_value} not found in {sheet_name}.")

        target_row_number: Optional[int] = None
        target_str = str(key_value)
        for row_idx, cell_list in enumerate(key_values[1:], start=2):
            cell_val = str(cell_list[0]) if cell_list else ""
            if cell_val == target_str:
                target_row_number = row_idx
                break

        if target_row_number is None:
            raise SheetsStorageError(f"Record {key_column}={key_value} not found in {sheet_name}.")

        row_range = f"{sheet_name}!A{target_row_number}:{end_col}{target_row_number}"
        encoded_row = quote(row_range, safe="!:")
        row_resp = self._execute_with_retry(
            lambda: self._rest_request("GET", f"/values/{encoded_row}")
        )
        raw_rows = row_resp.get("values", [])
        raw_row = raw_rows[0] if raw_rows else []

        current_record = {
            col: (str(raw_row[i]) if i < len(raw_row) else "")
            for i, col in enumerate(sheet_headers)
        }
        for k, v in updates.items():
            if k in headers:
                current_record[k] = _normalize_cell(v)

        updated_row = [_normalize_cell(current_record.get(col, "")) for col in headers]
        self._execute_with_retry(
            lambda: self._rest_request(
                "PUT",
                f"/values/{encoded_row}",
                params={"valueInputOption": "RAW"},
                json_body={"values": [updated_row]},
            )
        )
        self._invalidate_cache(sheet_name)
        return dict(zip(headers, updated_row))

    def _update_row_with_service(
        self,
        sheet_name: str,
        headers: List[str],
        key_column: str,
        key_value: str,
        updates: Dict[str, Any],
    ) -> Dict[str, str]:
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
        headers = self._validate_sheet_name(sheet_name)
        normalized_filters = {k: _normalize_cell(v) for k, v in filters.items() if v is not None}

        cached_matches = self._find_cached_rows(sheet_name, normalized_filters)
        if cached_matches is not None:
            return cached_matches

        with concurrency_manager.acquire(f"sheet_read:{sheet_name}"):
            cached_matches = self._find_cached_rows(sheet_name, normalized_filters)
            if cached_matches is not None:
                return cached_matches

            records = self._fetch_sheet_records(sheet_name, headers)
            if self._should_cache_sheet(sheet_name, row_count=len(records)):
                self._set_cached_records(sheet_name, records)
                if not normalized_filters:
                    return [dict(r) for r in records]
                return [
                    dict(row)
                    for row in records
                    if all(row.get(k, "") == v for k, v in normalized_filters.items())
                ]

            if not normalized_filters:
                return records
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
