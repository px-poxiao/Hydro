# RJOI 抢占式评测机

从已配置的私有镜像启动 Debian x86_64 ECS，实例需要能访问 rjoi.cn 的 HTTPS 和 WebSocket 服务，并启用阿里云元数据服务。无需用户数据脚本。镜像含专用账号凭据，限制镜像和快照的访问权限。每次克隆请在 ECS 选择自己的登录密钥对。

## 评测语言

制镜机使用 Debian 13 的 gcc、g++、python3、pypy3、mawk 和 diffutils。白名单包含 C、默认 C++、C++98/11/14/17/20/23 的普通及 O2 版本、Python 3 和 PyPy3。PyPy3 先检查语法，再直接运行 foo.py，避免在沙箱中重命名文件。

常驻评测机使用独立的 Debian 13 用户空间。systemd 的 rjoi-sandbox.service.d/14-toolchain.conf 通过 ES_MOUNT_CONF 指向 /opt/rjoi/edu-gcc14/mount.yaml，只读挂载 sysroot/usr。宿主机的 gcc --version 不能代表评测版本。更新或迁移时需要单独维护这套工具链，并在沙箱内验证 gcc、g++、python3、pypy3、awk、cmp。主站的语言配置存储于 hydrooj.langs，已有站点不会因默认 setting.yaml 变化而自动更新。

## 配置与验证

- configure.sh 用于准备制镜机，需先放置脚本开头检查的运行时、独立 HydroJudge 目录和专用密码文件。密码文件须归 root 所有，权限 0600。脚本不下载运行时。
- systemd 启动时预留 512 MiB，每 768 MiB 一个并发槽，上限为可用逻辑 CPU 数，至少 1 个。单任务单线程评测，内存上限 512 MiB，整题时限配置上限 600 秒。
- 用 `systemctl status rjoi-judge rjoi-sandbox` 检查服务，用 `journalctl -b -u rjoi-judge` 查看连接记录。并发数与实例标识见 `/run/rjoi/slots`。不要打印 judge.yaml 或 spot.secret。
- 评测机启动及每 60 秒查询一次抢占回收时间。收到时间后由主站在每次原子取任务时判断，只有剩余毫秒数严格大于两倍 judgeLimitMs 才可接取。无法确定时限的任务留给其他机器。此逻辑不检测用户设置的定时释放。
- 更新主站时需一并保留 handler/judge.ts、model/record.ts、lib/testdataConfig.ts 的调度改动。旧版主站会忽略 releaseAt。
- 首台克隆应确认自动连接、独立机器标识以及正常评测，再批量扩容。实例被回收前可能来不及完成编译或数据传输。
