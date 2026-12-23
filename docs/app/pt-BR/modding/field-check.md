---
id: field-check
part: modding
version: 1
order: 10
aliases: OnGameBoot, debug, item not found, console.txt, Verificar item e receita em Lua
related: field-loot, field-menu, monitor, developer
---
# Verificar item e receita em Lua

Project Zomboid 42.23.0 · Mundo de teste

A validação verifica a sintaxe. Este teste consulta o que o jogo carregou.

## Experimente

Adicione o arquivo compartilhado. Inicie apenas com o laboratório e ferramentas necessárias. Procure [FieldLab] no console.txt atual. Compare a mensagem inicial com OnGameBoot.

`42/media/lua/shared/FieldLab.lua`

```lua
FieldLab = FieldLab or {}
function FieldLab.check()
    local sm = getScriptManager()
    local item = sm:getItem("FieldLab.PaperLabel")
    local recipe = sm:getCraftRecipe("FieldLab.FieldLabMakeLabel")
    print("[FieldLab] item=" .. tostring(item ~= nil))
    print("[FieldLab] recipe=" .. tostring(recipe ~= nil))
end
Events.OnGameBoot.Add(FieldLab.check)
print("[FieldLab] loaded")
```

## O que conferir

Procure loaded, item=true e recipe=true. Na 42.23 o nome curto retornou false. Se ambos falharem, confira a cópia ativa e o primeiro erro antes da ordem.

## Continue

- [Saque em escrivaninhas](help:field-loot)
- [Menu de contexto e persistência](help:field-menu)
- [Central de Monitoramento](help:monitor)
- [Desenvolvedor](help:developer)

## Isole um conflito

Duplique o perfil. Crie um mundo de teste com o mod e seus requisitos. Anote versão, IDs, ordem e primeiro erro. Adicione metade dos outros mods com suas dependências. Reinicie e repita com o grupo que falhou. Se cada metade funcionar sozinha, teste combinações entre os grupos. Confirme com a lista original removendo só o suspeito. Nunca sobrescreva seu jogo principal.

## console.txt

Troque loaded por loaded-v2 e reinicie. Se a mensagem antiga persistir, procure outra cópia com o mesmo ID. Numa cópia de teste remova a última chave de label.txt. Localize o primeiro erro, recoloque a chave e reinicie.
