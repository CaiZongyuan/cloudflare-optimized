"use client";

import { useState } from "react";
import { targetProfiles } from "@/lib/config";
import {
  runDownloadProbe,
  runLatencyProbe,
  runUploadProbe,
  type ProbeResult,
  type ProbeType
} from "@/lib/speed-test";
import { ComparisonChart } from "@/components/comparison-chart";
import { ResultsTable } from "@/components/results-table";

type ActionId = ProbeType | "suite";

function getLatestResult(results: ProbeResult[], profileId: string, type: ProbeType) {
  return results.find((item) => item.profileId === profileId && item.type === type);
}

function getValueLabel(result?: ProbeResult) {
  if (!result) {
    return "未测试";
  }

  if (result.status === "error") {
    return "失败";
  }

  if (result.type === "latency") {
    return `${result.averageMs ?? "-"} ms`;
  }

  return `${result.throughputMbps ?? "-"} Mbps`;
}

export function PerformanceLab() {
  const [results, setResults] = useState<ProbeResult[]>([]);
  const [activeAction, setActiveAction] = useState<ActionId | null>(null);
  const [lastRunAt, setLastRunAt] = useState<string | null>(null);

  const configuredProfiles = targetProfiles.filter((profile) => profile.configured);
  const missingProfiles = targetProfiles.filter((profile) => !profile.configured);
  const hasConfiguredProfiles = configuredProfiles.length > 0;

  async function runAction(type: ProbeType) {
    if (!hasConfiguredProfiles) {
      return;
    }

    setActiveAction(type);
    const runner = type === "latency" ? runLatencyProbe : type === "download" ? runDownloadProbe : runUploadProbe;
    const batch = await Promise.all(configuredProfiles.map((profile) => runner(profile)));

    setResults((previous) => [...batch.reverse(), ...previous].slice(0, 60));
    setLastRunAt(new Date().toLocaleTimeString("zh-CN", { hour12: false }));
    setActiveAction(null);
  }

  async function runSuite() {
    if (!hasConfiguredProfiles) {
      return;
    }

    setActiveAction("suite");
    const batch: ProbeResult[] = [];

    for (const probeType of ["latency", "download", "upload"] as ProbeType[]) {
      const runner =
        probeType === "latency" ? runLatencyProbe : probeType === "download" ? runDownloadProbe : runUploadProbe;
      const nextBatch = await Promise.all(configuredProfiles.map((profile) => runner(profile)));
      batch.push(...nextBatch);
    }

    setResults((previous) => [...batch.reverse(), ...previous].slice(0, 60));
    setLastRunAt(new Date().toLocaleTimeString("zh-CN", { hour12: false }));
    setActiveAction(null);
  }

  return (
    <main className="shell">
      <section className="hero panel">
        <div className="hero-copy">
          <span className="eyebrow">Cloudflare Benchmark Lab</span>
          <h1>国内回源测速台</h1>
          <p className="hero-text">
            用同一套浏览器请求流程，对比 <strong>直连源站</strong>、<strong>Cloudflare 默认代理</strong>、
            <strong>Cloudflare 优选入口</strong> 的静态下载与 FastAPI 上传/延迟表现。
          </p>
        </div>

        <div className="hero-grid">
          <div className="info-card">
            <span>测试模型</span>
            <strong>浏览器真实请求</strong>
            <p>不是服务端代测，结果更接近用户侧访问体验。</p>
          </div>
          <div className="info-card">
            <span>静态资源</span>
            <strong>`/probe/static`</strong>
            <p>Next.js 路由返回指定大小字节流，用来模拟页面静态资源传输。</p>
          </div>
          <div className="info-card">
            <span>API 服务</span>
            <strong>`/api/ping` / `upload`</strong>
            <p>FastAPI 统一提供延迟与上传探针，避免测试口径不一致。</p>
          </div>
        </div>
      </section>

      <section className="controls panel">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Controls</p>
            <h2>执行测试</h2>
          </div>
          <p className="section-note">{lastRunAt ? `最近一次执行 ${lastRunAt}` : "等待首次测速"}</p>
        </div>

        <div className="button-row">
          <button disabled={Boolean(activeAction) || !hasConfiguredProfiles} onClick={() => void runAction("latency")}>
            {activeAction === "latency" ? "延迟测试中..." : "API 延迟"}
          </button>
          <button disabled={Boolean(activeAction) || !hasConfiguredProfiles} onClick={() => void runAction("download")}>
            {activeAction === "download" ? "下载测试中..." : "静态下载"}
          </button>
          <button disabled={Boolean(activeAction) || !hasConfiguredProfiles} onClick={() => void runAction("upload")}>
            {activeAction === "upload" ? "上传测试中..." : "API 上传"}
          </button>
          <button
            className="button-primary"
            disabled={Boolean(activeAction) || !hasConfiguredProfiles}
            onClick={() => void runSuite()}
          >
            {activeAction === "suite" ? "完整测试中..." : "完整测试"}
          </button>
        </div>

        {missingProfiles.length > 0 ? (
          <div className="warning-box">
            <strong>有线路还没配置完成。</strong>
            <p>复制 `.env.example` 为 `.env.local`，填入三组 Web/API 域名后再跑正式对比。</p>
          </div>
        ) : null}
      </section>

      <section className="targets">
        {targetProfiles.map((profile) => {
          const latency = getLatestResult(results, profile.id, "latency");
          const download = getLatestResult(results, profile.id, "download");
          const upload = getLatestResult(results, profile.id, "upload");

          return (
            <article className="panel target-card" key={profile.id}>
              <div className="target-head">
                <div>
                  <span className="eyebrow">Target</span>
                  <h2>{profile.label}</h2>
                </div>
                <span className={`status-pill ${profile.configured ? "status-ok" : "status-idle"}`}>
                  {profile.configured ? "已配置" : "待配置"}
                </span>
              </div>

              <p className="target-desc">{profile.description}</p>
              <div className="target-meta">
                <div>
                  <span>Web</span>
                  <code>{profile.webBaseUrl}</code>
                </div>
                <div>
                  <span>Static Probe</span>
                  <code>{profile.staticProbeUrl}</code>
                </div>
                <div>
                  <span>API</span>
                  <code>{profile.apiBaseUrl}</code>
                </div>
              </div>

              <div className="metric-grid">
                <div>
                  <span>延迟均值</span>
                  <strong>{getValueLabel(latency)}</strong>
                </div>
                <div>
                  <span>下载速率</span>
                  <strong>{getValueLabel(download)}</strong>
                </div>
                <div>
                  <span>上传速率</span>
                  <strong>{getValueLabel(upload)}</strong>
                </div>
              </div>
            </article>
          );
        })}
      </section>

      <section className="charts">
        <ComparisonChart profiles={targetProfiles} results={results} type="latency" title="API 延迟对比" />
        <ComparisonChart profiles={targetProfiles} results={results} type="download" title="静态下载速率对比" />
        <ComparisonChart profiles={targetProfiles} results={results} type="upload" title="API 上传速率对比" />
      </section>

      <ResultsTable results={results} />
    </main>
  );
}
