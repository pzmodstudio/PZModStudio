---
id: field-assets
part: modding
version: 2
order: 19
aliases: FMOD, Blender, animation, model, modelos, sonido, vehículos, textures, 车辆模型、动画与声音
related: game-vehicles, monitor, field-release
---
# 车辆模型、动画与声音

Project Zomboid 42.23.0 · 测试世界

在独立测试模组使用原创素材。从车辆脚本追踪模型、材质和音效标识。记录轴向与比例。

## 动手试试

先检查静止模型。对比两侧轮心和车门转轴，再分别测试动画、声音，核对路径和大小写。

## 检查结果

进出车辆两次。声音重复时检查重复事件，车门偏移时检查转轴。修改后重启并对比可用版本。

在 42.23 打开 media/scripts/generated/vehicles/vehicle_car_normal.txt。区分脚本名 Base.CarNormal 与模型引用 Vehicles_CarNormal。修改几何形状前，先用独立 ID 测试原模型。

## 继续阅读

- [车辆与维护](help:game-vehicles)
- [监控中心](help:monitor)
- [更新自己的模组](help:field-release)
