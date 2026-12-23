---
id: field-mp
part: modding
version: 2
order: 14
aliases: multiplayer, client, server, sincronización, multijugador, dedicated, replication, Dos jugadores, una acción
related: servers-test, servers-host, field-menu
---
# Dos jugadores, una acción

Project Zomboid 42.23.0 · Mundo de prueba

El ejercicio del menú es individual. En red el cliente solicita la acción. El servidor comprueba propiedad, distancia y estado previo antes de modificar el objeto.

## Probalo

Usá un servidor privado descartable con builds y archivos iguales. En Completo + Dev abrí Servidores y la prueba de dos jugadores. Dale una hoja a A. B observa la fabricación y recibe la etiqueta por intercambio.

## Qué comprobar

Reconectá ambos. Debe quedar una sola etiqueta en total. Repetir la petición no debe duplicarla. Compará ambos clientes y server-console.txt. El chequeo estático no demuestra sincronización.

Empezá sin etiquetas en ambos inventarios. Con A junto a una mesada fabricá una y ofrecésela a B. Los dos deben cerrar la oferta y luego aceptar. Guardá y reconectá con las mismas cuentas. Esperá A = 0, B = 1. La marca individual está desactivada en red.

## Para seguir

- [Prueba multijugador en esta PC](help:servers-test)
- [Alojar un servidor](help:servers-host)
- [Menú contextual y persistencia](help:field-menu)
