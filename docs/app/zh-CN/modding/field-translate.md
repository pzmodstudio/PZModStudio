---
id: field-translate
part: modding
version: 1
order: 13
aliases: translations, traducciones, Translate, ItemName, JSON, ContextMenu, 翻译标签
related: field-menu, developer, share-your-mod
---
# 翻译标签

Project Zomboid 42.23.0 · 测试世界

使用游戏的语言目录，与 Studio 无关。保留文件名和键名，只翻译值。

## 动手试试

先创建 EN 再添加 CN。切换简体中文并重启，分别核对背包、配方和右键菜单。

`42/media/lua/shared/Translate/EN/ItemName.json`

```json
{
  "FieldLab.PaperLabel": "Paper label"
}
```

`42/media/lua/shared/Translate/EN/Recipes.json`

```json
{
  "FieldLabMakeLabel": "Make paper label"
}
```

`42/media/lua/shared/Translate/EN/ContextMenu.json`

```json
{
  "ContextMenu_FieldLabMark": "Mark label"
}
```

`42/media/lua/shared/Translate/CN/ItemName.json`

```json
{
  "FieldLab.PaperLabel": "纸标签"
}
```

`42/media/lua/shared/Translate/CN/Recipes.json`

```json
{
  "FieldLabMakeLabel": "制作纸标签"
}
```

`42/media/lua/shared/Translate/CN/ContextMenu.json`

```json
{
  "ContextMenu_FieldLabMark": "标记标签"
}
```

## 检查结果

若显示原始键，请检查文件、大小写和 JSON。发布前核对标点、占位符和键集合。

## 继续阅读

- [右键菜单与持久化](help:field-menu)
- [开发者](help:developer)
- [分享你的模组](help:share-your-mod)
