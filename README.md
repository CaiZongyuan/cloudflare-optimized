# Cloudflare 国内测速实验台

这个项目提供一套最小可跑的测速环境，用来对比三种入口：

- `直连源站`
- `Cloudflare 代理`
- `Cloudflare 优选`

前端使用 `Next.js`，在浏览器里直接发起测速请求。后端使用 `FastAPI`，提供统一口径的 API 探针。

## Edge Route Lab · Cloudflare × 1Panel

用 [edge-route-lab](skills/edge-route-lab/SKILL.md) 核对 Cloudflare DNS、回源端口和 1Panel 反向代理，交错测试默认入口、候选线路和源站。报告同时展示成功率与完整下载耗时，支持查看网络结构、逐次请求和导入地区拨测数据。

~~~sh
npx skills add CaiZongyuan/cloudflare-optimized --skill edge-route-lab
~~~

也可从 [GitHub Release](https://github.com/CaiZongyuan/cloudflare-optimized/releases/tag/edge-route-lab-v1.0.0) 下载 ZIP 和离线 HTML 示例。打开示例后，切换到「主脚本」可看到部分入口在返回 HTTP 200 后仍然下载超时。

独立脚本使用 Python 3.10+ 标准库。参考 [配置示例](skills/edge-route-lab/SKILL.md) 填写自己的域名和已知入口，生成一份新报告。

~~~sh
python skills/edge-route-lab/scripts/probe.py run.json samples.jsonl
python skills/edge-route-lab/scripts/report.py samples.jsonl --out report.html
~~~

## 目录结构

- `app/`：测速页面和 Next.js 静态资源探针
- `components/`：结果卡片、图表、日志表格
- `lib/`：测速配置和请求逻辑
- `backend/`：FastAPI 服务

## 前端配置

1. 安装依赖：

```bash
bun install
```

2. 复制环境变量：

```bash
cp .env.example .env.local
```

3. 填入三组入口：

- `NEXT_PUBLIC_DIRECT_WEB_BASE_URL`
- `NEXT_PUBLIC_DIRECT_API_BASE_URL`
- `NEXT_PUBLIC_DIRECT_STATIC_PROBE_URL`
- `NEXT_PUBLIC_CF_WEB_BASE_URL`
- `NEXT_PUBLIC_CF_API_BASE_URL`
- `NEXT_PUBLIC_CF_STATIC_PROBE_URL`
- `NEXT_PUBLIC_OPTIMIZED_WEB_BASE_URL`
- `NEXT_PUBLIC_OPTIMIZED_API_BASE_URL`
- `NEXT_PUBLIC_OPTIMIZED_STATIC_PROBE_URL`

说明：

- `WEB_BASE_URL` 用于测速 `Next.js` 的 `/probe/static`
- `API_BASE_URL` 用于测速 `FastAPI` 的 `/api/ping` 和 `/api/upload`
- `STATIC_PROBE_URL` 可以直接指向你真实的静态页面、JS 包、图片或内置 `/probe/static`
- 三组域名应该分别对应你部署的 `直连 / CF 代理 / CF 优选`

4. 启动前端：

```bash
bun run dev
```

5. 一键同时启动前后端：

```bash
bun run dev:all
```

## 后端配置

1. 安装依赖：

```bash
uv venv
source .venv/bin/activate
uv sync --project backend
```

2. 启动 FastAPI：

```bash
cd backend
uv run uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

## 测试口径

- `API 延迟`：访问 `GET /api/ping`，连续采样 5 次，展示均值
- `静态下载`：访问 `STATIC_PROBE_URL`，默认可用 `GET /probe/static?bytes=1048576`
- `API 上传`：访问 `POST /api/upload`，上传 512 KB 二进制数据，展示上传吞吐

## 部署建议

- 三种线路都部署同一份前端和后端代码，确保回包逻辑一致
- `FastAPI` 与 `Next.js` 必须允许跨域读取，否则浏览器无法拿到测速结果
- 做正式对比时，建议关闭浏览器插件，使用无痕窗口，并多跑几轮取平均
- 如果你要测试真正的静态资源缓存命中，直接把 `STATIC_PROBE_URL` 填成真实静态资源地址
