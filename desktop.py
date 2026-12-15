"""Private loopback server owned by the Tauri window."""
import secrets
import socket
import sys
import threading
from pathlib import Path
import uvicorn
from starlette.middleware.cors import CORSMiddleware
from starlette.responses import Response
import backend

def run():
    backend.database = Path(sys.argv[1]) / "studio.sqlite3"
    token = secrets.token_hex(32)

    @backend.app.middleware("http")
    async def authorize(request, next_call):
        if not secrets.compare_digest(request.headers.get("authorization", ""), "Bearer "+token):
            return Response(status_code=403)
        return await next_call(request)

    api = CORSMiddleware(backend.app,
        allow_origins=["http://tauri.localhost","https://tauri.localhost","tauri://localhost","http://localhost:5173"],
        allow_headers=["Authorization","Content-Type","X-Studio"],allow_methods=["GET","PUT","POST","PATCH"])
    with socket.socket() as sock:
        sock.bind(("127.0.0.1",0))
        sock.listen(64)
        print(f"{sock.getsockname()[1]} {token}",flush=True)
        server = uvicorn.Server(uvicorn.Config(api,log_level="warning",access_log=False))
        def monitor():
            sys.stdin.buffer.read(1)
            server.should_exit = True
        threading.Thread(target=monitor,daemon=True).start()
        server.run(sockets=[sock])

if __name__=="__main__":
    run()
