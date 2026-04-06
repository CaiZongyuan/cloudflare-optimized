import type { TargetProfile } from "@/lib/config";
import type { ProbeResult, ProbeType } from "@/lib/speed-test";

type ComparisonChartProps = {
  profiles: TargetProfile[];
  results: ProbeResult[];
  type: ProbeType;
  title: string;
};

function formatValue(result?: ProbeResult) {
  if (!result) {
    return "未测试";
  }

  if (result.status === "error") {
    return "失败";
  }

  if (result.type === "latency") {
    return `${result.averageMs ?? 0} ms`;
  }

  return `${result.throughputMbps ?? 0} Mbps`;
}

export function ComparisonChart({ profiles, results, type, title }: ComparisonChartProps) {
  const metricResults = profiles.map((profile) => results.find((item) => item.profileId === profile.id && item.type === type));
  const successful = metricResults.filter((item): item is ProbeResult => Boolean(item && item.status === "success"));
  const values = successful.map((item) => (type === "latency" ? item.averageMs ?? 0 : item.throughputMbps ?? 0));
  const maxValue = Math.max(...values, type === "latency" ? 1 : 10);
  const minValue = Math.min(...values, type === "latency" ? 1 : 10);

  return (
    <section className="panel chart-panel">
      <div className="section-heading">
        <div>
          <p className="eyebrow">{type === "latency" ? "Latency" : "Bandwidth"}</p>
          <h2>{title}</h2>
        </div>
        <p className="section-note">{type === "latency" ? "数值越低越好" : "数值越高越好"}</p>
      </div>

      <div className="chart-list">
        {profiles.map((profile) => {
          const result = results.find((item) => item.profileId === profile.id && item.type === type);
          const isSuccess = result?.status === "success";
          const metricValue = type === "latency" ? result?.averageMs ?? 0 : result?.throughputMbps ?? 0;
          const width = isSuccess
            ? type === "latency"
              ? `${Math.max(18, ((maxValue - metricValue + minValue) / maxValue) * 100)}%`
              : `${Math.max(18, (metricValue / maxValue) * 100)}%`
            : "10%";

          return (
            <div className="chart-row" key={`${type}-${profile.id}`}>
              <div className="chart-labels">
                <span>{profile.label}</span>
                <strong>{formatValue(result)}</strong>
              </div>
              <div className="chart-track">
                <div
                  className={`chart-bar ${isSuccess ? "" : "chart-bar-error"}`}
                  style={{
                    width,
                    background: `linear-gradient(90deg, ${profile.accent}, rgba(255,255,255,0.9))`
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
