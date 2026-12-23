---
id: field-recipe
part: modding
version: 1
order: 9
aliases: craftRecipe, recipe, receta, recipes, crafting, inputs, outputs, 制作配方
related: field-check, field-translate, change-an-item
---
# 制作配方

Project Zomboid 42.23.0 · 测试世界

把一张纸制成一张标签。先创建物品。同一模块的两个定义分别放在不同文件。

## 动手试试

保存并重启游戏。携带 Base.SheetPaper2 靠近工作台面。在制作菜单搜索标签。记录纸张数，先取消一次，再完成一次。

`42/media/scripts/make_label.txt`

```text
module FieldLab
{
    craftRecipe FieldLabMakeLabel
    {
        time = 40,
        Tags = AnySurfaceCraft,
        category = Misc,
        inputs
        {
            item 1 [Base.SheetPaper2],
        }
        outputs
        {
            item 1 FieldLab.PaperLabel,
        }
    }
}
```

## 检查结果

![制作配方](img:lab-recipe)
*完成后应少一张纸，多一张标签。找不到配方时按下一课检查 FieldLab.FieldLabMakeLabel。若为灰色则检查材料和台面。*

## 继续阅读

- [用 Lua 检查物品与配方](help:field-check)
- [翻译标签](help:field-translate)
- [修改物品](help:change-an-item)
