from email.message import EmailMessage
import logging
import smtplib
import socket
import ssl
from typing import Dict, List, Optional

import httpx

from app.core.config import Settings
from app.schemas.notification import NotificationResponse, NotificationStatus
from app.services.common import new_id, utc_now_iso
from app.storage.sheets_client import BaseSheetRepository
from app.storage.sheets_schema import SHEET_NOTIFICATIONS

logger = logging.getLogger(__name__)


class EmailDeliveryResult:
    def __init__(self, notification: NotificationResponse, delivered: bool, error: str = "") -> None:
        self.notification = notification
        self.delivered = delivered
        self.error = error


class EmailService:
    """Sends patient notifications via Resend HTTPS API (production) or SMTP (local dev) and tracks status.

    A notification is NEVER recorded as SENT unless the email transport confirms acceptance.
    """

    def __init__(self, repo: BaseSheetRepository, settings: Settings) -> None:
        self.repo = repo
        self.settings = settings

    @staticmethod
    def _connect_ipv4_socket(host: str, port: int, timeout: int) -> socket.socket:
        """Resolve IPv4 addresses first to avoid [Errno 101] on IPv4-only containers."""
        last_err: Optional[OSError] = None
        for family in (socket.AF_INET, socket.AF_UNSPEC):
            try:
                infos = socket.getaddrinfo(host, port, family, socket.SOCK_STREAM)
            except OSError as exc:
                last_err = exc
                continue
            for af, socktype, proto, _, sa in infos:
                sock: Optional[socket.socket] = None
                try:
                    sock = socket.socket(af, socktype, proto)
                    sock.settimeout(timeout)
                    sock.connect(sa)
                    return sock
                except OSError as exc:
                    last_err = exc
                    if sock is not None:
                        sock.close()
        if last_err is not None:
            raise last_err
        raise OSError(f"Unable to resolve SMTP host {host}:{port}")

    def _send_via_starttls(self, host: str, port: int, msg: EmailMessage) -> None:
        connect_fn = self._connect_ipv4_socket

        class _IPv4SMTP(smtplib.SMTP):
            def _get_socket(self, target_host, target_port, timeout):
                return connect_fn(target_host, target_port, timeout)

        with _IPv4SMTP(host, port, timeout=self.settings.smtp_timeout_seconds) as server:
            server.ehlo()
            server.starttls(context=ssl.create_default_context())
            server.ehlo()
            server.login(self.settings.smtp_user, self.settings.smtp_password)
            refused = server.send_message(msg)
            if refused:
                raise RuntimeError(f"SMTP server refused recipients: {refused}")

    def _send_via_ssl(self, host: str, port: int, msg: EmailMessage) -> None:
        connect_fn = self._connect_ipv4_socket
        tls_ctx = ssl.create_default_context()

        class _IPv4SMTPSSL(smtplib.SMTP_SSL):
            def _get_socket(self, target_host, target_port, timeout):
                sock = connect_fn(target_host, target_port, timeout)
                return self.context.wrap_socket(sock, server_hostname=target_host)

        with _IPv4SMTPSSL(
            host,
            port,
            timeout=self.settings.smtp_timeout_seconds,
            context=tls_ctx,
        ) as server:
            server.ehlo()
            server.login(self.settings.smtp_user, self.settings.smtp_password)
            refused = server.send_message(msg)
            if refused:
                raise RuntimeError(f"SMTP server refused recipients: {refused}")

    def _send_via_resend(self, recipient_email: str, subject: str, body: str) -> None:
        from_addr = (self.settings.resend_from_email or "").strip()
        if not from_addr:
            raise RuntimeError("RESEND_FROM_EMAIL must be configured when RESEND_API_KEY is set.")
        sender = (
            from_addr
            if ("<" in from_addr and ">" in from_addr)
            else f"{self.settings.smtp_from_name} <{from_addr}>"
        )
        headers = {
            "Authorization": f"Bearer {self.settings.resend_api_key.strip()}",
            "Content-Type": "application/json",
        }
        payload = {
            "from": sender,
            "to": [recipient_email],
            "subject": subject,
            "text": body,
        }
        last_error: Optional[Exception] = None
        for attempt in range(2):
            try:
                resp = httpx.post(
                    "https://api.resend.com/emails",
                    headers=headers,
                    json=payload,
                    timeout=self.settings.smtp_timeout_seconds,
                )
            except (httpx.TimeoutException, httpx.TransportError) as exc:
                last_error = exc
                if attempt == 0:
                    continue
                raise RuntimeError(f"Resend API network error: {exc}") from exc

            if resp.status_code in {429, 500, 502, 503, 504} and attempt == 0:
                last_error = RuntimeError(f"Resend API transient HTTP {resp.status_code}")
                continue
            if resp.status_code >= 400:
                raise RuntimeError(f"Resend API returned HTTP {resp.status_code}: {resp.text[:200]}")
            return
        if last_error is not None:
            raise RuntimeError(f"Resend API delivery failed: {last_error}") from last_error

    def _send_via_brevo(self, recipient_email: str, subject: str, body: str) -> None:
        if not self.settings.smtp_user:
            raise RuntimeError("Sender email (SMTP_USER) must be set when using BREVO_API_KEY.")
        resp = httpx.post(
            "https://api.brevo.com/v3/smtp/email",
            headers={
                "api-key": self.settings.brevo_api_key,
                "Content-Type": "application/json",
            },
            json={
                "sender": {
                    "name": self.settings.smtp_from_name,
                    "email": self.settings.smtp_user,
                },
                "to": [{"email": recipient_email}],
                "subject": subject,
                "textContent": body,
            },
            timeout=self.settings.smtp_timeout_seconds,
        )
        if resp.status_code >= 400:
            raise RuntimeError(f"Brevo API returned HTTP {resp.status_code}: {resp.text[:200]}")

    def _send_via_webhook(self, recipient_email: str, subject: str, body: str) -> None:
        payload = {
            "to": recipient_email,
            "subject": subject,
            "body": body,
            "from_name": self.settings.smtp_from_name,
        }
        if self.settings.email_webhook_secret:
            payload["secret"] = self.settings.email_webhook_secret
        resp = httpx.post(
            self.settings.email_webhook_url,
            json=payload,
            follow_redirects=True,
            timeout=self.settings.smtp_timeout_seconds,
        )
        if resp.status_code >= 400:
            raise RuntimeError(f"Email webhook returned HTTP {resp.status_code}: {resp.text[:200]}")

    def _send_via_smtp(self, recipient_email: str, subject: str, body: str) -> None:
        if self.settings.resend_api_key:
            self._send_via_resend(recipient_email, subject, body)
            return

        if self.settings.brevo_api_key:
            self._send_via_brevo(recipient_email, subject, body)
            return

        if self.settings.email_webhook_url:
            self._send_via_webhook(recipient_email, subject, body)
            return

        if not self.settings.smtp_user or not self.settings.smtp_password:
            raise RuntimeError(
                "Email delivery is not configured (set RESEND_API_KEY + RESEND_FROM_EMAIL for production or SMTP_USER / SMTP_PASSWORD for local dev)."
            )

        msg = EmailMessage()
        msg["Subject"] = subject
        msg["From"] = f"{self.settings.smtp_from_name} <{self.settings.smtp_user}>"
        msg["To"] = recipient_email
        msg.set_content(body)

        host = self.settings.smtp_host
        port = self.settings.smtp_port

        if port == 465:
            self._send_via_ssl(host, port, msg)
            return

        try:
            self._send_via_starttls(host, port, msg)
        except OSError as primary_exc:
            logger.warning(
                "STARTTLS %s:%s failed (%s); falling back to SMTP_SSL on port 465.",
                host,
                port,
                primary_exc,
            )
            try:
                self._send_via_ssl(host, 465, msg)
            except Exception as ssl_exc:
                raise RuntimeError(
                    f"SMTP connection failed on port {port} ({primary_exc}) and SSL port 465 ({ssl_exc})."
                ) from ssl_exc

    def send_and_track(
        self,
        *,
        recipient_email: str,
        recipient_type: str = "PATIENT",
        patient_id: str = "",
        appointment_id: str = "",
        event_type: str,
        subject: str,
        body: str,
    ) -> EmailDeliveryResult:
        notification_id = new_id("ntf")
        created_at = utc_now_iso()
        preview = body.replace("\n", " ").strip()[:240]

        row = self.repo.append_row(
            SHEET_NOTIFICATIONS,
            {
                "notification_id": notification_id,
                "recipient_email": recipient_email,
                "recipient_type": recipient_type,
                "patient_id": patient_id,
                "appointment_id": appointment_id,
                "event_type": event_type,
                "subject": subject,
                "body_preview": preview,
                "status": NotificationStatus.PENDING.value,
                "error_message": "",
                "sent_at": "",
                "created_at": created_at,
            },
        )

        try:
            self._send_via_smtp(recipient_email, subject, body)
            sent_at = utc_now_iso()
            row = self.repo.update_row_by_key(
                SHEET_NOTIFICATIONS,
                "notification_id",
                notification_id,
                {
                    "status": NotificationStatus.SENT.value,
                    "error_message": "",
                    "sent_at": sent_at,
                },
            )
            return EmailDeliveryResult(
                notification=self._to_schema(row),
                delivered=True,
            )
        except Exception as exc:
            err_msg = str(exc)[:400]
            logger.warning("Email delivery failed for %s (%s): %s", recipient_email, event_type, err_msg)
            row = self.repo.update_row_by_key(
                SHEET_NOTIFICATIONS,
                "notification_id",
                notification_id,
                {
                    "status": NotificationStatus.FAILED.value,
                    "error_message": err_msg,
                    "sent_at": "",
                },
            )
            return EmailDeliveryResult(
                notification=self._to_schema(row),
                delivered=False,
                error=err_msg,
            )

    def list_notifications(
        self,
        *,
        patient_id: Optional[str] = None,
        appointment_id: Optional[str] = None,
    ) -> List[NotificationResponse]:
        filters: Dict[str, str] = {}
        if patient_id:
            filters["patient_id"] = patient_id
        if appointment_id:
            filters["appointment_id"] = appointment_id
        rows = self.repo.find_rows(SHEET_NOTIFICATIONS, **filters)
        rows.sort(key=lambda r: r.get("created_at", ""), reverse=True)
        return [self._to_schema(r) for r in rows]

    @staticmethod
    def _to_schema(row: Dict[str, str]) -> NotificationResponse:
        return NotificationResponse(
            notification_id=row["notification_id"],
            recipient_email=row["recipient_email"],
            recipient_type=row["recipient_type"],
            patient_id=row["patient_id"],
            appointment_id=row["appointment_id"],
            event_type=row["event_type"],
            subject=row["subject"],
            body_preview=row["body_preview"],
            status=NotificationStatus(row["status"]),
            error_message=row["error_message"],
            sent_at=row["sent_at"],
            created_at=row["created_at"],
        )
