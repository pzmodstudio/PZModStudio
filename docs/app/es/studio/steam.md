---
id: steam
version: 1
aliases: steam, acceso denegado, bloqueo, 403, 429, límite, esperar
---
# Cómo habla el Studio con Steam

El sitio de Steam puede bloquear una conexión entera por un tiempo cuando recibe demasiadas lecturas de páginas en poco rato. Responde "Acceso denegado", y las páginas del Workshop en tu navegador también fallan. El servicio de datos de Steam (la Web API) no se ve afectado.

## Qué hace el Studio para que no pase

- Una página del Workshop por vez, con al menos 0,7 segundos entre una y otra, y como mucho 20 páginas por minuto.
- Las respuestas se guardan en el disco, así que no se pide dos veces la misma página.
- Cuando Steam dice que vayas más despacio, el Studio espera lo que Steam pide.
- Cuando Steam bloquea, el Studio deja de pedir 1 minuto, después 2, 4 y así hasta 30 minutos.
- La app y el servidor MCP comparten un solo ritmo, así que juntos nunca se pasan.

## Qué ves cuando espera

Un mensaje que dice que el Studio está espaciando sus pedidos a Steam, que Steam está limitando los pedidos o que Steam no responde a esta PC, con el tiempo de espera. No tenés que hacer nada: esperá. Mientras tanto, las partes que usan la Web API siguen andando.

## Para herramientas de IA y scripts

Nunca leas muchas páginas del Workshop en paralelo. Preferí la Web API, y cuando una llamada diga que esperes, esperá.
