from datetime import date
from typing import Optional
from fastapi import APIRouter, Depends, Query

from app.core.security import CurrentUser, UserRole, require_roles
from app.dependencies import ServiceContainer, get_container
from app.schemas.report import DashboardOverviewResponse, OperationalReportResponse

router = APIRouter(prefix="/api/v1/reports", tags=["Operational Reports & Analytics"])


@router.get("/operational", response_model=OperationalReportResponse)
def get_operational_report(
    report_date: Optional[str] = Query(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$"),
    actor: CurrentUser = Depends(require_roles(UserRole.ADMIN, UserRole.RECEPTIONIST)),
    container: ServiceContainer = Depends(get_container),
):
    return container.reports.get_operational_report(report_date or date.today().isoformat())


@router.get("/dashboard-overview", response_model=DashboardOverviewResponse)
def get_dashboard_overview(
    overview_date: Optional[str] = Query(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$"),
    actor: CurrentUser = Depends(
        require_roles(UserRole.ADMIN, UserRole.RECEPTIONIST, UserRole.DOCTOR)
    ),
    container: ServiceContainer = Depends(get_container),
):
    return container.reports.get_dashboard_overview(
        overview_date or date.today().isoformat(),
        actor,
    )
