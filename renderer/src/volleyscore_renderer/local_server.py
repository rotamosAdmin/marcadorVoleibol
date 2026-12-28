"""Serves the interface and the video to the window, and to nobody else (G2)."""

import logging
import re
import secrets
from http.server import BaseHTTPRequestHandler
from pathlib import Path
from socketserver import TCPServer, ThreadingMixIn
from threading import Thread
from urllib.parse import unquote, urlsplit

_log = logging.getLogger(__name__)
_CHUNK = 256 * 1024
# Not `mimetypes`: on Windows it depends on the registry, and a script with another type does not run.
_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".ttf": "font/ttf",
    ".mp4": "video/mp4",
    ".m4v": "video/mp4",
    ".mov": "video/mp4",
    ".webm": "video/webm",
    ".mkv": "video/x-matroska",
}
# What the pages of the interface may load. Besides itself, only the published web, from which matches
# scored live are imported (`PUBLISHED_WEB_URL` in `web/`), and `localhost`, to try that with `npm run dev`.
CONTENT_POLICY = (
    "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; "
    "connect-src 'self' https://marcador.rotamos.es http://localhost:*; "
    "object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
)


class LocalServer:
    """Every address starts with a code that changes each time, which other programs and pages do not know."""

    def __init__(self, interface: Path):
        self.interface = interface.resolve()
        # The only files served outside the interface.
        self.video: Path | None = None
        self.preview: Path | None = None
        self._plays = 0
        self.code = secrets.token_urlsafe(32)
        self._server = _Server(self)
        self.host = f"127.0.0.1:{self._server.server_address[1]}"
        self.url = f"http://{self.host}/{self.code}/app/index.html"
        Thread(target=self._server.serve_forever, daemon=True).start()

    def play(self, video: Path) -> str:
        """Serves this video instead of the previous one. Returns its address, a new one each time."""
        self.video = video
        self._plays += 1
        return f"http://{self.host}/{self.code}/video?{self._plays}"

    def play_preview(self, preview: Path) -> str:
        """As `play`, for the preview: the video of the player is still served."""
        self.preview = preview
        self._plays += 1
        return f"http://{self.host}/{self.code}/preview?{self._plays}"

    def is_own(self, url: str) -> bool:
        """Whether the address is one of this server: any other must not get to the window."""
        return url.startswith(f"http://{self.host}/{self.code}/")

    def close(self) -> None:
        self._server.shutdown()
        self._server.server_close()

    def find(self, target: str) -> Path | None:
        """The file for the target of a request."""
        _, code, *parts = [unquote(part) for part in urlsplit(target).path.split("/")] + [""]
        if not secrets.compare_digest(code.encode(errors="replace"), self.code.encode()):
            return None
        parts = parts[:-1]
        if parts == ["video"]:
            path = self.video
        elif parts == ["preview"]:
            path = self.preview
        elif len(parts) > 1 and parts[0] == "app" and all(map(_is_plain_name, parts[1:])):
            path = self.interface.joinpath(*parts[1:]).resolve()
            if not path.is_relative_to(self.interface):
                return None
        else:
            return None
        return path if path is not None and path.is_file() else None


def _is_plain_name(part: str) -> bool:
    """Neither `..`, nor anything that Windows could take for a drive, a server or another folder."""
    return part not in ("", ".", "..") and not re.search(r'[\\/:*?"<>|\x00-\x1f]', part)


class _Server(ThreadingMixIn, TCPServer):
    # Not `HTTPServer`, which looks up the name of the computer.
    daemon_threads = True
    # On Windows it would let another program use the same port.
    allow_reuse_address = False

    def __init__(self, local: LocalServer):
        self.local = local
        super().__init__(("127.0.0.1", 0), _Handler)

    def handle_error(self, request, client_address) -> None:
        # Without a console, there is nowhere to print it.
        _log.debug("Request interrupted", exc_info=True)


class _Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def do_GET(self) -> None:
        self._respond(with_body=True)

    def do_HEAD(self) -> None:
        self._respond(with_body=False)

    def log_message(self, format, *args) -> None:
        """Nothing: the addresses contain the code."""

    def _respond(self, with_body: bool) -> None:
        local = self.server.local
        # Another page could reach this address under a name of its own (DNS rebinding).
        if self.headers.get_all("Host") != [local.host]:
            return self._empty(403)
        path = local.find(self.path)
        if path is None:
            return self._empty(404)
        try:
            file = path.open("rb")
        except OSError:
            _log.warning("Could not open %s", path, exc_info=True)
            return self._empty(404)
        with file:
            size = file.seek(0, 2)
            asked = self.headers.get("Range")
            part = parse_range(asked, size) if asked else None
            if part == "unsatisfiable":
                return self._empty(416, {"Content-Range": f"bytes */{size}"})
            start, end = part or (0, size)
            self.send_response(206 if part else 200)
            if part:
                self.send_header("Content-Range", f"bytes {start}-{end - 1}/{size}")
            kind = _TYPES.get(path.suffix.lower(), "application/octet-stream")
            self.send_header("Content-Type", kind)
            if kind.startswith("text/html"):
                self.send_header("Content-Security-Policy", CONTENT_POLICY)
            self.send_header("Content-Length", str(end - start))
            self.send_header("Accept-Ranges", "bytes")
            self._common_headers()
            if with_body:
                self._send(file, start, end - start)

    def _send(self, file, start: int, length: int) -> None:
        file.seek(start)
        while length > 0 and (chunk := file.read(min(_CHUNK, length))):
            self.wfile.write(chunk)
            length -= len(chunk)

    def _empty(self, status: int, headers: dict[str, str] | None = None) -> None:
        self.send_response(status)
        for name, value in (headers or {}).items():
            self.send_header(name, value)
        self.send_header("Content-Length", "0")
        self._common_headers()

    def _common_headers(self) -> None:
        self.send_header("Cache-Control", "no-store")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()


def parse_range(header: str, size: int):
    """`(start, end)`, with `end` excluded; `None` to send it whole, or "unsatisfiable"."""
    match = re.fullmatch(r"bytes=(\d{0,18})-(\d{0,18})", header.strip(), re.ASCII)
    if not match or match.groups() == ("", ""):
        return None
    first, last = match.groups()
    if not first:
        start, end = max(0, size - int(last)), size
    else:
        start, end = int(first), min(int(last) + 1, size) if last else size
        if last and int(last) < start:
            return None
    return (start, end) if start < size else "unsatisfiable"
