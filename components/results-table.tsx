import type { ProbeResult } from "@/lib/speed-test";

type ResultsTableProps = {
  results: ProbeResult[];
};

function getMetricName(type: ProbeResult["type"]) {
  if (type === "latency") {
    return "API 延迟";
  }

  if (type === "download") {
    return "静态下载";
  }

  return "API 上传";
}

export function ResultsTable({ results }: ResultsTableProps) {
  return (
    <section className="panel">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Run Log</p>
          <h2>最近测试结果</h2>
        </div>
        <p className="section-note">保留最新 60 条</p>
      </div>

      <div className="table-shell">
        <table>
          <thead>
            <tr>
              <th>时间</th>
              <th>线路</th>
              <th>项目</th>
              <th>状态</th>
              <th>耗时</th>
              <th>带宽</th>
              <th>细节</th>
            </tr>
          </thead>
          <tbody>
            {results.length === 0 ? (
              <tr>
                <td colSpan={7} className="empty-row">
                  还没有测试结果，先运行上面的按钮。
                </td>
              </tr>
            ) : (
              results.map((result) => (
                <tr key={result.id}>
                  <td>{new Date(result.completedAt).toLocaleTimeString("zh-CN", { hour12: false })}</td>
                  <td>{result.profileLabel}</td>
                  <td>{getMetricName(result.type)}</td>
                  <td>
                    <span className={`status-pill ${result.status === "success" ? "status-ok" : "status-error"}`}>
                      {result.status === "success" ? "成功" : "失败"}
                    </span>
                  </td>
                  <td>{result.status === "success" ? `${result.durationMs ?? "-"} ms` : "-"}</td>
                  <td>
                    {result.status === "success" && result.type !== "latency"
                      ? `${result.throughputMbps ?? "-"} Mbps`
                      : "-"}
                  </td>
                  <td>
                    {result.status === "success"
                      ? result.type === "latency"
                        ? `均值 ${result.averageMs ?? "-"} ms / ${result.samples?.length ?? 0} 次`
                        : `${((result.bytes ?? 0) / 1024).toFixed(0)} KB`
                      : result.error}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
