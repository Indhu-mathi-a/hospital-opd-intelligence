from contextlib import asynccontextmanager
import gc
import logging
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.core.config import get_settings
from app.dependencies import build_default_container
from app.routers import (
    admin,
    appointments,
    auth,
    notifications,
    patients,
    queue,
    reports,
    schedule_changes,
    staffing,
)
from app.storage.sheets_client import CORE_PRELOAD_WORKSHEETS, SheetsStorageError

logger = logging.getLogger(__name__)


def create_app(*, container=None) -> FastAPI:
    settings = get_settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        if container is not None:
            app.state.container = container
        elif getattr(app.state, "container", None) is None:
            app.state.container = build_default_container(settings)

        active_container = app.state.container
        # Ensure Google Sheets tabs exist if credentials are configured
        if settings.google_spreadsheet_id and (
            settings.google_service_account_file or settings.google_service_account_json
        ):
            try:
                active_container.repo.ensure_worksheets_exist()
                active_container.auth.ensure_bootstrap_admin()
                if hasattr(active_container.repo, "preload_all_sheets"):
                    active_container.repo.preload_all_sheets(
                        sheet_names=CORE_PRELOAD_WORKSHEETS
                    )
                gc.collect()
            except SheetsStorageError as exc:
                logger.warning("Skipping startup Google Sheets sync: %s", exc)
        try:
            yield
        finally:
            if hasattr(active_container.repo, "close"):
                active_container.repo.close()

    application = FastAPI(
        title=settings.app_name,
        description=(
            "Shared FastAPI backend for Hospital OPD Intelligence: "
            "Patient & Hospital Management APIs backed by Google Sheets and Resend/SMTP email."
        ),
        version="1.0.0",
        lifespan=lifespan,
    )

    if container is not None:
        application.state.container = container

    dev_origin_regex = (
        r"^https?://(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$"
        if settings.app_env == "development"
        else None
    )
    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins_list,
        allow_origin_regex=dev_origin_regex,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @application.exception_handler(SheetsStorageError)
    async def sheets_storage_exception_handler(request: Request, exc: SheetsStorageError):
        msg = str(exc)
        logger.error("SheetsStorageError handling %s %s: %s", request.method, request.url.path, msg)
        if "429" in msg or "RATE_LIMIT_EXCEEDED" in msg or "Quota exceeded" in msg:
            return JSONResponse(
                status_code=429,
                content={
                    "detail": "Google Sheets API read quota temporarily exceeded. Please wait a few seconds and retry."
                },
            )
        return JSONResponse(
            status_code=503,
            content={"detail": "Google Sheets storage is temporarily unavailable. Please try again shortly."},
        )

    @application.exception_handler(Exception)
    async def unhandled_exception_handler(request: Request, exc: Exception):
        logger.exception("Unhandled error handling %s %s: %s", request.method, request.url.path, exc)
        return JSONResponse(
            status_code=500,
            content={"detail": "An unexpected server error occurred. Please try again shortly."},
        )

    @application.api_route("/", methods=["GET", "HEAD"], tags=["Health"])
    def root():
        return {
            "service": settings.app_name,
            "status": "running",
            "storage": "google_sheets",
            "health": "/health",
            "docs": "/docs",
            "redoc": "/redoc",
        }

    @application.api_route("/health", methods=["GET", "HEAD"], tags=["Health"])
    def health_check(request: Request):
        active_container = getattr(request.app.state, "container", None)
        storage_configured = bool(
            settings.google_spreadsheet_id
            and (settings.google_service_account_file or settings.google_service_account_json)
        )
        payload = {
            "status": "ok",
            "service": settings.app_name,
            "environment": settings.app_env,
            "storage": "google_sheets",
            "storage_configured": storage_configured,
        }
        if active_container is not None and hasattr(active_container.repo, "get_cache_stats"):
            payload["cache"] = active_container.repo.get_cache_stats()
        return payload

    application.include_router(auth.router)
    application.include_router(admin.router)
    application.include_router(patients.router)
    application.include_router(appointments.router)
    application.include_router(queue.router)
    application.include_router(staffing.router)
    application.include_router(schedule_changes.router)
    application.include_router(notifications.router)
    application.include_router(reports.router)

    return application


app = create_app()
