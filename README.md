# Leitura das Estrelas — Reign of the Weredragon

Módulo de Foundry VTT (v14) para o sistema **Daggerheart (Foundryborne)** que torna visual a *Night Sky Reading* da moldura de campanha *Reign of the Weredragon*.

## O que faz

- **Ler as Estrelas** (Daggerheart Menu → Leitura das Estrelas): rola 5d6 com dados de céu estrelado (Dice So Nice) e abre a constelação para todos, ainda com o céu vazio.
- **Leitura do Céu Noturno** (janela do GM): o módulo sugere qual dado vai para cada revelação, espalhando os destinos. O GM troca dados entre colunas, escolhe outra linha da tabela ou reescreve os textos e então clica em **Revelar às estrelas**.
- **Tabela das Estrelas**: o GM preenche as 6 linhas de cada revelação (nome, local, pista, revelação completa e imagem). Dá para exportar e importar em JSON. O módulo vem **sem** o texto do livro.
- **Constelação** (aba de estrela na barra da direita, para todos): cada parte do weredragon guarda uma revelação.

  | Parte | Revelação |
  |---|---|
  | Cauda | Local do Segredo |
  | Asas | Aliado Poderoso |
  | Patas traseiras | Chave da Vitória I |
  | Patas dianteiras | Chave da Vitória II |
  | Cabeça | Local do Confronto |

  Antes da missão, a parte fica apagada e mostra a pista. Quando o GM marca a missão como cumprida, a janela abre para todos e a parte se acende, liberando a revelação completa e a imagem. Sem leitura revelada, aparece o céu vazio com "As estrelas não revelam nada".
- **Batalha Final** (botão do GM na constelação): uma abertura de 7 segundos em tela cheia para todos. A noite cai, as estrelas montam a Draconisa, ela sopra e o fogo roxo e verde corre pelas bordas da cena, onde fica durante a luta. A interface some só durante a abertura e volta sozinha. Para encerrar, o GM escolhe **A Draconisa foi derrotada** (ela se desfaz em estrelas e o fogo vira ouro) ou **O Reinado da Draconisa continuará** (o fogo fecha em volta e ela segue no céu). A mensagem fica na tela de todos até o GM clicar em **Fechar mensagem para todos**. Quem usa movimento reduzido no aparelho ou o modo fotossensível do Foundry vê só um brilho nas bordas e a mensagem. Enquanto a batalha dura:
  - Hope do Aliado: 3 de Hope que os jogadores podem usar pela constelação (se o aliado foi conquistado e não caiu).
  - Chave da Vitória I: cada portador marcado pelo GM ganha 1d4 de Hope no início.
  - Chave da Vitória II: cada portador recebe um efeito de +1 de Proficiência, removido ao encerrar a batalha.
  - Local do Confronto: aviso ao GM quando o grupo chegou com tudo.

## Privacidade dos textos

A tabela e os textos completos ficam num diário sem permissão para jogadores ("✦ Leitura das Estrelas (dados do GM)"); a interface dos jogadores só mostra o que já foi revelado. Como todo dado do mundo no Foundry, um jogador que abra o console do navegador ainda consegue ler esse diário.

## Desenvolvimento

- `tools/extract_stars.py` e `tools/segment_constellation.py`: vetorizam a imagem da constelação em `tools/data/constellation-geo.json`.
- `tools/build_constellation.py`: gera `assets/constellation.svg`, separado por partes.
- `tools/build_dragon_points.py`: gera `assets/battle/dragon.json`, a nuvem de pontos da Draconisa na Batalha Final.
- `tools/build_dice.py`: gera as faces, os mapas de brilho e a textura dos dados.
- API: `game.modules.get('dh-leitura-de-estrelas').api` (`open()`, `read()`, `controller`).

Instalação pelo manifesto: `https://github.com/pedronaraujo/DH-Leitura-de-Estrelas/releases/latest/download/module.json`
