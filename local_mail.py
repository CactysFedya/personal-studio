"""Decode a user-selected EML file without fetching or rendering remote resources."""
from email import policy
from email.parser import BytesParser

from fastapi import APIRouter, HTTPException, Request

router = APIRouter()
LIMIT = 262144


@router.post("/api/mail/decode")
async def decode_mail(request: Request) -> dict[str, str]:
    content = bytearray()
    async for chunk in request.stream():
        if len(content) + len(chunk) > LIMIT:
            raise HTTPException(413, "EML exceeds 256 KiB")
        content.extend(chunk)
    try:
        msg = BytesParser(policy=policy.default).parsebytes(bytes(content))
        if not (msg.get("From") or msg.get("Subject")):
            raise ValueError("Missing mail headers")
        text = msg.get_body(preferencelist=("plain",))
        if not text:
            raise ValueError("Missing plain text")
        return {
            "sender": str(msg.get("From", ""))[:500],
            "recipient": str(msg.get("To", ""))[:500],
            "subject": str(msg.get("Subject", "")).strip()[:500] or "Без темы",
            "sent": str(msg.get("Date", ""))[:128],
            "body": text.get_content(),
        }
    except (ValueError, KeyError, TypeError, RecursionError, UnicodeError) as exc:
        raise HTTPException(422, "Invalid mail or no plain text") from exc
