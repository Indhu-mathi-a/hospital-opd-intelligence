"""Initialize all approved Google Sheets worksheets and optional bootstrap Hospital Admin account."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.core.config import get_settings
from app.dependencies import build_default_container


def main() -> None:
    settings = get_settings()
    container = build_default_container(settings)

    print("Verifying Google Sheets worksheets...")
    created = container.repo.ensure_worksheets_exist()
    if created:
        print(f"Created missing worksheets: {', '.join(created)}")
    else:
        print("All 10 approved worksheets already exist and headers are verified.")

    admin_id = container.auth.ensure_bootstrap_admin()
    if admin_id:
        print(f"Created bootstrap Hospital Admin account: {admin_id} ({settings.bootstrap_admin_email})")
    else:
        print("Bootstrap admin already exists or BOOTSTRAP_ADMIN_EMAIL/PASSWORD not configured.")


if __name__ == "__main__":
    main()
