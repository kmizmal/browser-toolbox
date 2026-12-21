# 公网出口 IP 查询设计

日期：2026-12-21

> 状态：初版设计（主备两服务）已被同日「四服务并行对照」需求取代。当前实现见 README 的 `#/ip` 行与 `src/core/ipLookup.mjs`。

## 意图

在浏览器工具箱新增 `#/ip` 工具，让访问者手动查询当前网络的公网出口 IP。浏览器无法直接读取公网 IP，因此这是本站第一个除 OpenAI 接口测试外需要访问外部服务的工具。

## 目标

- 工具目录新增「公网 IP 查询」，归入「浏览器与输入」组，徽标 `IP`。
- 只有点击「查询公网 IP」才发起请求；打开页面不请求。
- 主服务为 ipify（`https://api64.ipify.org?format=json`），失败后依次请求备用服务 ip.sb（`https://api.ip.sb/jsonip`）。
- 成功后显示 IP、回答的服务名和复制按钮；两个服务都失败时显示明确错误，可再次点击重试。
- 页面说明、页头状态和 README 都明确写出：仅在查询时向这两个外部服务发送请求。

## 非目标

- 不显示地理位置、运营商、ASN 等信息。
- 不显示局域网 IP，不做 IPv4 / IPv6 双栈分列。
- 不引入后端、代理或新的运行时依赖。
- 不保存历史，不把结果写入地址栏或浏览器存储，不自动查询。

## 方案与取舍

- 单一 ipify：实现最简单，但服务不可用时只能报错。未采用。
- **主备服务（已选）**：先问 ipify，失败再问 ip.sb。可用性更好；代价是访问者 IP 可能发给两家服务，页面必须说明。
- 后端代理：能隐藏用户 IP 与第三方的直接联系，但本站是纯静态部署，没有服务端。未采用。

服务选择依据（2026-12-21 查阅官方页面并用带 Origin 的请求验证返回 `Access-Control-Allow-Origin: *`）：

- ipify：官方页面提供 `api64.ipify.org?format=json` 的 IPv4/IPv6 用法，响应为 `{"ip":"..."}`，称请求不限量。https://www.ipify.org/
- ip.sb：官方 API 页称所有端点支持 CORS、无需注册，`/jsonip` 返回 `{"ip":"..."}`，免费额度为每 IP 每分钟 100 次。https://ip.sb/api/

## 行为细节

- 每次查询每个服务最多等待 8 秒；收到非 2xx、非法 JSON、无效 IP 或网络错误都视为失败并尝试下一个服务。
- 请求带 `Accept: application/json` 且不使用缓存（`cache: 'no-store'`）。
- 重新点击或离开页面会中止未完成的请求，过期响应不得覆盖当前状态。
- 只接受合法的 IPv4 或 IPv6 字面量；结果原样显示，不解析为链接。
- 结果仅存在组件内存中；不写入 URL、localStorage 或 sessionStorage。
- 主服务 `api64.ipify.org` 会按访问者连通性返回 IPv4 或 IPv6 地址；页面提示「使用 IPv6 时可能显示 IPv6 地址」。

## 改动范围

- `src/core/ipLookup.mjs`：服务列表、IP 校验、按序尝试与错误汇总；`fetch` 可注入以便测试。
- `src/components/IpLookupTools.vue`：查询按钮、加载/错误状态、结果与复制。
- `src/tool-catalog.mjs`、`src/App.vue`：目录项、页面注册、页头隐私提示分支。
- `test/ipLookup.test.mjs`、`test/tool-catalog.test.mjs`：解析、主备切换、超时/中止、目录更新。
- `README.md`：工具表与隐私说明。

## 验证

- `pnpm test` 通过新增的单元测试。
- `pnpm build` 通过。
- 本地打开 `#/ip`，确认未点击时无请求、点击后显示 IP、主服务失败时改用备用服务、全部失败时显示错误。
