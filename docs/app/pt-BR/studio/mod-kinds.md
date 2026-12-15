---
id: mod-kinds
version: 1
aliases: 
---
# Tipos de mods

Onde cada tipo de mod fica neste PC, quem o mantém atualizado e se o jogo o carrega. [Mostre-me](show:open.modKinds)

## Oficina (Steam)

Mods em que você se inscreveu. A Steam baixa e atualiza sozinha.

- **Tipo e lugar**: Pasta da Oficina da Steam (steamapps/workshop/content/108600)
- **Quem atualiza**: A Steam, sozinha
- **O jogo carrega**: Sim

## Pasta mods

Mods colocados em Zomboid/mods à mão ou por outra ferramenta. Nada os atualiza.

- **Tipo e lugar**: Zomboid/mods
- **Quem atualiza**: Ninguém: ficam como foram colocados
- **O jogo carrega**: Sim

## Seus próprios mods, ligados

Mods que você está fazendo. A entrada em Zomboid/mods só aponta para onde eles realmente estão.

- **Tipo e lugar**: Um link em Zomboid/mods para outra pasta
- **Quem atualiza**: Você: a pasta de verdade é sua
- **O jogo carrega**: Sim

## Mods do Studio

Pequenos mods que o Studio adiciona e atualiza para o jogo e o Studio conversarem.

- **Tipo e lugar**: Zomboid/mods
- **Quem atualiza**: O Studio
- **O jogo carrega**: Sim

## Cópias de mods da Oficina

Uma cópia de um mod da Oficina. Ela não atualiza: quando a Steam atualiza o original, a cópia fica antiga.

- **Tipo e lugar**: Zomboid/mods
- **Quem atualiza**: Ninguém: quando a Steam atualiza o original, a cópia fica para trás
- **O jogo carrega**: Sim

## Versões guardadas

Versões antigas dos seus mods da Oficina, guardadas pelo Studio. O jogo não as carrega.

- **Tipo e lugar**: A pasta de versões do Studio (Zomboid/PZModStudio_Versions)
- **Quem atualiza**: O Studio, sozinho
- **O jogo carrega**: Não

## O que acontece se…

- **Uma pasta de mod é renomeada ou movida?** O jogo encontra um mod pelo id que está dentro dele, não pelo nome da pasta, então renomear uma pasta em Zomboid/mods não muda nada. Tirá-la de Zomboid/mods a esconde do jogo e do Studio. Deixe as pastas da Oficina em paz: elas são da Steam, que pode baixá-las de novo.
- **A pasta Zomboid muda de lugar?** Diga ao Studio o novo lugar em Configurações: ele adota os dados que guarda lá (perfis, notas, versões guardadas). Se uma junção ficar no lugar antigo, o jogo e o Studio a seguem até a pasta de verdade.
- **Você cancela a inscrição de um mod da Oficina?** A Steam apaga a pasta dele, e o mod sai das suas listas na próxima verificação. Um save que o usava pode perder as coisas dele. Uma versão que o Studio guardou dele continua.
- **Uma cópia é apagada?** O jogo volta a usar o original da Oficina, se você ainda estiver inscrito nele. Nada mais muda.
- **Uma versão guardada é removida?** O mod e o seu jogo atual continuam como estão. É permanente: você não pode mais voltar a essa versão.
