---
id: mod-kinds
version: 2
aliases: tipos de mods, onde ficam os mods, onde os mods vivem, pasta da oficina, pasta mods, mods locais
---
# Onde os mods ficam

O jogo lê mods de dois lugares: a pasta da Oficina da Steam e `Zomboid/mods`. O tipo de cada mod decide onde ele fica, quem o mantém atualizado e se o jogo o carrega. [Mostre-me](show:open.modKinds)

![O mapa de pastas, com os dados do Studio, a pasta Zomboid e a pasta da Oficina](img:folder-map)
*Onde o jogo e o Studio guardam suas coisas num PC, como o mapa de pastas do Studio desenha.*

## Tipos e lugares

| Tipo | Lugar | Quem atualiza | O jogo carrega |
| --- | --- | --- | --- |
| Oficina (Steam) | Pasta da Oficina da Steam | A Steam, sozinha | Sim |
| Pasta mods | `Zomboid/mods` | Ninguém: ficam como foram colocados | Sim |
| Seus próprios mods, ligados | Um link em `Zomboid/mods` para a sua pasta | Você | Sim |
| Mods do Studio | `Zomboid/mods` | O Studio | Sim |
| [Cópias de mods da Oficina](wiki:fixed-copies) | `Zomboid/mods` | Ninguém: ficam velhas quando a Steam atualiza | Sim |
| [Versões guardadas](wiki:kept-versions) | `Zomboid/PZModStudio_Versions` | O Studio | Não |

> Um link parece uma pasta, mas os arquivos estão em outro lugar. Apagar um link apaga só o link.

## Se uma pasta se mover

- **A pasta de um mod é renomeada ou movida?** O jogo acha um mod pelo id que está dentro dele, não pelo nome da pasta, então renomear não muda nada. Tirá-la de `Zomboid/mods` a esconde do jogo e do Studio. Não mexa nas pastas da Oficina: são da Steam.
- **A pasta Zomboid se mexe?** Diga ao Studio o lugar novo em Configurações: ele adota os dados que guarda lá. Se sobrar uma junção no lugar antigo, os dois a seguem. Veja [o mapa de pastas](wiki:folders).

## Se algo some

- **Você cancela a inscrição num mod da Oficina?** A Steam apaga a pasta dele e o mod sai das suas listas na próxima checagem. Um save que o usava pode ficar sem as coisas dele. Uma versão que o Studio guardou continua lá.
- **Uma cópia é apagada?** O jogo volta a usar o original da Oficina, se você ainda estiver inscrito. Nada mais muda.
- **Uma versão guardada é removida?** O mod e o seu jogo atual ficam como estão. É permanente: não dá mais para voltar a essa versão.
