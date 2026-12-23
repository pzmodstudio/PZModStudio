---
id: first-lua
version: 2
aliases: lua, 代码, 事件, 第一个 lua, 输出, 你好, 控制台
---
# 你的第一段 Lua

模组的代码是 Lua，放在 `media/lua/` 下的文件里。[制作模组](help:make-a-mod)创建的模组已经带有一个 Lua 文件，游戏加载它时会输出模组的名称。本课修改这一行，再到日志里把它找出来。[演示给我看](show:dev.check)

## 步骤

1. 打开新模组自带的 Lua 文件，它在模组的 `42/media/lua/` 文件夹下。
2. 修改它输出的文字，并保存文件。
3. 在[开发者](help:developer)中点击**检查每个文件**。
4. 点击**只启用此模组启动游戏**，然后打开[监控中心](help:monitor)：你的那一行就在日志里。

## 代码何时运行

文件在游戏加载模组时运行。必须等玩家进入世界后才能执行的代码，应放在订阅了 `OnGameStart` 这类事件的函数里。向 `Events.*.Add` 订阅有名字的函数，不要订阅匿名函数。

## 另见

- [测试你的模组](help:test-your-mod)：开发者提供的试用工具。
- [加载顺序](help:load-order)：每个模组的文件何时运行。
- [修改物品](help:change-an-item)：大多数模组的另一半，在脚本里。

## OnGameStart

```lua
local function onFieldStart()
    print("[FieldLab] OnGameStart")
end
Events.OnGameStart.Add(onFieldStart)
```

## 继续阅读

- [用 Lua 检查物品与配方](help:field-check)
- [右键菜单与持久化](help:field-menu)
- [计时动作与取消](help:field-actions)
