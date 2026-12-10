# genshin-weekly-tracker
Weekly boss drops tracker for Genshin Impact

## Executar localmente

Na raiz do projeto, inicie o servidor HTTP estático:

```sh
python3 -m http.server 8000
```

Abra <http://localhost:8000/weekly_tracker.html>. Use o mesmo endereço e a mesma porta para recuperar o estoque salvo no navegador. Se você usava o protótipo em outro endereço ou abria o arquivo direto pelo disco, importe um backup do protótipo.

Edite o estoque no painel **Entradas** ou clique no chefe no **Ranking de estoque** para abrir o editor. No editor, a coluna **Meta** soma o custo de todos os talentos do catálogo até o nível máximo. A coluna **Faltam** desconta o estoque de cada material. Selecione Aether ou Lumine para incluir as variantes elementais do seu Viajante.

No ranking, use **Novo preset** para escolher personagens e informar os níveis atuais dos três talentos. O preset soma o custo das próximas etapas até o nível 10 e filtra o ranking pelos materiais necessários. **Todos os personagens** restaura a meta completa. Os presets são salvos no navegador e incluídos no backup.

Use o seletor **Estoque** para alternar entre contas. Cada estoque guarda suas quantidades, presets, Viajante e nomes personalizados de chefes. Os dados existentes passam para **Estoque principal**.

Para registrar uma melhoria feita no jogo, clique no nome do personagem na lista do preset ativo e use **+** para subir os talentos. Em **Revisar melhorias**, confira as mudanças de nível e os drops semanais que serão descontados do estoque selecionado. Use **Editar preset** para corrigir níveis registrados.

O backup inclui todos os estoques. Importar um backup com vários estoques adiciona cópias ao seletor. Um backup antigo de estoque único é importado no estoque selecionado.

Para importar um arquivo [GOOD](https://frzyc.github.io/genshin-optimizer/#/doc), selecione o estoque e use **Backup → Importar backup ou GOOD**. O arquivo atualiza as quantidades dos materiais semanais presentes em `materials`. Se houver personagens reconhecidos, o tracker cria e seleciona um novo preset com os níveis de `talent.auto`, `talent.skill` e `talent.burst`. O campo `talentosGood` no catálogo associa essas posições aos nomes dos talentos da Yatta. Armas, artefatos e materiais fora do catálogo semanal são ignorados.
