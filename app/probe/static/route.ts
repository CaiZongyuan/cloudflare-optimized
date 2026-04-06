export const dynamic = "force-dynamic";

const ONE_MEGABYTE = 1024 * 1024;
const MAX_BYTES = 5 * ONE_MEGABYTE;

function createPayload(size: number) {
  const bytes = new Uint8Array(size);

  for (let index = 0; index < size; index += 1) {
    bytes[index] = index % 251;
  }

  return bytes;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const bytesParam = Number(searchParams.get("bytes") ?? ONE_MEGABYTE);
  const bytes = Math.min(Math.max(Number.isFinite(bytesParam) ? bytesParam : ONE_MEGABYTE, 16 * 1024), MAX_BYTES);
  const payload = createPayload(bytes);

  return new Response(payload, {
    status: 200,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "*",
      "Cache-Control": "no-store, no-cache, must-revalidate",
      "Content-Type": "application/octet-stream",
      "Content-Length": String(bytes),
      "X-Probe-Source": "nextjs-static-probe"
    }
  });
}

export async function OPTIONS() {
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "*",
      "Cache-Control": "no-store"
    }
  });
}
