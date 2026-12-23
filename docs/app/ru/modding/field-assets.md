---
id: field-assets
part: modding
version: 2
order: 19
aliases: FMOD, Blender, animation, model, modelos, sonido, vehículos, textures, Модели машин, анимация и звук
related: game-vehicles, monitor, field-release
---
# Модели машин, анимация и звук

Project Zomboid 42.23.0 · Тестовый мир

В отдельном моде используйте свои ресурсы. Проследите от скрипта машины до модели, текстур и звуков. Запишите оси и масштаб.

## Практика

Начните с неподвижной модели. Сверьте центры колёс и оси дверей с обеих сторон. Затем проверьте анимацию и звук. Проверьте путь и регистр.

## Проверка

Дважды сядьте и выйдите. При двойном звуке проверьте подписки, при смещении двери — ось. Перезапустите и сравните с рабочей версией.

В 42.23 откройте media/scripts/generated/vehicles/vehicle_car_normal.txt. Различайте скрипт Base.CarNormal и модель Vehicles_CarNormal. Проверьте свой ID с исходной моделью до изменения геометрии.

## Дальше

- [Машины и обслуживание](help:game-vehicles)
- [Центр мониторинга](help:monitor)
- [Обновление мода](help:field-release)
