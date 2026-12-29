---
id: java-permissions
part: studio
version: 1
aliases: ZombieBuddy, Viewpoint, JAR, Java, Shift, Frozen, deny-new, Studio Guardian
related: play-builds, servers-host, health-problems
---
# Permisos de Java · ZombieBuddy

## Studio Guardian

Desde la ficha de un mod instalado podés analizar su código sin ejecutarlo. Studio analiza las suscripciones que ve llegar y muestra los informes en Diagnósticos. Compara las dos últimas versiones analizadas por completo en esta PC. Un dominio en el código no prueba que hubo una conexión. Si tenés dudas, dejá el mod desactivado.

En Diagnósticos abrí Studio Guardian para el perfil activo. Revisá las huellas y las cadenas de dependencias. Guardá una referencia para comparar al iniciar normalmente desde Steam con Studio. Un cambio merece revisión, pero no demuestra que haya malware. Olvidá la referencia para dejar de comparar. Las versiones Frozen, la pre-release y los servidores requieren comprobaciones aparte.

Podés comparar archivos Java y nativos con un amigo. Revisá los identificadores, nombres relativos y huellas antes de compartir. Una coincidencia no garantiza seguridad ni perfiles idénticos. Cuando esté disponible, creá un perfil de prueba inactivo sin los mods indicados, sus dependientes y los paquetes de Merger. Usá un mundo nuevo. La instalación y el arranque siguen siendo compartidos.

## Antes de jugar

Abrí el menú de Jugar y elegí **Permisos de Java**. Verificá el perfil y la versión. En pre-release se lee la lista de su propia carpeta. Para un servidor local cuenta su lista de mods, que puede ser distinta.

## Cómo interpretar la lista

**Archivo diferente** significa que hay una aprobación para el mismo ID, pero no para este contenido. **Sin decisión** indica que no se encontró autorización para ese archivo. **Rechazado** es una decisión guardada. Si el archivo no se puede leer, comprobá que el mod esté instalado y sea compatible. Desplegá las dependencias para ver qué complementos podrían fallar.

## Después de cambiar de versión

Una copia Frozen conserva el juego. El Workshop puede seguir actualizando mods. Cambiar de rama, restaurar un mod o alternar entre copias locales y del Workshop puede cambiar el JAR elegido. Volver a la versión estable no recupera necesariamente los mismos archivos. Una aprobación del mismo ID y contenido puede seguir siendo válida.

## Revisar y probar

1. Cerrá el juego. Con los mods elegidos, iniciá el cliente y mantené Shift durante la carga. En ZombieBuddy comprobá el autor y el origen de cada archivo. Si dudás, dejalo sin autorizar. Guardá la decisión si querés reutilizarla. Studio no toca ese archivo.
2. Cerrá el cliente, volvé a revisar y luego iniciá el servidor. Cada amigo revisa sus permisos en su PC. Importar un perfil o un paquete de Merger no concede permisos. Si falla, buscá `[ZB]` y el ID del mod en el Monitor. Un archivo aprobado también puede fallar por incompatibilidad o firma inválida.
