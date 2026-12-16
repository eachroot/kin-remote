# KinLink · 设备中继

[EachRoot（森邻）](https://github.com/eachroot) 的 **KinLink（邻通）** 让 [KinPage Mobile（邻页移动端）](https://github.com/eachroot/kinpage-mobile) 和 [KinPage（邻页）](https://github.com/eachroot/kinpage) 协同写作与发布。[KinLink 仓库](https://github.com/eachroot/kinlink)提供设备中继服务。为保持已有部署可用，服务程序和容器沿用 `kin-remote`。

KinLink 通过 `kinlink://pair` 配对。Windows 桌面主动建立 WSS 连接，手机通过 HTTPS 把请求发送给指定桌面。中继在内存中维护在线连接。设备授权、稿件和发布队列由 Windows 桌面管理。

## 域名规划与切换验收

[KinLink 官网](https://kinlink.eachroot.org/) 提供[中文配对指南](https://kinlink.eachroot.org/zh/#guide)和交稿步骤。

新配对默认中继为 `https://kinlink.eachroot.com`，保留 `/remote/v1` 接口与 HTTPS、WSS 传输方式。中继子域直接处理请求，不跳转到官网。

[桌面端](https://github.com/eachroot/kinpage/blob/main/windows/internal/remoteworkspace/host.go)用中继源地址派生主机标识，[设备授权](https://github.com/eachroot/kinpage/blob/main/windows/internal/remoteworkspace/devices.go)也绑定这个地址。切换域名会改变主机标识，手机保存的原连接无法直接复用。

1. 切换前核对待发稿件和在途任务，确认已受理任务的结果，避免在新连接上重复提交。
2. 配好新域名的 DNS、TLS 和代理，验证 `/healthz` 返回 204、`/remote/v1/connect` 可建立认证 WebSocket 连接。更新桌面中继设置，重新生成 `kinlink://pair` 二维码供手机扫码。
3. 用测试站点核对配对后的工作区，提交带图稿件。模拟回执丢失后使用同一操作 ID 重试，应只生成一个任务。确认离线时返回 503，重连后能查询任务，撤销授权后返回 401。

## 构建和测试

使用 Go 1.27.4。

```sh
go test ./...
go build -o kin-remote ./cmd/kin-remote
./kin-remote -listen 127.0.0.1:8781
```

## Docker 部署

已停用的官方中继不再接受配对。设备切换到 `https://kinlink.eachroot.com` 时须重新扫码。设备授权绑定原始主机，HTTPS 和 WSS 不做跨域跳转。Compose 从 Go 源码构建镜像，将中继接入 Nginx 所在的私有 Docker 网络。网络名由 `KINLINK_PROXY_NETWORK` 指定，默认使用 `my_net`。Nginx 从私有网络访问 `kin-remote:8781`。

```sh
export RELAY_IMAGE_TAG="$(git rev-parse HEAD)"
docker compose config --quiet
docker compose build
docker compose up -d --no-build
```

Nginx 的站点配置位于 [deploy/nginx/kinlink.eachroot.com.conf](deploy/nginx/kinlink.eachroot.com.conf)。将其装入 Nginx 的虚拟主机目录。Cloudflare DNS 为公网入口启用代理，Nginx 的 TLS 证书需覆盖 `kinlink.eachroot.com`。修改 Nginx 配置后，执行 `nginx -t` 并重载。代理保留路径、查询参数、授权头、发布幂等键和 WebSocket Upgrade。

先更新中继，再更新手机和桌面。过渡期接受 `X-KinLink-Desktop-Id` 和旧版 `X-Kinpage-Desktop-Id`，两者同时出现时值必须相同。重复或冲突的请求头返回 412，不转发发布请求。配对和任务的请求体、操作 ID 与 WebSocket 帧保持不变。

```sh
curl -fsS -o /dev/null -w '%{http_code}\n' https://kinlink.eachroot.com/healthz
```

健康检查返回 `204`。在同一地址替换中继容器后，Windows 会重新建立连接，手机可继续使用已有的配对身份和任务 ID。回滚时，将 `RELAY_IMAGE_TAG` 指向本机保留的上一版镜像，再运行 `docker compose up -d --no-build`。

从旧部署升级时，先启动新容器，再替换并重载 Nginx 站点配置。公网健康检查通过后，停止旧容器，让桌面连接到新容器。

## /remote/v1 接口

- Windows 通过 `GET /remote/v1/connect` 升级到 WebSocket，使用安装凭据作为 Bearer。中继用该凭据的 SHA-256 摘要标识目标桌面。
- 手机使用 `/remote/v1/desktops/{hostId}/` 下的 `POST pair`、`GET mobile/workspace`、`GET mobile/sites`、`GET/POST mobile/publish-tasks` 和 `GET mobile/publish-tasks/{taskId}`，携带自己的 Bearer 凭据。
- 中继将方法、路径、查询参数、请求体、设备凭据、`X-KinLink-Desktop-Id` 和 `Idempotency-Key` 传给目标桌面。桌面核对设备权限并返回状态码和响应体。桌面离线时中继返回 `503`。

WebSocket 请求帧使用 `id`、`method`、`path`、`query`、`credential`、`desktopId`、`operationId` 和 `body`。响应帧使用相同的 `id`，以及 `status` 和 `body`。`body` 是 Base64 编码的字节数据。
