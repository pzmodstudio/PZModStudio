---
id: steam
version: 1
aliases: steam, acesso negado, bloqueio, 403, 429, limite, esperar
---
# Como o Studio fala com a Steam

O site da Steam pode bloquear uma conexão inteira por um tempo quando recebe leituras de páginas demais em pouco tempo. Ele responde "Acesso negado", e as páginas da Oficina no seu navegador também falham. O serviço de dados da Steam (a Web API) não é afetado.

## O que o Studio faz para isso não acontecer

- Uma página da Oficina por vez, com pelo menos 0,7 segundo entre elas e no máximo 20 páginas por minuto.
- As respostas ficam guardadas no disco, então a mesma página não é pedida duas vezes.
- Quando a Steam pede para ir mais devagar, o Studio espera o tempo que ela pedir.
- Quando a Steam bloqueia, o Studio para de pedir por 1 minuto, depois 2, 4 e assim por diante até 30 minutos.
- O app e o servidor MCP dividem um único ritmo, então juntos nunca passam dele.

## O que você vê quando ele espera

Uma mensagem dizendo que o Studio está espaçando os pedidos à Steam, que a Steam está limitando os pedidos ou que a Steam não responde a este PC, com o tempo de espera. Não precisa fazer nada: espere. Enquanto isso, as partes que usam a Web API continuam funcionando.

## Para ferramentas de IA e scripts

Nunca leia muitas páginas da Oficina em paralelo. Prefira a Web API e, quando uma chamada pedir para esperar, espere.
