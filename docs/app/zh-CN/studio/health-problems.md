---
id: health-problems
version: 1
aliases: 问题代码, missing_dependency, file_conflict, function_overridden, floods_console, 社区规则, 已知问题
---
# 每个问题的含义

诊断中的每一行都带有一个简短的代码。本页按主题分组，说明每个代码的含义。

## 前置模组、顺序和版本

- `missing_mod`（未安装）：你列表中的某个模组不在磁盘上。如果有一个已安装的模组 ID 几乎相同，它会提议改为启用那个模组。
- `not_for_build`、`outside_version_range`、`invalid_mod_info`：游戏不会在你的版本上加载这个模组，或者它的 `mod.info` 有问题。
- `missing_dependency`：该模组需要另一个没有安装的模组。
- `dependency_not_enabled`：需要的模组已安装但已禁用。
- `dependency_after`、`load_after_order`、`load_before_order`：两个模组的顺序不对。
- `dependency_unavailable`：某个需要的模组自己无法加载。
- `incompatible`：该模组说明它与你已启用的另一个模组不兼容。
- `duplicate_entry`：同一个模组在列表中出现了两次。
- `two_mod_managers`：除了 Studio Link 之外，还启用了另一个会绘制游戏模组界面的模组管理器。
- `workshop_update_pending`：Steam 上有一个更新的版本还没下载。服务器会拒绝模组版本不同的玩家。

## 两个模组带有的文件

- `file_conflict`：两个模组带有同一个文件，游戏只使用最后一个。
- `file_conflict_on_purpose`（**替换其基础模组的文件**）：游戏使用其副本的那个模组依赖另一个模组（是其基础模组的补丁），所以它是有意替换该文件的。无需任何操作，也无需合并：合并会把补丁去掉的内容带回来。
- `file_conflict_on_purpose_stale`（**不再需要的合并**）：你的补丁包里还带着一个文件的合并版本，而这个文件是某个补丁有意替换的，之后又有模组改了它，所以游戏读到的是过时的副本。把这个文件从补丁包里拿出来（**从补丁包中拿出**）：游戏就会使用补丁自己的副本。

关于同一个定义的行可以用**按文件**展开，查看每个模组的文件。在那里点击一个定义可以在合并器中打开它。

## 两个模组修改的函数和定义

- `function_overridden`（**切断了另一个模组**）：某个模组在另一个模组修改了游戏（或另一个模组）的某个函数之后又替换了它，于是那次修改永远不会运行。当一个模组的许多函数被另一个模组切断时（同一个模组的两个版本同时启用），会合并成一行。启用 Studio Link 时会在运行中的游戏里核实：该行会显示**在运行中的游戏里看到**，或者当游戏中用的是另一个模组的版本时显示 `function_seen_other`（**游戏中是另一个版本**）。当胜出的模组依赖被它切断的模组时（是其基础模组的补丁），这是有意为之：该行会说明无需任何操作，也不提供移动，因为游戏总是先加载被依赖的模组。
- `tiledef_clash`：两个模组用同一个 `tiledef` 编号、不同的图块表来登记图块，所以有些图块会显示成另一个模组的，或者消失。只保留一个启用，或请作者改一下编号。`file_conflict` 行也会说明上次游戏的日志（使用同样的列表）是否证实了游戏用的是哪一份。
- `script_definition_conflict` 和 `translation_conflict`：两个模组以不同方式定义了同一个物品、配方或名称；最后加载的那个胜出。以 `_stale` 结尾的行表示你以前合并过，但之后某个模组有了变化；`_settled` 表示你的补丁包已经解决了它。

## Java、游戏文件夹和控制台

- `java_link_broken`（**Java 比此版本旧**）：该模组的 Java 用到了已安装游戏中已经没有的类、方法或字段（某次更新改了它们）。这段代码运行时会失败。如果监控中心显示它失败了，请找找该模组的更新或禁用它；如果它能正常工作，说明该模组会先做检查。
- `game_folder_changed`（**游戏文件夹有变化**）：游戏运行期间，它自己文件夹中的文件发生了变化，而游戏从不往那里写入。本应用会在游戏打开和关闭时比较游戏文件夹、Zomboid 文件夹（不含存档和日志）以及 ZombieBuddy 的文件夹，仅在本应用打开时进行。
- `floods_console`（在模组列表中显示为**刷满控制台**）：在你上次游戏中，这个模组往控制台写了超过 1,000 行错误。这会拖慢游戏，还会掩盖其他模组的错误。请在监控中心中查看它们，或禁用该模组。

## 规则和这台电脑学到的

- `user_rule_order`：你自己的某条加载顺序规则被违反了。
- `community_rule_order`、`community_incompatible`、`community_known_issue`、`community_successor`：Studio 的规则和模组索引对你的模组的说明。已知问题带有**不再发生**：在这台电脑上不会再显示。
- `learned_issue`：某个模组在你使用同一版本的 3 次或更多游戏中出现的错误（见[这台电脑学到了什么](help:health-doctor)）。

## 你的补丁包

- `package_built_for_other_list`：你的 Studio 补丁包是用与此配置方案不同的模组列表制作的。
- `package_file_stale`：你的补丁包带有某个模组文件的旧副本，而该模组之后修改了那个文件。游戏读取的是旧副本。
- `package_file_differs`、`package_file_orphan`：你的补丁包带有一个列表中只有一个模组提供的文件，或列表中没有任何模组提供的文件。如果不再需要，就把它拿出来。

## 安全与备注

- `security_executable`、`security_script`、`security_java`、`security_lua`：模组可能做的超出模组范围的事，在**安全**标签页中（[见检查你的模组](help:health-mods)）。
- `security_java_unreadable`（**Java 未检查**）：某个模组的 jar 无法读取（不是有效的 zip，或太大），所以安全检查没有检查它。未检查不等于干净；无需处理。
- `compatible_copy`、`shadowed_copy`、`updated_since_last_play`：关于使用的是模组的哪一份副本、有什么变化的说明。

## Studio 的规则和索引

Studio 内置了加载顺序规则、不能搭配的模组组合，以及附带修复办法的已知问题索引。它们随本应用的每个版本提供；不会下载任何东西，也不会发送任何东西。它们显示为 `community_*` 行。当模组自己的文件显示问题已经没有了（某次更新修好了相关文件），或者模组在发现问题之后有了变化、而你的游戏记录中不再出现那行日志时，已知问题会被自动略去。**不再发生**可以手动略去一项。

## 另见

- [检查你的模组](help:health-mods)：标签页、修复按钮和一次修复多个。
- [医生与这台电脑学到了什么](help:health-doctor)：`learned_issue` 的来源。
- [合并器](help:merger)：解决文件和定义冲突。
