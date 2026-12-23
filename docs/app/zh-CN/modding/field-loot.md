---
id: field-loot
part: modding
version: 1
order: 11
aliases: loot, botín, distributions, ProceduralDistributions, spawn, OnPreDistributionMerge, 书桌战利品
related: field-menu, field-check, load-order
---
# 书桌战利品

Project Zomboid 42.23.0 · 测试世界

定义物品不会自动生成战利品。添加一条记录并保留其他模组的内容。

## 动手试试

先安装物品，在新单人世界使用此服务端文件。DeskGeneric 中物品和权重成对出现。循环每次前进两项以免重复。

`42/media/lua/server/FieldLoot.lua`

```lua
local function addLabel()
    local desk = ProceduralDistributions.list.DeskGeneric
    if not desk then return end
    for i = 1, #desk.items, 2 do
        if desk.items[i] == "FieldLab.PaperLabel" then return end
    end
    table.insert(desk.items, "FieldLab.PaperLabel")
    table.insert(desk.items, 2)
    print("[FieldLab] DeskGeneric +1")
end
Events.OnPreDistributionMerge.Add(addLabel)
```

## 检查结果

在 console.txt 查找 DeskGeneric +1。权重 2 不等于 2%。测试多个未探索的容器，单个空书桌不能证明失败。

## 继续阅读

- [右键菜单与持久化](help:field-menu)
- [用 Lua 检查物品与配方](help:field-check)
- [加载顺序](help:load-order)
