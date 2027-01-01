# ACLiveFrame R5.3.0 · 直播弹幕工具箱社区版

基于 [ACFUN-FOSS/ACLiveFrame](https://github.com/ACFUN-FOSS/ACLiveFrame) 的社区维护分支，面向 AcFun 主播。支持实时弹幕、投桃目标与贡献榜、超级聊、桃友会、点歌与歌回，以及 OBS 浏览器挂件。此版本由社区维护，未获 AcFun 官方背书。

**[下载 Windows 64 位安装版](https://github.com/JackySWL/ACLiveFrame/releases/download/v5.3.0/Setup.exe)** · [免安装 ZIP](https://github.com/JackySWL/ACLiveFrame/releases/download/v5.3.0/ACLiveFrame-Encore-Win64.zip) · [全部附件与校验值](https://github.com/JackySWL/ACLiveFrame/releases/tag/v5.3.0)

![甜酷、像素与国风主题的实际挂件示例](docs/guide530/00-cover.png)

## 从一代换过来，有什么变化？

| 想做什么 | 二代社区版怎么用 |
| --- | --- |
| 搬回旧设置 | 首页自动查找一代资料，预览账号、皮肤、表情、名单和超级聊。投桃与场次记录可选合并。 |
| 开播前看效果 | 首页「模拟直播」可以在 OBS 里看弹幕、礼物和投桃，不用开播或付费。开播助手可检查准备情况。 |
| 给老观众专属欢迎 | 「直播 → 桃友会」自定义等级、图标、欢迎语和会员抽奖。默认每月投桃达 520、1314、1980 桃有对应等级，也可按礼物价值达标。身份有效 30 天，升级或跨月重新达同档可刷新，同月同档不重复刷新。仅在本工具箱生效。 |
| 让直播间更有辨识度 | 「皮肤与挂件」预览主题和超级聊。普通礼物保留平台原图，投桃有 10、66、233、520 四档效果。礼物和投桃均可触发超级聊，门槛可调。 |
| 控制观众看到什么 | 「实时弹幕」分主播端和观众端设置礼物与投桃。超级聊、独立投桃目标和贡献榜要分别检查。 |
| 整理歌回 | 「插件管理 → 点歌与歌回 → 个人曲库」支持 TXT 一键导入，每行一首，可写「歌名 \| 歌手」（分隔符用英文竖线）。最近手动新增的三首标 New，本场点歌统计保留跳过记录并标记库外歌曲。 |
| 延续一代常用工具 | 在插件管理里找投票、限时抽奖、正倒计时、随机数和带数字键盘的计算器。 |
| 出现问题 | 打开「系统 → 故障自救」按提示排查，必要时导出日志。反馈前检查隐私，勿公开账号资料、密钥或备份。 |

## 安装和源码

Windows 10 / 11 x64 推荐下载 Setup.exe。双击后可浏览选择安装目录，以后从桌面快捷方式启动。免安装版请全部解压后运行 ACLiveFrame.exe。两种选一种即可，二代各版本共用本机用户资料。安装包未签名，可对照发行页的 SHA256SUMS.txt 校验。需要源码请看下方开源许可。

## 一代主播怎么搬家？

1. 下播后从托盘退出一代，保留原件。已用过二代，先在「系统 → 系统设置 → 直播偏好与备份」备份设置与素材并导出统计。桃友会记录在「月度统计」另行备份。
2. 登录自己的主播账号，在首页点「从一代迁移」。如果没找到，把一代「配置备份」导出的 backup.zip 放在桌面，再点「重新查找」。

![从一代迁移入口](docs/guide530/02-home.png)

3. 核对账号、时间和预览。默认优先保留二代已改偏好。只搬设置就保持历史选项未勾选。确需合并投桃和场次时再勾选，同日已有记录保留二代的。**恢复设置不能撤销统计合并。**
4. 点显示自己账号的「确认导入」，核对皮肤和挂件，重开二代再看一次。登录、推流密钥、推流软件路径和服务端口需另行确认。详见[迁移指南](主播迁移指南.md)与[使用和回退](使用与回退.md)。

![确认账号和可选的历史合并项，图中为模拟账号](docs/guide530/03-import.png)

## OBS 先彩排，再开播

在「直播 → 房间管理 → OBS 与推流」复制自己电脑上的弹幕流链接。打开 OBS，双击原浏览器来源更换网址，或点「来源 → ＋ → 浏览器」添加。超级聊、投桃目标和贡献榜分别添加。保持工具箱运行，单用浏览器挂件无需开启 OBS WebSocket。

确认未推流、未录制，到首页点「模拟直播 → 开始模拟 → 演示一组事件」。核对 OBS 中昵称、特效和摆放位置，再点「结束模拟」。

![模拟直播中测试投桃效果](docs/guide530/06-show.png)

本版调整了弹幕采集和断线恢复、投桃去重与身份识别、礼物连击。完成离线测试，修复后未再实播。历史误计数据不会自动扣除。反馈时请隐藏登录信息、串流密钥及个人信息。

## 开源许可

整合程序按 [GNU AGPLv3](LICENSE) 发布，保留 [二代 MIT 声明](LICENSES/ACLiveFrame-MIT.txt) 和 [第三方许可](THIRD-PARTY.txt)。修改内容与日期见 [更新记录](CHANGELOG.md)。角色和第三方素材的权利说明见 [NOTICE](NOTICE.md)。[免费下载对应源码和安装工程](https://github.com/JackySWL/ACLiveFrame/releases/tag/v5.3.0)，请使用发行附件中的 Source.zip 和 Setup-Source.zip，包含复建材料。

[隐私说明](PRIVACY.md) · [安全说明](SECURITY.md)

## 工程说明

从二代 R5.2 分出独立的 Windows x64 工程。构建只读取本工程依赖、锁文件、resources/effects、native/model、native/assets 和本地固定的 AcFun SDK。tests/v1 是用于兼容验证的样例，不会启动一代或读取主播资料。没有 classic/node_modules、Vue CLI、Webpack 4、旧登录进程、预先安装的 R5 或 OpenSSL 旧兼容开关依赖。

## R5.2.3 工具合集

在二代「插件管理 → 工具」中按一代可见操作实现数字键盘、正计时、倒计时与随机数。保留时钟、浏览器挂件、桌面显示和模拟直播。计算逻辑在 native/model/calculator.ts，计时文本由 native/model/toolTime.ts 提供。没有引入新运行依赖。独立验证可在构建后运行 node --test phase7-r523.test.cjs，另在临时自检环境设置 ACL_R523_ONLY 为 1，运行 node scripts/self-check.cjs ../ACLiveFrame-Win64/ACLiveFrame.exe。完整窗口验证前清除此环境变量。

## R5.2.2 互动彩排

集成版使用原 OBS 地址切换内存里的模拟场次。模拟过程中不会主动连接 OBS 控制服务。独立离线模拟构建仍用临时端口。模拟投票、抽奖、点歌队列和工具与正式数据隔离，彩排会在换页时保留，结束模拟后退出。正式推流前请确认挂件恢复。表情和徽章按本机账号保存。手动推流是首次使用的默认方式。

## R5.2.1 迁移修订

首次使用请先读 [主播迁移指南](主播迁移指南.md)。本次修改见 [版本记录](CHANGELOG.md)，不改变内测资料目录。自动查找、手选 ZIP 与一代 JSON 数据使用相同字段转换逻辑。导入前会备份，只有勾选或另行确认才合并统计。

执行 node scripts/verify.cjs 核验所有离线测试。默认将 Node 测试并发限制为两个进程，资源紧张时可通过环境变量 ACL_TEST_WORKERS 设为 1。构建后在独立测试会话设置 ACL_R521_ONLY 为 1，用 scripts/self-check.cjs 检查模拟账号切换、来源变化、写入故障、素材加载、撤销与换机备份。清除此环境变量再做完整窗口检查。

## R5.2 帮助与自救

- 首页文档使用四步图解和十一项常见问题。点击示意图可打开相应页面，说明、图形和开源声明随程序离线提供。
- 开播助手按推流方式显示准备进度。手动推流不要求 OBS 控制连接。浏览器挂件和控制 OBS 的设置分别说明。
- 新增「系统 → 故障自救」。简洁模式也能检查状态、重连挂件和弹幕、管理恢复点。重连和恢复前需要确认。
- 点击「导出故障日志」在本机生成 ZIP。只导出受限的诊断字段，附上一次运行的异常分类需另行勾选。详见 PRIVACY.md。
- 公告栏补充测试主播致谢、反馈 QQ 和本版使用的开源声明。保留 R5.1 的双端显示规则，未引入新依赖或改动资料目录。

在独立测试会话将环境变量 ACL_R52_ONLY 设为 1，执行脚本 scripts/self-check.cjs 并传入已打包的 ACLiveFrame.exe 路径，可验证图解跳转、简洁模式、模拟 OBS、恢复撤销和诊断 ZIP。测试阻止打开真实文件夹，也不使用当前登录资料。

观众端和主播端可分别选择礼物和投桃。默认公开版和内测版均可显示投桃、超级聊、目标和贡献榜。

初次使用请看 [新手试用指南](新手试用指南.txt)、[桃友会使用指南](桃友会使用指南.md) 和 [主播迁移指南](主播迁移指南.md)。

R5 在直播栏增加桃友会。月度账本按主播 UID 分开，以北京时间自然月核算、以毫秒记录 30 天权益。消息接收、弹幕、抽奖、返场点歌均沿用本机二代宿主。记录来自平台的投桃通知与礼物事件，不会向公屏自动发送会员消息。游客演示使用临时内存账本。

R5 在完整包自检前设置环境变量 ACL_R5_ONLY 为 1 可单独检验入会、徽章、月报、备份、抽奖及挂件。测试使用临时配置和虚构账号，结束后清空该环境变量。源码中执行 node --test phase7-r5.test.cjs 可单独复测规则与数据，执行 node --max-old-space-size=96 --expose-gc phase7-r5-bench.cjs 可检验短时负载。上述命令需先完成项目构建。

在未启动其他工具箱的测试机上，使用下述完整包自检命令可检查主要页面和本机挂件。先将环境变量 ACL_R4_ONLY 设为 1 再执行同一条自检命令，会单独检查礼物条件、贡献榜、皮肤、分类样式和离线试色页。测试完把变量设为空，再运行完整自检。两次使用独立的游客资料，依次运行。

## 在 Windows x64 上构建

原工程使用 Node 24.22.3 与 npm 10.9.2。本次 R5.2.3 在现有离线依赖上用 Node 22.17.0 和 npm 10.9.2 构建。若使用该 Node 22 版本运行 scripts/verify.cjs，请在该次 PowerShell 会话中设置 `$env:NODE_OPTIONS="--experimental-strip-types"`。用 PowerShell 在此目录执行，预留数 GB 空间。首次安装依赖需要 npm 官方仓库。npm 已有对应缓存时可加 --offline。不要对正在使用的安装目录执行 npm ci。

```powershell
npm.cmd ci --ignore-scripts --no-audit --no-fund
New-Item -ItemType Directory -Path downloads -Force | Out-Null
curl.exe -fL https://github.com/electron/electron/releases/download/v45.8.2/electron-v45.8.2-win32-x64.zip -o downloads/electron-v45.8.2-win32-x64.zip
curl.exe -fL https://github.com/TryGhost/node-sqlite3/releases/download/v6.0.1/sqlite3-v6.0.1-napi-v6-win32-x64.tar.gz -o downloads/sqlite3-v6.0.1-napi-v6-win32-x64.tar.gz
node scripts/bootstrap.cjs downloads
npm.cmd run build
npm.cmd run verify -- --stress
node scripts/pack.cjs ../ACLiveFrame-Win64 --public
node scripts/self-check.cjs ../ACLiveFrame-Win64/ACLiveFrame.exe
```

- 默认打包和 --public 均启用观众端投桃功能。--host-only 是单独的仅主播显示模式。请用不同的输出目录。
- 运行 node scripts/check-peach-output.cjs ../ACLiveFrame-Win64 public 验证挂件、事件和语音。
- 在独立 PowerShell 会话将 $env:ACL_R51_ONLY 设为 '1'，执行 scripts/self-check.cjs 检查开关与房间事件。测试窗口只用临时资料。
- 如果已下载这两个存档，可把 downloads 换成存档所在目录。bootstrap 先校验两个 SHA-256，再调用 tar.exe 解包。Electron 摘要与官方 SHASUMS256.txt 核对，SQLite 固定本次下载的内容摘要。首次安装完成后，应用运行不依赖 npm。
- 开发工作区的离线复建可用 work/phase5/npm 缓存和 work/phase5 下的两份存档。源码 ZIP 不包含 npm 缓存或运行时二进制。依赖版本固定在 package-lock.json。
- pack 默认要求新目录。开发时 npm.cmd start 启动已编译的客户端。self-check 使用独立的临时空资料，限制浏览器联网，只连接本机模拟端口，不代替实播验收。请先关闭使用测试端口 26299、26399、26496 的其他程序。
- 编译器固定 TypeScript 6.0.3，单文件转换和一代断言使用 transpileModule API。未切换到 TS 7。AcFun SDK 1.1.0 采用二代现有接口的本地固定快照，配有原许可证和更新后的运行依赖。Socket.IO 4.8.4 保持当前协议。原版 Vue 小程序仍在单独隔离的兼容页中按需加载 Element Plus、Vue 单文件组件加载器、日期和事件兼容接口。
- 宿主与工程版本分别由 Electron 包和 package.json 指定。scripts/notices.cjs 会汇总依赖许可文本。既有许可文件位于 native/LICENSE、native/LICENCES_CN、vendor/acfunlive-http-api/LICENSE。编译后另有 THIRD-PARTY.txt 与 native/lib/COMPAT-LICENSES.txt。

主播换版另见「主播迁移指南.md」。软件包中固定加载器文件只含 Vue 3 浏览器实现。SDK 及预构建产物的上游可重建性仍需审查。Windows 安装与打包核验另需 Python 3.11+ 和 .NET Framework 4.x 的编译器。
