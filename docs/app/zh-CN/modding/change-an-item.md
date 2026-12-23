---
id: change-an-item
version: 2
aliases: FieldLab.PaperLabel, Weight, item, 修改物品
---
# 修改物品

物品是在脚本 `.txt` 文件里定义的，而不是在 Lua 里。本课在你自己模组的脚本中写出一个物品，并修改它的一个数值。[演示给我看](show:dev.check)


## StudioFieldLab · B42.23

`42/media/scripts/label.txt`

```text
module FieldLab
{
    item PaperLabel
    {
        DisplayCategory = Literature,
        ItemType = base:normal,
        Weight = 0.01,
        Icon = Paper,
        WorldStaticModel = SheetOfPaper,
    }
}
```

将 Weight 从 0.01 改为 0.02。重启游戏并检查新标签，然后恢复为 0.01。

## 继续阅读

- [实践课 · 纸标签](help:field-lab)
- [制作配方](help:field-recipe)
- [用 Lua 检查物品与配方](help:field-check)
