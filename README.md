# Leitura das Estrelas — Reign of the Weredragon

Módulo de Foundry VTT (v14) para o sistema **Daggerheart (Foundryborne)** que torna visual a *Night Sky Reading* da moldura de campanha *Reign of the Weredragon*.

## O que faz

- **Ler as Estrelas** (Daggerheart Menu → Leitura das Estrelas): rola 5d6 com dados de céu estrelado (Dice So Nice) e abre a constelação para todos, ainda com o céu vazio.
- **Leitura do Céu Noturno** (janela do GM): o módulo sugere qual dado vai para cada revelação, espalhando os destinos. O GM arrasta dados entre colunas, escolhe outra linha da tabela ou reescreve os textos, vendo ao lado o que os jogadores vão ler, e então clica em **Revelar aos jogadores**. O rascunho é salvo sozinho.
- **Tabela das Estrelas**: a grade 6 × 5 inteira à vista, com um editor ao lado que salva sozinho. O GM preenche as 6 linhas de cada revelação (nome, local, pista, revelação completa e imagem). Dá para exportar e importar em JSON. O módulo vem **sem** o texto do livro.
- **Constelação** (aba de estrela na barra da direita, para todos): cada parte do weredragon guarda uma revelação.

  | Parte | Revelação |
  |---|---|
  | Cauda | Local do Segredo |
  | Asas | Aliado Poderoso |
  | Patas traseiras | Chave da Vitória I |
  | Patas dianteiras | Chave da Vitória II |
  | Cabeça | Local do Confronto |

  Antes da missão, a parte fica apagada e mostra a pista. Quando o GM marca a missão como cumprida, a janela abre para todos e a parte se acende, liberando a revelação completa e a imagem. Sem leitura revelada, aparece o céu vazio com "As estrelas não revelam nada".
- **Batalha Final** (botão do GM na constelação): antes de começar, uma conferência mostra o que vai valer e avisa se falta marcar quem carrega uma Chave. A abertura toca na tela de todos: a constelação se desenha, abre os olhos e cospe o fogo que toma as bordas da cena.
  - **A Draconisa foi derrotada**: a constelação se parte e as estrelas voltam para o céu, com a alvorada.
  - **O Reinado da Draconisa continuará**: o fogo fecha a cena e o olho da Draconisa se abre no escuro.
  - A mensagem fica até o GM clicar em **Fechar mensagem para todos**. Em "Mais opções", o GM ensaia as três animações só na tela dele. Cada pessoa escolhe a intensidade nas configurações do módulo.

  Enquanto a batalha dura:
  - Hope do Aliado: 3 de Hope que os jogadores podem usar pela constelação (se o aliado foi conquistado e não caiu).
  - Chave da Vitória I: cada portador marcado pelo GM ganha 1d4 de Hope no início.
  - Chave da Vitória II: cada portador recebe um efeito de +1 de Proficiência, removido ao encerrar a batalha.
  - Local do Confronto: aviso ao GM quando o grupo chegou com tudo.

## Privacidade dos textos

A tabela e os textos completos ficam num diário sem permissão para jogadores ("✦ Leitura das Estrelas (dados do GM)"); a interface dos jogadores só mostra o que já foi revelado. Como todo dado do mundo no Foundry, um jogador que abra o console do navegador ainda consegue ler esse diário.

## Desenvolvimento

- `tools/extract_stars.py` e `tools/segment_constellation.py`: vetorizam a imagem da constelação em `tools/data/constellation-geo.json`.
- `tools/build_constellation.py`: gera `assets/constellation.svg`, separado por partes.
- `tools/build_fx_data.py`: gera os dados da constelação para as animações (`scripts/fx/`); rode antes de `build_constellation.py`.
- `tools/build_simulation.py saida.html`: página única com as animações, para ver fora do Foundry.
- `tools/build_dice.py`: gera as faces, os mapas de brilho e a textura dos dados.
- API: `game.modules.get('dh-leitura-de-estrelas').api` (`open()`, `read()`, `controller`).

Instalação pelo manifesto: `https://github.com/pedronaraujo/DH-Leitura-de-Estrelas/releases/latest/download/module.json`

Fontes incluídas: Almendra, Alegreya e Alegreya Sans, sob a SIL Open Font License (licenças em `assets/fonts/`).
