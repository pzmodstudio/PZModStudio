---
id: field-menu
part: modding
version: 1
order: 12
aliases: OnFillInventoryObjectContextMenu, modData, right click, context menu, interfaz, UI, 右键菜单与持久化
related: field-translate, field-mp, first-lua
---
# 右键菜单与持久化

Project Zomboid 42.23.0 · 测试世界

本单人练习中客户端添加菜单选项。回调只在所选标签上写入标记。

## 动手试试

同时安装翻译文件。制作一张标签，在背包里右键标记。重新打开菜单，与新标签比较。

`42/media/lua/client/FieldMenu.lua`

```lua
local function mark(item)
    item:getModData().fieldLabMarked = true
    print("[FieldLab] marked")
end
local function menu(player, context, selection)
    if isClient() then return end
    local items = ISInventoryPane.getActualItems(selection)
    local item = items[1]
    if item and item:getFullType() == "FieldLab.PaperLabel"
        and not item:getModData().fieldLabMarked then
        context:addOption(getText("ContextMenu_FieldLabMark"), item, mark)
    end
end
Events.OnFillInventoryObjectContextMenu.Add(menu)
```

## 检查结果

只有未标记的标签显示该选项。保存后重载。多人模式启用前应由服务器决定是否允许操作。

## 继续阅读

- [翻译标签](help:field-translate)
- [双人动作测试](help:field-mp)
- [你的第一段 Lua](help:first-lua)
