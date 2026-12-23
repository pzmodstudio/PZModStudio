---
id: field-mp
part: modding
version: 2
order: 14
aliases: multiplayer, client, server, sincronización, multijugador, dedicated, replication, 双人动作测试
related: servers-test, servers-host, field-menu
---
# 双人动作测试

Project Zomboid 42.23.0 · 测试世界

菜单示例仅限单人。联机时客户端发出请求，服务器在修改物品前检查所有权、距离和原状态。

## 动手试试

使用版本和文件一致的私有测试服务器。在完整视图启用 Dev，打开服务器的双人测试。甲用一张纸制作标签并交给乙。

## 检查结果

两人重连后总共应只有一张标签。重复请求不能复制它。比较两端与 server-console.txt。静态检查不能证明同步。

双方开始时都没有标签。让 A 在工作台旁制作一张并交给 B。双方先锁定报价，再确认交易。保存后用原账号重新连接。预期 A = 0，B = 1。联机时无法使用单人标记。

## 继续阅读

- [在本机进行多人测试](help:servers-test)
- [建立服务器](help:servers-host)
- [右键菜单与持久化](help:field-menu)
