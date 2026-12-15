# KinLink · 设备协同

KinLink 为 [KinPage Mobile](https://github.com/eachroot/kinpage-mobile) 和 [KinPage](https://github.com/eachroot/kinpage) 提供设备中继。Windows 桌面主动建立 WSS 连接，手机通过 HTTPS 把请求发送给指定桌面。中继在内存中维护在线连接。设备授权、稿件和发布队列由 Windows 桌面管理。

[KinLink 官网](https://kinlink.eachroot.org/) 提供[中文配对指南](https://kinlink.eachroot.org/zh/#guide)和交稿步骤。新配对使用 `https://kinlink.eachroot.com`。桌面通过 `wss://kinlink.eachroot.com/remote/v1/connect` 连接。原有设备请继续使用二维码中的地址。设备身份与中继地址相关，请勿手动替换已有配对中的域名。

## 构建和测试

仓库名为 `kinlink`，沿用 `kin-remote` 作为可执行文件和容器名称。

使用 Go 1.27.4。

```sh
go test ./...
go build -o kin-remote ./cmd/kin-remote
./kin-remote -listen 127.0.0.1:8781
```

## Docker 部署

已有部署的 `https://remote.ethna.me` 和 `https://connect.ethna.me` 继续连接原中继。新中继独立运行，旧主机不做跨域重定向。Compose 从 Go 源码构建镜像，将中继接入 Nginx 所在的私有 Docker 网络。已有部署使用 `my_net`，其他部署可以通过 `KINPAGE_PROXY_NETWORK` 指定同一个网络。Nginx 从私有网络访问 `kin-remote:8781`。

```sh
export RELAY_IMAGE_TAG="$(git rev-parse HEAD)"
docker compose config --quiet
docker compose build
docker compose up -d --no-build
```

Nginx 的站点配置位于 [deploy/nginx/remote.ethna.me.conf](deploy/nginx/remote.ethna.me.conf)。将其装入 Nginx 的虚拟主机目录，已有部署可用它接替原站点配置。Cloudflare DNS 为公网入口启用代理，Nginx 的 TLS 证书需覆盖配置中启用的域名。修改 Nginx 配置后，执行 `nginx -t` 并重载。代理保留路径、查询参数、授权头、发布幂等键和 WebSocket Upgrade。

```sh
curl -fsS -o /dev/null -w '%{http_code}\n' https://kinlink.eachroot.com/healthz
```

健康检查返回 `204`。替换中继容器后，Windows 会重新建立连接，手机可继续使用已有的配对身份和任务 ID。回滚时，将 `RELAY_IMAGE_TAG` 指向本机保留的上一版镜像，再运行 `docker compose up -d --no-build`。

从旧部署升级时，先启动新容器，再替换并重载 Nginx 站点配置。公网健康检查通过后，停止旧容器，让桌面连接到新容器。

## /remote/v1 接口

- Windows 通过 `GET /remote/v1/connect` 升级到 WebSocket，使用安装凭据作为 Bearer。中继用该凭据的 SHA-256 摘要标识目标桌面。
- 手机使用 `/remote/v1/desktops/{hostId}/` 下的 `POST pair`、`GET mobile/workspace`、`GET mobile/sites`、`GET/POST mobile/publish-tasks` 和 `GET mobile/publish-tasks/{taskId}`，携带自己的 Bearer 凭据。
- 中继将方法、路径、查询参数、请求体、设备凭据、`X-Kinpage-Desktop-Id` 和 `Idempotency-Key` 传给目标桌面。桌面核对设备权限并返回状态码和响应体。桌面离线时中继返回 `503`。

WebSocket 请求帧使用 `id`、`method`、`path`、`query`、`credential`、`desktopId`、`operationId` 和 `body`。响应帧使用相同的 `id`，以及 `status` 和 `body`。`body` 是 Base64 编码的字节数据。现有桌面和手机的连接地址与协议版本以这份接口为准。
