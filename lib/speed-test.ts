import type { TargetProfile } from "@/lib/config";

export type ProbeType = "latency" | "download" | "upload";

export type ProbeResult = {
  id: string;
  profileId: TargetProfile["id"];
  profileLabel: string;
  type: ProbeType;
  status: "success" | "error";
  startedAt: string;
  completedAt: string;
  durationMs?: number;
  averageMs?: number;
  throughputMbps?: number;
  bytes?: number;
  samples?: number[];
  error?: string;
};

const DEFAULT_LATENCY_SAMPLES = 5;
const DEFAULT_DOWNLOAD_BYTES = 1024 * 1024;
const DEFAULT_UPLOAD_BYTES = 512 * 1024;

function createProbeId(profileId: string, type: ProbeType) {
  return `${profileId}-${type}-${Date.now()}`;
}

function createErrorResult(profile: TargetProfile, type: ProbeType, startedAt: number, error: unknown): ProbeResult {
  return {
    id: createProbeId(profile.id, type),
    profileId: profile.id,
    profileLabel: profile.label,
    type,
    status: "error",
    startedAt: new Date(startedAt).toISOString(),
    completedAt: new Date().toISOString(),
    error: error instanceof Error ? error.message : "测速请求失败"
  };
}

async function assertOk(response: Response) {
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  return response;
}

function calculateMbps(bytes: number, durationMs: number) {
  const durationSeconds = durationMs / 1000;

  if (durationSeconds <= 0) {
    return 0;
  }

  return Number((((bytes * 8) / 1_000_000) / durationSeconds).toFixed(2));
}

function buildBinaryPayload(bytes: number) {
  const payload = new Uint8Array(bytes);

  for (let index = 0; index < bytes; index += 1) {
    payload[index] = index % 239;
  }

  return payload;
}

export async function runLatencyProbe(profile: TargetProfile, sampleCount = DEFAULT_LATENCY_SAMPLES): Promise<ProbeResult> {
  const startedAtDate = new Date().toISOString();
  const startedAt = performance.now();

  try {
    const samples: number[] = [];

    for (let index = 0; index < sampleCount; index += 1) {
      const requestStartedAt = performance.now();
      const response = await fetch(`${profile.apiBaseUrl}/api/ping?probe=${Date.now()}-${index}`, {
        cache: "no-store"
      }).then(assertOk);

      await response.json();
      samples.push(Number((performance.now() - requestStartedAt).toFixed(2)));
    }

    const completedAt = performance.now();
    const averageMs = Number((samples.reduce((sum, sample) => sum + sample, 0) / samples.length).toFixed(2));

    return {
      id: createProbeId(profile.id, "latency"),
      profileId: profile.id,
      profileLabel: profile.label,
      type: "latency",
      status: "success",
      startedAt: startedAtDate,
      completedAt: new Date().toISOString(),
      durationMs: Number((completedAt - startedAt).toFixed(2)),
      averageMs,
      samples
    };
  } catch (error) {
    return createErrorResult(profile, "latency", Date.now(), error);
  }
}

export async function runDownloadProbe(profile: TargetProfile, bytes = DEFAULT_DOWNLOAD_BYTES): Promise<ProbeResult> {
  const startedAtDate = new Date().toISOString();
  const startedAt = performance.now();

  try {
    const probeUrl = new URL(profile.staticProbeUrl, window.location.origin);
    probeUrl.searchParams.set("probe", String(Date.now()));

    if (!probeUrl.searchParams.has("bytes")) {
      probeUrl.searchParams.set("bytes", String(bytes));
    }

    const response = await fetch(probeUrl.toString(), { cache: "no-store" }).then(assertOk);

    await response.arrayBuffer();
    const durationMs = Number((performance.now() - startedAt).toFixed(2));

    return {
      id: createProbeId(profile.id, "download"),
      profileId: profile.id,
      profileLabel: profile.label,
      type: "download",
      status: "success",
      startedAt: startedAtDate,
      completedAt: new Date().toISOString(),
      durationMs,
      throughputMbps: calculateMbps(bytes, durationMs),
      bytes
    };
  } catch (error) {
    return createErrorResult(profile, "download", Date.now(), error);
  }
}

export async function runUploadProbe(profile: TargetProfile, bytes = DEFAULT_UPLOAD_BYTES): Promise<ProbeResult> {
  const startedAtDate = new Date().toISOString();
  const startedAt = performance.now();

  try {
    const payload = buildBinaryPayload(bytes);
    const response = await fetch(`${profile.apiBaseUrl}/api/upload?probe=${Date.now()}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/octet-stream",
        "Cache-Control": "no-store"
      },
      body: payload
    }).then(assertOk);

    await response.json();
    const durationMs = Number((performance.now() - startedAt).toFixed(2));

    return {
      id: createProbeId(profile.id, "upload"),
      profileId: profile.id,
      profileLabel: profile.label,
      type: "upload",
      status: "success",
      startedAt: startedAtDate,
      completedAt: new Date().toISOString(),
      durationMs,
      throughputMbps: calculateMbps(bytes, durationMs),
      bytes
    };
  } catch (error) {
    return createErrorResult(profile, "upload", Date.now(), error);
  }
}
