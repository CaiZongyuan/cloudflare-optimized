export type TargetProfile = {
  id: "direct" | "cf" | "optimized";
  label: string;
  description: string;
  webBaseUrl: string;
  apiBaseUrl: string;
  staticProbeUrl: string;
  accent: string;
  configured: boolean;
};

type ProfileDefinition = Omit<TargetProfile, "webBaseUrl" | "apiBaseUrl" | "staticProbeUrl" | "configured"> & {
  webEnv: string | undefined;
  apiEnv: string | undefined;
  staticEnv: string | undefined;
  webFallback: string;
  apiFallback: string;
};

function normalizeBaseUrl(value: string) {
  return value.replace(/\/+$/, "");
}

const profileDefinitions: ProfileDefinition[] = [
  {
    id: "direct",
    label: "直连源站",
    description: "浏览器直接访问国内源站，不经过 Cloudflare。",
    accent: "var(--accent-direct)",
    webEnv: process.env.NEXT_PUBLIC_DIRECT_WEB_BASE_URL,
    apiEnv: process.env.NEXT_PUBLIC_DIRECT_API_BASE_URL,
    staticEnv: process.env.NEXT_PUBLIC_DIRECT_STATIC_PROBE_URL,
    webFallback: "http://localhost:3000",
    apiFallback: "http://127.0.0.1:8000"
  },
  {
    id: "cf",
    label: "Cloudflare 代理",
    description: "通过 Cloudflare 代理回源，用来观察默认代理链路开销。",
    accent: "var(--accent-cf)",
    webEnv: process.env.NEXT_PUBLIC_CF_WEB_BASE_URL,
    apiEnv: process.env.NEXT_PUBLIC_CF_API_BASE_URL,
    staticEnv: process.env.NEXT_PUBLIC_CF_STATIC_PROBE_URL,
    webFallback: "https://cf.example.com",
    apiFallback: "https://cf-api.example.com"
  },
  {
    id: "optimized",
    label: "Cloudflare 优选",
    description: "同样走 Cloudflare，但接入优选 IP / 策略后的入口。",
    accent: "var(--accent-optimized)",
    webEnv: process.env.NEXT_PUBLIC_OPTIMIZED_WEB_BASE_URL,
    apiEnv: process.env.NEXT_PUBLIC_OPTIMIZED_API_BASE_URL,
    staticEnv: process.env.NEXT_PUBLIC_OPTIMIZED_STATIC_PROBE_URL,
    webFallback: "https://best.example.com",
    apiFallback: "https://best-api.example.com"
  }
];

export const targetProfiles: TargetProfile[] = profileDefinitions.map((profile) => {
  const webConfigured = Boolean(profile.webEnv);
  const apiConfigured = Boolean(profile.apiEnv);

  return {
    staticProbeUrl: profile.staticEnv
      ? normalizeBaseUrl(profile.staticEnv)
      : `${normalizeBaseUrl(profile.webEnv ?? profile.webFallback)}/probe/static?bytes=1048576`,
    id: profile.id,
    label: profile.label,
    description: profile.description,
    accent: profile.accent,
    webBaseUrl: normalizeBaseUrl(profile.webEnv ?? profile.webFallback),
    apiBaseUrl: normalizeBaseUrl(profile.apiEnv ?? profile.apiFallback),
    configured: webConfigured && apiConfigured
  };
});
