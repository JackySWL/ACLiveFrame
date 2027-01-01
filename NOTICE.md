# ACLiveFrame 社区修改版 R5.3.0

2027-01-01 更新。基于原工具箱的社区修改版，保留上游及各组件许可。功能更新见 CHANGELOG.md。安装版在「源码与许可」中附带对应源码和安装工程。

## 星糖三重奏专属插画

三套主题的主绘、四档投桃及谢礼插画由项目维护者根据主播角色参考图制作。维护者已确认上述角色素材可随本版软件与对应源码公开发布。其他用途请向权利人确认。代码许可与角色、原画和插画的授权分别处理。

## 依赖声明复核

- lodash-unified 1.0.3 与 webworkify-webpack 2.1.5 依据 npm 版本声明附 MIT 标准条款。发布包未附专属版权行，作者字段仅作来源记录，未推断权利人或年份。
- vue-cropper 1.1.4 的 npm 声明为 ISC，同一版本 gitHead 对应仓库 LICENSE 为 MIT。附 ISC 标准条款及该提交 MIT 原文。两者适用关系仍待确认。
- 许可来源与摘要见源码 LICENSES/sources.json 和安装目录 licenses/supplemental/sources.json。补充正文不改变原有许可。

## 来源与许可

- 二代 [ACLiveFrame](https://github.com/ACFUN-FOSS/ACLiveFrame) 原作者字段为肥群主，README 标注 MIT。维护者已提供向原开发者申请修改、Fork 和开源发布的授权回复。授权沟通记录留在维护者处。保留原作者与贡献者声明。
- [一代直播工具箱](https://github.com/ACFUN-FOSS/acfunlive-toolbox-client-Public) 和原作者、贡献者的兼容代码、历史模型及测试样例随原有 [AGPLv3](https://github.com/ACFUN-FOSS/acfunlive-toolbox-client-Public/blob/master/LICENSE) 文本保留。根目录 LICENSE 是 native/LICENSE 的逐字节副本，中文参考见 native/LICENCES_CN。原始免责声明在应用内保留，描述的是一代。本整合程序按 GNU AGPLv3 发布。二代原代码及其他组件保留各自许可。原作不提供超出适用法律要求的担保。
- AcFunLive HTTP API 1.1.0 固定构建快照的 MIT 声明见 vendor/acfunlive-http-api/LICENSE。Vue 3 小程序加载器为 vue3-sfc-loader 0.9.5 的 Vue 3 浏览器文件，MIT 声明和摘要见 vendor/vue3-sfc-loader。二进制包对应文件放在 licenses/vendor。它们的许可各自适用。
- dependencies.json 收录锁文件与两项随附依赖，THIRD-PARTY.txt 汇总已安装包的声明，包括构建工具。补充资料见 LICENSES/sources.json。Windows 包还包含 Electron 和 Chromium 许可、兼容层声明。缺少正文的项目见 pending，使用标准补文或存在许可差异的项目见 noticeReviews。依赖声明收集不等于完成许可审查。
- 本轮按委托要求暂缓字体、图片、音效及第三方素材的逐项核权，程序及测试样例中可能仍包含这些资源。不得据此认定可再分发。名称、图标、平台接口与第三方服务授权另核。

## 修改记录与历史版本说明

2026-12-30 更新。R5.2.3 在二代界面补齐一代工具合集操作，更新本机工具挂件及彩排计时。保留原许可和署名，仅供内部测试。

2026-12-30 更新。R5.2.2 增加同址挂件彩排、表情包卡片与打包导入、等级图标快捷上传和手动推流引导。沿用原有许可证和署名，限内部测试。

2026-12-29 更新。R5.2.1 改进一代设置识别、账号与预览校验、投桃历史合并、备份恢复和迁移界面，保留原有许可声明。本版仅用于内部验证。

2026-12-29 更新。R5.2 新增本地绘制的图文说明、开播检查与故障自救页面、只含限定字段的诊断日志。保留上游标注及一代许可文本。上游 README 标注 MIT，此处记录的是当时的版本状态。应用展示的 AcFunLive HTTP API 许可原文仅对应该组件。此修改版未公开发布。

在第五阶段 R2 基础上增加主播助手、设置恢复、OBS 执行条件、账号隔离和打包核验。源包中保留以往实现和本版修改记录。与 2.10.1 相比的逐文件 SHA-256 见 audit/changes.json。上游提交关系需进一步确认。

本版按 GNU AGPLv3 提供完整对应源码和构建、安装材料。免费下载地址 https://github.com/JackySWL/ACLiveFrame/releases/tag/v5.3.0

