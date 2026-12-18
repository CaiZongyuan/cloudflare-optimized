---
name: edge-route-lab
description: 面向使用 Cloudflare DNS 和 1Panel/OpenResty 的自有服务器，诊断中国大陆访问速度并实测 CDN 优选。适用于腾讯云等境内外源站、泛域名 HTTPS、国内直连慢、运营商差异、回源与反代、Cloudflare for SaaS 试点及改前改后对比。生成包含网络结构、入口趋势、地区热力图、原始请求的离线 HTML。Use for China ISP and Cloudflare route optimization with 1Panel.
---

# Cloudflare 与 1Panel 国内访问优选

## 先还原链路

先核对业务站点的当前访问路径，再画图和选线。优先使用控制台与服务器当前配置。标注采样时间、证据来源及未核实项。腾讯云只是可选源站之一，勿复用上个站点的 IP、端口、候选、规则或探针地区。

1. 核对 Cloudflare 区域和权威 DNS，目标是独立记录还是泛域名。区分灰云直达、橙云代理与 SaaS 自定义主机名。记录 Worker 路由、R2、端口覆盖的生效范围、TLS 模式与缓存规则。按业务域名核对优先级。灰云场景单独验证公网可信证书和入口端口。
2. 在 1Panel 中对照站点域名、证书 SAN、HTTPS 监听、OpenResty stream 转发、反代协议与容器上游。区分客户端 443、Cloudflare 回源目标端口和实际应用端口。在源站本机验证相同 Host、SNI 和路径。源站位于大陆时将运营商跨境往返、云防火墙、备案和境内 CDN 接入条件纳入判断。正常的 401 按认证门槛解释，登录后功能另验。
3. 画出当前 DNS → 客户端 HTTPS → CDN 缓存或回源 → 云服务器 → 1Panel → 站点的真实路径。已部署和候选方案分开标注。遇到 525/526 先核对协议、证书和 SNI，502/504 查上游和超时，522 查回源连通性。分开记录访问故障与性能瓶颈。
4. 国内优选按同省、同运营商、同时段交叉比较。先测试默认入口，确认问题发生在连接、TLS、响应头等待还是正文传输，再评估优选入口。对照可用本地代理、源站以及经许可的多地拨测。候选不足或全部退化时允许选择保留现网。所有拓扑与地区字段见 references/reporting.md。

以用户的访问目标组织测试，默认优先看真实页面和关键资源的完整成功率。将变更与测量权限分别核对。诊断时通过单次连接指定 IP，保留原始域名、Host、TLS SNI、证书验证和系统路由。使用 Python 3.10+ 标准库，路径相对于本技能目录。环境有 uv 时可用 uv run --offline python。

## 取得可比样本

1. 确认业务域名、访问者网络、已有 CDN、源站协议与端口。核对首页标题或稳定标记，提取同版本的公开、带哈希的 JS 或 CSS。选择无需登录且不产生业务写入的 GET。下载不含凭证的页面和资源，避免在报告里记录 Cookie、鉴权参数、客户端 IP 或源站 IP。
2. 记录接入网络、本地时间和 DNS 返回的 A 记录。分别解析当前站点与用户提出的候选域名，使用当次实际解析结果。拒绝把保留地址、TUN fake-IP 或过期的测速列表当作 CDN 节点。按已知入口小规模验证，确保业务主机属于测试方。禁止枚举地址段或端口。
3. 识别系统代理和 TUN。Windows 用 Get-NetIPConfiguration、Get-NetRoute 查看物理出口，按需用 Resolve-DnsName -Server 指定实际局域网 DNS。将 windows_index 与 bind 设为物理网卡索引及地址。Linux 可用 bind 配合核对出口路由。通过 /cdn-cgi/trace 的地区和节点旁证路径；无法区分时写明。代理组仅支持本机 HTTP CONNECT。该组 TCP 包含 CONNECT 时间。
4. 如具备服务器访问条件，在服务器本机以真实域名指定回环连接，核对同一路径响应、证书和已配置端口。Origin CA 可指定信任的 cafile，或从受信的服务器管理侧取叶证书 DER 的 SHA-256 作为 pin。pin 仅供源站对照，取代 CA 验证，指纹变更须重新核实。业务入口保留系统信任链。若源站仅允许 CDN 回源，可省略外部源站组。

## 执行

按下例写临时 JSON。示例地址仅用于展示字段，替换成站点已知入口再运行。通过 route 的 id 唯一标识同一个 IP 与网络路径，跨批次地址改变时使用新标签。发起每轮请求前随机打乱入口，默认串行，单次响应上限 8 MiB，解压上限 32 MiB。仅测 IPv4，HTTP/1.1，每次新连接，固定地址不含 DNS 耗时。阈值按完整响应到达时间判断，套接字实际结束可能稍晚。

~~~json
{
  "host": "www.example.com",
  "routes": [
    {"id":"基线","kind":"default","ip":"192.0.2.1"},
    {"id":"候选甲","kind":"candidate","ip":"192.0.2.2"},
    {"id":"源站","kind":"origin","ip":"192.0.2.3","port":443}
  ],
  "tests": [
    {"id":"首页","path":"/","contains":"Example","timeout":8},
    {"id":"主脚本","path":"/assets/app.js","contains":"function","timeout":16},
    {"id":"边缘","path":"/cdn-cgi/trace","contains":"colo=","timeout":6}
  ],
  "phases": [
    {"name":"初筛","rounds":3,"routes":["基线","候选甲","源站"],"tests":["首页"]},
    {"name":"定位","rounds":1,"routes":["基线","候选甲"],"tests":["边缘"]},
    {"name":"复测","rounds":3,"routes":["基线","候选甲","源站"],"tests":["首页","主脚本"]}
  ]
}
~~~

静态文件尽量增加 sha256 字段，值为已知正确的原文件解压后小写十六进制摘要。站点更新时先确认版本一致。仅对 Cloudflare 使用边缘探测。可在 routes 加入 kind 为 proxy、ip 为 127.0.0.1 且带 port 的入口，并加入对应阶段。按需调整轮次、间隔 interval、timeout 和预期状态码 status。先筛后测时可拆两份配置，保留基线与入围项，合并不同阶段数据。

~~~sh
python scripts/probe.py run.json a.jsonl
python scripts/report.py a.jsonl --out report.html
~~~

每次输出使用新 JSONL 文件，逐条刷盘。多批记录可传给 report.py，例如 python scripts/report.py a.jsonl b.jsonl --notes notes.json --out report.html。可选 notes 文件为 JSON 对象：title、lead 是文章标题和摘要，stats 为若干 [标签,值,说明]，findings 及 strategy 为若干 [小标题,正文]，methods 为段落列表，links 为若干 [来源名,https网址]，addresses 用线路名映射公开节点，tests 用测试项名映射说明。按实际数据编写，统计与实验批次一一对应。离线打开并检查筛选、样本数和导出。

## 诊断与选线

- 先按相同路径、超时阈值和轮次比较完整成功率。状态码、证书、正文特征或哈希异常单列。时间中位数只包括成功请求，同时报告分母及超时阶段。first 是收齐响应头的时间，近似首字节。total 是完整响应耗时。只有数据量足够时报告尾延迟。
- 边缘慢先看客户端线路。边缘快、动态页慢再比较源站本机、用户直达及回源请求。区分 HIT、MISS 和 DYNAMIC，分开呈现冷、热缓存。单次节点代码无法定位具体拥塞段。代理路径通过独立的本地代理组对照。真实浏览器首屏速度需另测渲染与并发。
- 候选必须经过页面与实际关键资源两轮验证。先满足用户可用性要求，再看优化目标。若复测失败、收益随时段反转或样本不足，说明不确定性并保留稳定基线。核对压缩、缓存、资源体积、同源连接复用、API 等待。可复测预压缩或拆分的文件，记录字节数与哈希一致性，区分离线结果和线上提速。
- 已授权实施时记录改前 DNS、证书模式、回源规则、端口和反代配置。优先用独立测试主机名或可回滚的小范围变更。Cloudflare for SaaS 需验证自定义主机名激活、回退源、源站 SNI 与 HTTP Host、端口覆盖和默认证书。注意根域 Worker、R2、泛域名的优先级，保持登录与私有 API 的缓存边界。用相同路径和测试预算做改后对照，证书、内容、成功率或关键交互退化时回滚并复验。
