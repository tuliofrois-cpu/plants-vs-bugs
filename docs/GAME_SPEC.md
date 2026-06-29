# 🌱 Plants vs Bugs — Game Design Document

> Documento mestre de design. Reúne todas as decisões de jogabilidade, economia, NFTs e progressão definidas até aqui. Serve como guia para a fase de programação.

**Versão:** 1.0 (design inicial / MVP)
**Plataforma:** Mini-jogo de browser no ecossistema Sunflower Land
**Gênero:** Tower Defense com economia NFT
**Token interno:** Bloom (BLM)

---

## 📑 Índice

1. [Visão geral](#1-visão-geral)
2. [Estrutura de progressão](#2-estrutura-de-progressão)
3. [Jogabilidade da partida](#3-jogabilidade-da-partida)
4. [Mapas e layouts](#4-mapas-e-layouts)
5. [Plantas](#5-plantas)
6. [Bugs](#6-bugs)
7. [Sistema de evolução](#7-sistema-de-evolução)
8. [Terrenos NFT](#8-terrenos-nft)
9. [Fragmentos e desgaste](#9-fragmentos-e-desgaste)
10. [Troféus NFT](#10-troféus-nft)
11. [Economia e token Bloom](#11-economia-e-token-bloom)
12. [Sistema de partidas diárias](#12-sistema-de-partidas-diárias)
13. [Onboarding de novos jogadores](#13-onboarding-de-novos-jogadores)
14. [Roadmap de desenvolvimento](#14-roadmap-de-desenvolvimento)
15. [Pendências técnicas](#15-pendências-técnicas)

---

## 1. Visão geral

Plants vs Bugs é um tower defense onde o jogador planta culturas que atacam automaticamente ondas de insetos invadindo a fazenda. O objetivo é defender a torre central até derrotar o boss de cada floor.

**Pilares de design:**

- **Diversão rápida:** partidas de até ~15 minutos, sem ser arrastado.
- **Skill expression:** a duração e o sucesso dependem da estratégia do jogador (escolha de plantas, posicionamento, gestão de recursos).
- **Economia sustentável:** queima constante de recursos (Bloom, pedras, fragmentos) para manter valor e tempo de vida do jogo.
- **NFTs limitados e exclusivos:** plantas evoluídas, terrenos e troféus são ativos negociáveis com escassez real.

---

## 2. Estrutura de progressão

A hierarquia do jogo, do maior para o menor:

```
Jogo (10 floors) → Floor (10 níveis) → Nível (10 waves) → Wave (leva de bugs)
```

| Elemento | Quantidade | Detalhe |
|----------|-----------|---------|
| Floors (andares) | 10 | Cada um com mapa próprio e dificuldade crescente |
| Níveis por floor | 10 | Nível 10 = boss |
| Waves por nível | 10 | Leva de bugs com intervalo de tempo entre elas |
| Bosses | 10 | Um por floor, na última wave do nível 10 |

**Desbloqueio de floors:**

- Floor 1 é livre (inicial).
- Para acessar o próximo floor: **Key** (dropada ao vencer o boss do floor anterior) + quantidade de **Bloom** (custo que escala a cada floor).
- O desbloqueio é **permanente** — uma vez aberto, o floor fica disponível para sempre.

---

## 3. Jogabilidade da partida

**Uma partida = um floor inteiro.** O jogador entra no nível 1, enfrenta as 10 waves, avança automaticamente para o nível 2, e assim por diante até o boss no nível 10.

### Fluxo de uma partida

1. Jogador seleciona **terreno** + **deck de 5 plantas** + **troféus equipados**.
2. Compra/equipa até **3 vasos de flores de suporte** (queima Bloom no NPC).
3. Entra na partida com uma quantidade de **energia solar inicial**.
4. **Início da wave:** a loja oferece **3 plantas aleatórias** do deck (com possibilidade de re-roll se tiver troféu).
5. Jogador compra plantas com energia solar e posiciona nos slots do mapa.
6. Bugs avançam pelo caminho; plantas defendem automaticamente.
7. Bugs mortos dropam energia + chance de drop (pedra/fragmento).
8. Flores de suporte geram energia passiva.
9. A cada 60–90s, ocorre um **evento climático** aleatório.
10. Limpa a wave → próxima wave (10 por nível).
11. Nível 10 → **boss**.
12. Vence o boss → dropa **Key + recompensas** → desbloqueia o próximo floor.

### Plantas persistem entre níveis

As plantas que **sobreviveram** continuam plantadas ao avançar de nível. Conforme sobe, a dificuldade dos inimigos aumenta, então uma defesa suficiente no nível 3 pode falhar no nível 7 se não for reforçada.

### Loja de plantas por wave

A cada wave, a loja oferece **3 opções** sorteadas entre as 5 plantas do deck. Pode vir repetidas (ex: 3x planta A, ou 2A + 1B, etc.). O jogador escolhe com cautela onde gastar energia.

### Custo escalonado (anti-spam)

Para evitar empilhar a mesma planta, o custo aumenta a cada cópia da mesma planta já em campo:

| Cópias em campo | Custo da próxima |
|-----------------|------------------|
| 0 | 50 energia (base) |
| 1 | 75 energia (+50%) |
| 2 | 110 energia |
| 3 | 165 energia |

Quando uma planta morre ou é removida, o custo dela volta a baixar.

### Energia solar (fontes)

| Fonte | Como funciona |
|-------|--------------|
| Energia inicial | Valor base para a primeira defesa |
| Drop de bugs | Cada bug morto dropa energia |
| 3 vasos de flores de suporte | Geram energia passiva a cada X segundos |

### Remover plantas

O jogador pode remover uma planta plantada, recebendo **50% da energia** gasta de volta. Permite corrigir posicionamento sem virar ferramenta de otimização infinita.

### Torre central (condição de derrota)

A torre tem HP. Cada bug que chega até ela tira HP. Se zerar, é **game over**.

### Eventos climáticos

A cada 60–90s, um evento aleatório acontece e dura 20–30s:

| Evento | Efeito |
|--------|--------|
| ☀️ Sol forte | +20% geração de energia das flores |
| 🌧️ Chuva | Cura HP das plantas ao longo do tempo |
| 🌫️ Neblina | Plantas têm alcance reduzido |
| 🌪️ Tempestade | Bugs ficam ~30% mais rápidos |
| ❄️ Geada | Plantas e bugs ficam mais lentos |
| 🔥 Onda de calor | +dano de fogo, -dano de gelo |

O **Troféu Climático NFT** dá vantagem nos eventos (eventos ruins duram menos / bons mais frequentes).

---

## 4. Mapas e layouts

**Meta: 10 mapas únicos** (um por floor), construídos incrementalmente. O "motor de mapa" é programado uma vez e lê as coordenadas de cada layout (caminhos, slots, vasos, entradas, torre) como dados.

**Configuração fixa em todos os mapas:**

- **16 slots de plantio**
- **3 vasos de flores de suporte**

A **dificuldade do layout escala** ao longo dos floors (mapas mais difíceis de defender justificam a necessidade de plantas evoluídas):

| Bloco | Dificuldade | Características do layout |
|-------|-------------|--------------------------|
| Floors 1–3 | Iniciante | Caminho longo e único, 1 entrada, muito tempo de tiro |
| Floors 4–6 | Intermediário | Curvas fechadas + 1 bifurcação, caminho mais curto |
| Floors 7–10 | Avançado | 2+ entradas, caminhos curtos e simultâneos, cruzamento premium |

**Estilo de posicionamento:** slots livres ao longo dos caminhos (estilo Kingdom Rush). Slots em curvas e cruzamentos são premium, pois cobrem mais bugs / mais de uma rota.

**Movimento dos bugs:** múltiplos caminhos possíveis (nos floors avançados), convergindo na torre.

---

## 5. Plantas

15 plantas no total, cada uma com 3 níveis (Base → Média → Avançada).

| # | Planta | Função | Habilidade base | Evolução média | Evolução avançada |
|---|--------|--------|-----------------|----------------|-------------------|
| 1 | Girassol | Suporte | Gera recursos passivamente | Gera mais + cura plantas vizinhas | Aura que aumenta dano ao redor |
| 2 | Cacto | Dano único | Espinhos causam sangramento | Espinhos ricocheteiam em 2 bugs | Espinhos perfuram a linha toda |
| 3 | Cogumelo | Área | Dano em área ao redor | Esporos envenenam | Esporos se espalham entre bugs |
| 4 | Pimenta | Slow | Reduz velocidade | Queimadura (dano ao longo do tempo) | Explosão de fogo ao matar |
| 5 | Trepadeira | Controle | Enraíza o bug | Enraíza 2 ao mesmo tempo | Cria parede que bloqueia 3s |
| 6 | Roseira | Refletora | Reflete dano das vizinhas | Reflexão causa sangramento | Campo de espinhos passivo |
| 7 | Bambu | Barreira | Obstáculo físico | Mais HP, explode ao destruir | Regenera após destruído |
| 8 | Orquídea | Debuff | Reduz ataque dos bugs | Causa confusão (zigue-zague) | Bugs tomam dano dobrado |
| 9 | Samambaia | Suporte | Reduz custo das vizinhas | Duplica energia do Girassol | Revive planta destruída (50% HP) |
| 10 | Manga | Projétil pesado | Atordoa 1s | Lança 3 mangas em cone | Manga gigante em área |
| 11 | Vênus | Predadora | Devora 1 bug (cooldown longo) | Devora e ganha HP | Devora e cria cópia aliada |
| 12 | Lavanda | Suporte mental | Confunde e para bugs 2s | Área de confusão maior | Bugs confusos atacam outros |
| 13 | Espada d'água | Cortante | Lâminas atravessam bugs | Lâminas causam sangramento | Torrente empurra bugs |
| 14 | Cristalina | Gelo | Congela 2s | Congela em área | Congelado explode ao morrer |
| 15 | Fungo Negro | Caos | Bugs atacam uns aos outros | Esporos se espalham | Zona de caos total |

### Combos planejados

- Lavanda + Fungo Negro → bugs confusos se atacando em loop
- Cristalina + Cacto → congelado sangrando = dano massivo
- Orquídea + Manga → bug debuffado toma dano dobrado
- Vênus + Girassol avançado → devora e aura aumenta dano
- Trepadeira + Espada d'água → enraizado levando lâminas
- Samambaia + Girassol → recursos para spam de plantas
- Pimenta + Cacto → bug lento sangrando

---

## 6. Bugs

15 bugs no total, cada um com comportamento único.

| # | Bug | Comportamento | Habilidade | Fraqueza |
|---|-----|---------------|------------|----------|
| 1 | Formiga | Básico | Rápido, anda em grupo de 5 | Área (Cogumelo) |
| 2 | Besouro | Tanque | Lento, muito HP, resiste a slow | Sangramento (Cacto) |
| 3 | Mariposa | Voador | Ignora plantas de chão | Projéteis (Manga) |
| 4 | Lagarta | Divisor | Ao morrer vira 2 Formigas | Controle (Trepadeira) |
| 5 | Cupim | Destruidor | Destrói plantas no caminho | Refletora (Roseira) |
| 6 | Mosquito | Voador rápido | Veloz, sangra as plantas | Gelo (Cristalina) |
| 7 | Escorpião | Venenoso | Envenena planta, reduz dano | Fogo (Pimenta) |
| 8 | Gafanhoto | Saltador | Pula sobre a 1ª planta | Área (Cogumelo) |
| 9 | Aranha | Tecelã | Teia retarda projéteis | Cortante (Espada d'água) |
| 10 | Vaga-lume | Suporte inimigo | Acelera outros bugs | Dano direto |
| 11 | Barata | Resistente | Ressuscita 1x (30% HP) | Veneno (Cogumelo avançado) |
| 12 | Caracol | Lento tanque | HP absurdo, imune a slow | Sangramento + Área |
| 13 | Vespa | Agressiva | Ataca a planta mais próxima | Controle (Trepadeira) |
| 14 | Besouro Explosivo | Kamikaze | Explode ao morrer (dano em área) | Dano à distância |
| 15 | Rainha Formiga | Chefe | Invoca Formigas até morrer | Dano concentrado |

---

## 7. Sistema de evolução

**Receita:** 3x planta atual + 1x Pedra Evolutiva → 1x planta do próximo nível.

```
Base + Base + Base + Pedra = Média
Média + Média + Média + Pedra = Avançada
```

### Proteção acumulativa (em caso de falha)

As 3 plantas ficam **travadas no processo** até evoluir (não se perdem). Cada tentativa consome 1 Pedra Comum.

| Tentativa | Chance de sucesso | Custo |
|-----------|------------------|-------|
| 1ª | 80% | 3 plantas (travadas) + 1 Pedra Comum |
| 2ª (após falha) | 90% | +1 Pedra Comum |
| 3ª (após 2 falhas) | 100% garantido | +1 Pedra Comum |

### Pedras Evolutivas

| Tipo | Origem | Detalhe |
|------|--------|---------|
| Pedra Comum | Drop em partida | % baixa, consumível, tem chance de falha |
| Pedra Comum | Drop em boss | % maior, consumível |
| Pedra Premium (NFT) | Comprada com Bloom + fragmentos | Limitada, **100% de sucesso garantido**, negociável |

### Limites de venda das plantas

| Nível | Limite | Tipo |
|-------|--------|------|
| Base | Ilimitado | Venda por preço fixo em Bloom |
| Média | Limitado por temporada | NFT negociável |
| Avançada | Limite global | NFT negociável (raro) |

---

## 8. Terrenos NFT

1 terreno free/padrão + 5 terrenos NFT com buff/debuff estratégico. O jogador pode ter **múltiplos terrenos** (sem limite de posse), mas usa apenas **1 por partida**.

| Terreno | Tipo | Buff/Efeito | Limite de partidas/dia |
|---------|------|-------------|------------------------|
| Fazenda Padrão | Free | Sem bônus | 10 |
| Pântano | NFT | +30% dano de veneno, bugs mais lentos | 12 |
| Vulcão | NFT | +50% dano de fogo, plantas de gelo enfraquecem | 13 |
| Floresta Gelada | NFT | +40% dano de gelo, voadores mais lentos | 12 |
| Ruínas Antigas | NFT | +25% recursos por onda | 15 |
| Campo Sombrio | NFT | Bugs +20% HP mas drop de token dobrado | 14 |

### Níveis de upgrade do terreno

| Nível | Custo | Benefício |
|-------|-------|-----------|
| Nível 1 | — | Buff padrão |
| Nível 2 | 30 fragmentos | +15% no buff / +2 partidas |
| Nível 3 | 60 fragmentos | +30% no buff + efeito visual / +4 partidas |

---

## 9. Fragmentos e desgaste

Cada terreno NFT tem seu **fragmento específico**, que **só dropa jogando naquele terreno** (Opção B). Exceção: o boss tem chance pequena de dropar um fragmento de terreno aleatório.

| Terreno | Fragmento |
|---------|-----------|
| Pântano | Fragmento de Lama |
| Vulcão | Fragmento de Magma |
| Floresta Gelada | Fragmento de Gelo |
| Ruínas Antigas | Fragmento de Pedra Antiga |
| Campo Sombrio | Fragmento de Sombra |

### Desgaste de terreno

Cada terreno tem **100 pontos de durabilidade**. Cada partida consome durabilidade conforme a dificuldade do floor:

| Floor | Consumo por partida |
|-------|---------------------|
| 1–10 | 1 ponto |
| 11–20 | 2 pontos |
| (escala conforme floor) | ... |

| Durabilidade | Status | Efeito |
|-------------|--------|--------|
| 100–75 | Perfeito | Buff completo |
| 74–50 | Desgastado | Buff -25% |
| 49–25 | Danificado | Buff -50% |
| 24–1 | Crítico | Sem buff (só terreno base) |
| 0 | Quebrado | Não pode ser usado até reparar |

### Reparo com fragmentos

| Reparo | Fragmentos |
|--------|-----------|
| +25 durabilidade | 5 |
| +50 durabilidade | 9 |
| +100 (full) | 16 |

*(Reparo em bloco é mais barato — incentiva acumular fragmentos.)*

### Loop econômico dos fragmentos

```
Jogar no terreno → dropa fragmentos + tokens → terreno desgasta
→ precisa de fragmentos para reparar/upgradar
→ quem não farma compra fragmentos no mercado
→ fragmentos têm valor real e contínuo
```

---

## 10. Troféus NFT

Troféus limitados e exclusivos que dão vantagens. Itens de prestígio e investimento.

| Troféu | Tipo | Benefício |
|--------|------|-----------|
| Re-roll | Limitado | +3 re-rolls na escolha de plantas por floor |
| Climático | Limitado | Vantagem nos eventos climáticos |
| Floral | Limitado | Buff nas flores de suporte (mais energia/s) |
| Progressão | Limitado | Recompensa por marcos no jogo |

---

## 11. Economia e token Bloom

**Token:** Bloom (BLM)

- **Supply:** ilimitado — obtido jogando.
- **Drop por partida:** aleatório, com % base de drop (depende da sorte).
- **Preço:** definido pelo mercado (jogadores negociam conforme raridade de obtenção e queima).
- **Venda:** no marketplace interno do jogo.

### Como ganhar Bloom

- Drop aleatório ao vencer waves/partidas (% base).

### Sumidouros de Bloom (queima)

- Comprar plantas base
- Comprar Pedras Evolutivas / Pedra Premium NFT
- Reparar e upgradar terrenos
- Comprar partidas extras
- Desbloquear floors (Key + Bloom)
- Comprar vasos de flores de suporte (NPC)

### Preços de referência (relativos — mercado define o valor real)

**Plantas base:**

| Planta | Preço relativo |
|--------|---------------|
| Girassol | 1x (mais barata) |
| Cacto | 1.2x |
| Pimenta | 1.5x |
| Cogumelo | 1.8x |
| Trepadeira | 2x |
| Demais | 1.5x – 3x |

**Partidas extras:**

| Pacote | Preço relativo | Desconto |
|--------|---------------|----------|
| +1 partida | 0.3x | — |
| +5 partidas | 1.2x | 20% off |
| +10 partidas | 2x | 33% off |

---

## 12. Sistema de partidas diárias

- **Máximo:** 10 partidas/dia (mais com terreno NFT — ver seção 8).
- **Claim:** a cada 24h, enche até o máximo (independente do saldo atual).
  - Tem 3/10 → claim → 10/10
  - Tem 8/10 → claim → 10/10
  - Tem 10/10 → claim indisponível até usar 1
- **Partidas extras:** compradas com Bloom (queima saudável).

---

## 13. Onboarding de novos jogadores

- O novo jogador começa com **5 plantas teste** (uma de cada função: suporte, dano, área, slow, controle) para aprender a mecânica completa.
- **30 partidas teste** gratuitas.
- As partidas teste são calibradas para o jogador juntar ~60–70% do necessário para a primeira planta — mantendo a demanda inicial aquecida.
- Após o teste, o jogador precisa **comprar plantas** (base = venda ilimitada) para continuar jogando.

---

## 14. Roadmap de desenvolvimento

### Fase 1 — MVP (núcleo jogável)

- Motor de mapa + 2–3 mapas (floors 1–3)
- 5 plantas + 4 bugs funcionando
- Sistema de waves, energia solar, loja por wave
- Torre com HP, condição de vitória/derrota
- Custo escalonado de plantas
- 1 evento climático básico

### Fase 2 — Sistemas econômicos

- Token Bloom + marketplace interno
- Sistema de evolução (proteção acumulativa)
- Terrenos NFT + buffs
- Partidas diárias + claim

### Fase 3 — Expansão

- Mapas 4 a 10
- Plantas e bugs restantes (até 15+15)
- Fragmentos + desgaste de terreno
- Troféus NFT
- Eventos climáticos completos
- Bosses únicos por floor

---

## 15. Pendências técnicas

A investigar nos arquivos do template (`economy-template`) quando começar a programar:

- Como o Sunflower Land lida com **transações de NFT** (`src/lib/api.ts` e `docs/`).
- Se há suporte nativo para **marketplace interno** ou se precisa ser construído.
- Como funciona a **autenticação JWT** e a sessão de minigames (exemplo ChickenRescueApp).
- Integração dos **assets pixel art** (repositório `sunflower-land/images`).
- Como persistir o **estado do jogador** (NFTs, durabilidade de terreno, partidas diárias).

---

> **Próximo passo sugerido:** investigar o template e começar a Fase 1 do MVP — o motor de mapa e uma partida jogável com poucas plantas e bugs.
