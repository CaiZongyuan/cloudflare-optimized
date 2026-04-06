from datetime import datetime, timezone

from fastapi import FastAPI, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse

app = FastAPI(title="bio-tech-speed-lab-api", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


def no_store_headers() -> dict[str, str]:
    return {
        "Cache-Control": "no-store, no-cache, must-revalidate",
        "Pragma": "no-cache",
        "Access-Control-Allow-Origin": "*",
    }


@app.get("/api/health")
async def health() -> JSONResponse:
    return JSONResponse(
        {
            "status": "ok",
            "service": "fastapi-speed-lab",
            "time": datetime.now(timezone.utc).isoformat(),
        },
        headers=no_store_headers(),
    )


@app.get("/api/ping")
async def ping(probe: str | None = None) -> JSONResponse:
    return JSONResponse(
        {
            "ok": True,
            "probe": probe,
            "server_time": datetime.now(timezone.utc).isoformat(),
        },
        headers=no_store_headers(),
    )


@app.get("/api/download")
async def download(size_bytes: int = Query(default=1024 * 1024, alias="bytes")) -> StreamingResponse:
    size = max(16 * 1024, min(size_bytes, 5 * 1024 * 1024))
    chunk = bytes([index % 251 for index in range(64 * 1024)])

    async def stream():
        remaining = size
        while remaining > 0:
            next_chunk = chunk[: min(len(chunk), remaining)]
            remaining -= len(next_chunk)
            yield next_chunk

    return StreamingResponse(
        stream(),
        media_type="application/octet-stream",
        headers={
            **no_store_headers(),
            "Content-Length": str(size),
            "X-Probe-Source": "fastapi-download-probe",
        },
    )


@app.post("/api/upload")
async def upload(request: Request, probe: str | None = None) -> JSONResponse:
    body = await request.body()

    return JSONResponse(
        {
            "ok": True,
            "probe": probe,
            "bytes_received": len(body),
            "server_time": datetime.now(timezone.utc).isoformat(),
        },
        headers=no_store_headers(),
    )
