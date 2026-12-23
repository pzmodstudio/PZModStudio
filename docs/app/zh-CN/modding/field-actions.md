---
id: field-actions
part: modding
version: 2
order: 15
aliases: timed action, acciones temporizadas, ISTimedActionQueue, ISHandcraftAction, cancel, 计时动作与取消
related: field-recipe, field-mp, first-lua
---
# 计时动作与取消

Project Zomboid 42.23.0 · 测试世界

用配方观察开始、进度、取消和完成四个阶段。

## 动手试试

在台面旁用一张纸开始制作，中途取消，再完整执行。自定义动作消耗材料前应再次验证条件。

## 检查结果

取消时保留纸张，完成后只消耗一次。在游戏 Lua 中查找 ISHandcraftAction。进度显示与背包修改应分离。

使用 AnySurfaceCraft 时，将工作面设为 nil 可能导致有效配方无法使用。检查 ISEntityUI.FindCraftSurface(player, 2) 和 ISEntityUI.HandcraftStart 中的队列。加入队列并不代表操作已完成。

## 继续阅读

- [制作配方](help:field-recipe)
- [双人动作测试](help:field-mp)
- [你的第一段 Lua](help:first-lua)
