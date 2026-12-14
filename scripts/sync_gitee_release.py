#!/usr/bin/env python3
"""Mirror a GitHub release (notes + installer assets) to Gitee.

Triggered by .github/workflows/sync-gitee.yml on release:published.
Idempotent: an existing release for the tag is updated, and assets that
are already attached are skipped — safe to re-run.

Required environment:
  GITEE_TOKEN   private token with `projects` scope
  GITEE_REPO    owner/repo on gitee.com (e.g. yanliang941225/MintMD)
  RELEASE_TAG   e.g. v0.4.9
Optional:
  RELEASE_NAME  release title (defaults to the tag)
  RELEASE_BODY  release notes (markdown)
  PRERELEASE    "true"/"false"
  ASSETS_DIR    directory of files to upload (default: gitee-assets)
"""

from __future__ import annotations

import json
import mimetypes
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
import uuid
from pathlib import Path

API = "https://gitee.com/api/v5"


def fail(msg: str) -> None:
    print(f"::error::{msg}")
    sys.exit(1)


def request(
    method: str,
    url: str,
    *,
    token: str,
    payload: dict | None = None,
    raw_body: bytes | None = None,
    content_type: str | None = None,
    timeout: int = 60,
):
    """Gitee accepts access_token as a query parameter on every verb."""
    sep = "&" if "?" in url else "?"
    full = f"{url}{sep}access_token={urllib.parse.quote(token)}"
    data = None
    headers = {}
    if payload is not None:
        data = json.dumps(payload).encode("utf-8")
        headers["Content-Type"] = "application/json"
    elif raw_body is not None:
        data = raw_body
        headers["Content-Type"] = content_type or "application/octet-stream"
    req = urllib.request.Request(full, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            body = resp.read()
            return resp.status, json.loads(body) if body else None
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", "replace")
        try:
            return e.code, json.loads(body)
        except json.JSONDecodeError:
            return e.code, {"message": body[:500]}
    except urllib.error.URLError as e:
        fail(f"network error calling {url}: {e.reason}")


def multipart_body(fields: dict[str, str], file_field: str, path: Path) -> tuple[bytes, str]:
    boundary = uuid.uuid4().hex
    parts: list[bytes] = []
    for key, value in fields.items():
        parts.append(
            (
                f"--{boundary}\r\n"
                f'Content-Disposition: form-data; name="{key}"\r\n\r\n'
                f"{value}\r\n"
            ).encode("utf-8")
        )
    ctype = mimetypes.guess_type(path.name)[0] or "application/octet-stream"
    parts.append(
        (
            f"--{boundary}\r\n"
            f'Content-Disposition: form-data; name="{file_field}"; filename="{path.name}"\r\n'
            f"Content-Type: {ctype}\r\n\r\n"
        ).encode("utf-8")
    )
    parts.append(path.read_bytes())
    parts.append(b"\r\n")
    parts.append(f"--{boundary}--\r\n".encode("utf-8"))
    return b"".join(parts), f"multipart/form-data; boundary={boundary}"


def main() -> None:
    token = os.environ.get("GITEE_TOKEN", "").strip()
    repo = os.environ.get("GITEE_REPO", "").strip()
    tag = os.environ.get("RELEASE_TAG", "").strip()
    name = os.environ.get("RELEASE_NAME", "").strip() or tag
    body = os.environ.get("RELEASE_BODY", "")
    prerelease = os.environ.get("PRERELEASE", "false").lower() == "true"
    assets_dir = Path(os.environ.get("ASSETS_DIR", "gitee-assets"))

    if not token:
        fail("GITEE_TOKEN is not set (add it to repository secrets)")
    if not repo or repo.count("/") != 1:
        fail(f"GITEE_REPO must be owner/repo, got: {repo!r}")
    if not tag:
        fail("RELEASE_TAG is not set")

    base = f"{API}/repos/{repo}/releases"

    # 1) Find an existing release for this tag (idempotent re-publish).
    status, existing = request("GET", f"{base}/tags/{tag}", token=token)
    release_id = None
    if status == 200 and isinstance(existing, dict) and existing.get("id"):
        release_id = existing["id"]
        print(f"release for {tag} exists (id={release_id}); updating name/body")
        status, updated = request(
            "PATCH",
            f"{base}/{release_id}",
            token=token,
            payload={
                "tag_name": tag,
                "name": name,
                "body": body,
                "prerelease": "true" if prerelease else "false",
            },
        )
        if status >= 300:
            fail(f"update release failed: HTTP {status} {updated}")
    elif status in (404, 400):
        print(f"creating release {tag} on {repo}")
        status, created = request(
            "POST",
            base,
            token=token,
            payload={
                "tag_name": tag,
                "name": name,
                "body": body,
                "prerelease": "true" if prerelease else "false",
            },
        )
        if status >= 300:
            fail(f"create release failed: HTTP {status} {created}")
        release_id = created.get("id")
    else:
        fail(f"lookup release failed: HTTP {status} {existing}")
    if not release_id:
        fail("could not determine Gitee release id")

    # 2) Upload assets that are not attached yet.
    if not assets_dir.is_dir():
        print(f"no assets dir ({assets_dir}) — notes-only sync done")
        return

    status, attached = request("GET", f"{base}/{release_id}/attach_files", token=token)
    have: set[str] = set()
    if status == 200 and isinstance(attached, list):
        for item in attached:
            for key in ("name", "title", "filename"):
                if isinstance(item, dict) and item.get(key):
                    have.add(str(item[key]))
                    break
    else:
        print(f"warning: could not list existing attachments: HTTP {status} {attached}")

    files = sorted(p for p in assets_dir.iterdir() if p.is_file())
    if not files:
        print("assets dir empty — nothing to upload")
        return

    for path in files:
        if path.name in have:
            print(f"skip (already attached): {path.name}")
            continue
        print(f"uploading {path.name} ({path.stat().st_size} bytes)…")
        raw, ctype = multipart_body({}, "file", path)
        status, resp = request(
            "POST",
            f"{base}/{release_id}/attach_files",
            token=token,
            raw_body=raw,
            content_type=ctype,
            timeout=600,
        )
        if status >= 300:
            fail(f"upload {path.name} failed: HTTP {status} {resp}")
        print(f"  ok: {path.name}")

    print(f"done — gitee.com/{repo}/releases/tag/{tag}")


if __name__ == "__main__":
    main()
