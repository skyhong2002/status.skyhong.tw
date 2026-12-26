"""Probe private OmniObserve routes and the public TURN/TLS authentication boundary."""
from concurrent.futures import ThreadPoolExecutor
import http.client
import ipaddress
import json
import os
import socket
import ssl
import struct
import sys
import time
import urllib.request

TURN = "turn.omni.observe.tw"
MAGIC = 0x2112A442
TIMEOUT = 5


def read_exact(stream, size):
    data = bytearray()
    while len(data) < size:
        part = stream.recv(size - len(data))
        if not part:
            raise ValueError("Incomplete STUN message")
        data.extend(part)
    return bytes(data)


def challenge(stream, tx):
    # Request UDP transport in an unauthenticated Allocate. No allocation is created.
    stream.sendall(struct.pack("!HHI12sHHI", 3, 8, MAGIC, tx, 0x19, 4, 17 << 24))
    kind, size, cookie, reply = struct.unpack("!HHI12s", read_exact(stream, 20))
    if (kind, cookie, reply) != (0x0113, MAGIC, tx) or size > 4096 or size % 4:
        return False
    body = read_exact(stream, size)
    attrs = {}
    while body:
        typ, n = struct.unpack("!HH", body[:4])
        if 4 + n > len(body):
            return False
        attrs[typ] = body[4:4+n]
        body = body[4 + ((n + 3) & ~3):]
    return (attrs.get(9, b"")[2:4] == b"\x04\x01"
            and bool(attrs.get(0x14)) and bool(attrs.get(0x15)))


def routes():
    yield "turn", "TURN TLS", TURN, None
    yield "monitor", "Monitor", "status.omni.observe.tw", "/healthz"
    for name in ("sky", "ej", "ethel", "jason", "em"):
        yield name + "-web", name + " web", name + ".omni.observe.tw", "/"
        yield name + "-api", name + " API", name + ".api.omni.observe.tw", "/health"


def probe(route, origin, context):
    key, name, host, path = route
    start = time.monotonic()
    item = dict(id=key, name=name, kind="HTTPS" if path else "TURN", up=False)
    try:
        with socket.create_connection((origin if path else host, 443), TIMEOUT) as sock, \
                context.wrap_socket(sock, server_hostname=host) as stream:
            if path is None:
                item["up"] = challenge(stream, os.urandom(12))
                item["detail"] = "Allocate · 401 challenge" if item["up"] else "Invalid TURN challenge"
            else:
                stream.sendall(f"GET {path} HTTP/1.1\r\nHost: {host}\r\nConnection: close\r\n\r\n".encode())
                with http.client.HTTPResponse(stream) as response:
                    response.begin()
                    item["statusCode"] = response.status
                    body = response.read(65536)
                    item["up"] = response.status == 200 and (
                        b"OmniObserve" in body if path == "/" else
                        body.strip() == b"OK" if path == "/healthz" else
                        json.loads(body).get("status") == "ok")
                    item["detail"] = f"HTTP {response.status}" + (
                        " · unexpected body" if response.status == 200 and not item["up"] else "")
    except (OSError, http.client.HTTPException, ValueError, AttributeError) as error:
        item["detail"] = type(error).__name__
    item["latencyMs"] = round((time.monotonic() - start) * 1000)
    return item


def main():
    origin = ipaddress.ip_address(os.environ["OMNI_PRIVATE_IP"])
    if origin not in ipaddress.ip_network("100.64.0.0/10"):
        raise SystemExit("Expected the private tailnet address")
    context = ssl.create_default_context()
    with ThreadPoolExecutor(max_workers=4) as pool:
        items = list(pool.map(lambda r: probe(r, str(origin), context), routes()))
    if sys.argv[1:] == ["--check"]:
        print(json.dumps(items))
        return int(not all(item["up"] for item in items))
    endpoint = os.environ.get("STATUS_ENDPOINT", "https://status.skyhong.tw").rstrip("/")
    if endpoint != "https://status.skyhong.tw":
        raise SystemExit("Unexpected dashboard endpoint")
    request = urllib.request.Request(endpoint + "/api/agents/omni-probe",
        data=json.dumps({"host": "OmniObserve", "items": items}).encode(),
        headers={"Authorization": "Bearer " + os.environ["AGENT_INGEST_TOKEN"],
                 "Content-Type": "application/json"})
    with urllib.request.build_opener(NoRedirect()).open(request, timeout=10) as response:
        if response.status != 200 or json.load(response).get("ok") is not True:
            raise SystemExit("Dashboard rejected probe results")
    return 0


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


if __name__ == "__main__":
    sys.exit(main())
