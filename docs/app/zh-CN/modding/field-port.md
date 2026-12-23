---
id: field-port
part: modding
version: 1
order: 18
aliases: B41, B42, migration, porting, Umbrella, LuaLS, Git, IntelliSense, 迁移与工具
related: builds, field-release, developer
---
# 迁移与工具

Project Zomboid 42.23.0 · 测试世界

创建分支并保留 B41 版本。在 Lua 编辑器中打开目录，将 Umbrella 的建议与目标版本核对。

## 动手试试

将 B41 留在根目录。B42 从 42/mod.info 与 42/media 开始，共享资源放入 common。逐项对照已安装游戏的脚本、注册表、事件及 JSON 翻译。

## 检查结果

在对应游戏代码中核对每条警告。测试新世界与升级副本，记录版本。旧 Steam 分支可能下架。

## 继续阅读

- [稳定版与预发布版](help:builds)
- [更新自己的模组](help:field-release)
- [开发者](help:developer)
