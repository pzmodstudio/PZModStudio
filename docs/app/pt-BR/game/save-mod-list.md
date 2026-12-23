---
id: save-mod-list
version: 2
aliases: mods do save, mods.txt, default.txt, lista do save, falta um mod no save, perfil ou save
---
# Perfis e a lista própria de um save

Um perfil é a sua lista de mods no Studio. Um save guarda a própria lista de mods, a de quando foi criado, e a Build 42 carrega o save com essa lista, não com o perfil. Um servidor usa a lista das configurações dele do mesmo jeito. [Mostre-me](show:module.SAVES)

## Qual lista o jogo lê

- Ao começar pelo menu principal, o jogo lê a sua lista ativa (`default.txt`).
- Ao carregar um save, lê o `mods.txt` próprio daquele save.
- Um servidor dedicado lê as linhas `Mods=`, `WorkshopItems=` e `Map=` do `.ini` das configurações dele.

## O que isso significa

Um mod ativado depois que o save foi criado não carrega nesse save até ser adicionado à lista dele. Um save guarda também a lista de mapas com que foi criado, então um mod de mapa ativado depois carrega sem o mapa.

## Quando as listas diferem

Saves mostra uma linha verde quando o perfil ativo tem mods ativados que o save não tem, com um chip por mod. **Adicionar a este save**, com o jogo fechado, faz um backup do save e, depois que você confirma, coloca esses mods na lista do save onde a ordem de carga do perfil os coloca. Os mapas que eles trazem também são adicionados. Saves de outro perfil não são tocados.

## No jogo

Com um perfil ativo, o Studio Link marca cada save na tela de carregar conforme os mods dele batem ou não com o perfil, e pergunta antes de carregar um save com outra lista. Ele oferece jogar numa cópia do save em vez disso.

## Veja também

- [Saves](help:saves): os backups e o botão **Adicionar a este save**.
- [O mod Studio Link](help:studio-link): o que ele confere quando um save carrega.
- [Ordem de carga](help:load-order): como o jogo ordena os mods de uma lista.
- [Servidores](help:servers): a lista de mods própria de um servidor.
