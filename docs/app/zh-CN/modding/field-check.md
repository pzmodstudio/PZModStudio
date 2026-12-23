---
id: field-check
part: modding
version: 1
order: 10
aliases: OnGameBoot, debug, item not found, console.txt, 用 Lua 检查物品与配方
related: field-loot, field-menu, monitor, developer
---
# 用 Lua 检查物品与配方

Project Zomboid 42.23.0 · 测试世界

文件检查检测语法错误。这里直接查询游戏实际加载的内容。

## 动手试试

添加共享文件，仅加载练习模组和必要工具。在本次 console.txt 搜索 [FieldLab]。比较初始消息与 OnGameBoot 回调。

`42/media/lua/shared/FieldLab.lua`

```lua
FieldLab = FieldLab or {}
function FieldLab.check()
    local sm = getScriptManager()
    local item = sm:getItem("FieldLab.PaperLabel")
    local recipe = sm:getCraftRecipe("FieldLab.FieldLabMakeLabel")
    print("[FieldLab] item=" .. tostring(item ~= nil))
    print("[FieldLab] recipe=" .. tostring(recipe ~= nil))
end
Events.OnGameBoot.Add(FieldLab.check)
print("[FieldLab] loaded")
```

## 检查结果

应看到 loaded、item=true 和 recipe=true。在 42.23 中短名称返回 false。若两者都失败，先检查实际副本与日志首个错误。

## 继续阅读

- [书桌战利品](help:field-loot)
- [右键菜单与持久化](help:field-menu)
- [监控中心](help:monitor)
- [开发者](help:developer)

## 排查模组冲突

复制配置，只启用目标模组和依赖项，新建测试世界。记录游戏版本、模组 ID、加载顺序和首个错误。加入其余模组的一半并保留依赖关系。重启游戏，对出错的一组重复此步骤。若两组单独运行都正常，请测试跨组组合。最后用原始列表只移除可疑模组进行验证。切勿覆盖主存档。

## console.txt

将 loaded 改为 loaded-v2 并重启。若仍显示旧消息，检查是否存在相同 ID 的副本。在测试副本中删除 label.txt 最后的花括号。找到首个脚本错误，恢复括号后重启。
