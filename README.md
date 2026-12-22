# The Future Is Now — Marco Dias

Site de apresentação das quatro edições de 2026. A abertura dura 75 segundos; a quarta edição contém o texto integral do Marco, dividido em ecrãs. As edições anteriores preservam os slides, o vídeo e o jornal originais. A voz fica limitada aos momentos em que aparecem os avatares de Marco.

## Navegação

O separador Momentos reúne seis fotografias dos colegas que o Marco identificou como presentes no The Future Is Now. Os botões de navegação e as miniaturas permitem passar de uma fotografia para outra. O agradecimento final tem uma ligação direta para esta galeria.

Os separadores superiores abrem cada edição. Os botões Voltar e Avançar e as setas do teclado mudam de ecrã. Iniciar apresentação conserva a música escolhida e, por defeito, prepara diretamente o áudio local de `public/assets/musica.mp3`. A faixa aparece como «Instrumental da apresentação», tem volume máximo inicial de 40% e repete-se. A abertura mantém o seu som original; a música acompanha os slides depois dela e faz pausa durante os vídeos. A pausa manual mantém-se até carregar novamente em Ouvir. Voltar ao início ou usar Parar música termina a reprodução; recolher as opções deixa o som ligado. O instrumental continua também no separador Momentos. As opções dos Europe e de Mon DJ usam leitores oficiais do YouTube, sempre visíveis, e dependem desse serviço. A faixa local não é apresentada como uma gravação desses artistas. A apresentação adapta-se a PC e telemóvel.

A passagem dos slides coordena o volume sem reiniciar a faixa: uma breve subida acompanha a transição e o som regressa suavemente ao nível da secção. A música fica mais discreta nos contributos e nas aprendizagens e ganha presença nos agradecimentos, no final e nas fotografias. O volume escolhido pelo utilizador é o limite máximo. A retoma após os vídeos é gradual. No instrumental, uma barra pequena permite pausar e abrir as opções enquanto os slides ocupam o ecrã.

O final conserva os agradecimentos, a frase «A vida é para se viver, sorrir, aprender e criar memórias.» e a camisola para o Cláudio. A montagem da equipa com camisolas e as frases que anunciavam surpresas para todos foram retiradas da apresentação.

## Edição

O botão Editar usa a identidade autenticada pelo alojamento Sites e um código escolhido pelo proprietário na primeira utilização. O código nunca faz parte do código-fonte. Textos e histórico ficam em D1; imagens substituídas ficam em R2. A conta proprietária é configurada pela variável secreta `EDITOR_OWNER_EMAIL`, fora do repositório. O acesso para visitantes é definido separadamente na política de acesso do Site.

O editor altera as nove respostas, o encerramento e as fotografias. As alterações são gravadas no servidor e ficam disponíveis nos vários dispositivos. A gravação deteta conflitos entre versões.

## Estrutura

- `app/page.tsx`: navegação e apresentação.
- `content/moments.json` e `app/moments.css`: fotografias da equipa e respetiva apresentação.
- `app/music-player.tsx`, `app/youtube-player.tsx`, `app/music-cues.ts` e `app/music-player.css`: áudio, transições de volume coordenadas com os slides e opções de reprodução pelo YouTube.
- `app/editor-ui.js` e `app/editor.css`: interface de edição.
- `content/edition4.json`: texto inicial integral.
- `content/archive.json`: índice dos slides e posição do primeiro avatar.
- `public/assets`: materiais das quatro edições e instrumental.
- `server/editor-api.ts`: autorização, código de edição, sessões, texto e imagens.
- `db/schema.ts` e `drizzle/0000_editor.sql`: esquema e migração inicial.

Usa o starter Vinext oficial do Sites. A configuração `.openai/hosting.json` preserva o projeto existente e declara os bindings `DB` e `BUCKET`.

## Verificação

Build de produção e navegação verificadas. Testes do servidor cobrem autorização, origem dos pedidos, código e sessão, limites de tentativas, validação, conflitos de versões, revogação e imagens. O desenho foi observado em larguras de PC e de telemóvel, em retrato e paisagem.

Não adicionar credenciais, códigos escolhidos, dados de sessão ou fotografias de pessoas não identificadas ao repositório. A fotografia de Paulo foi fornecida e identificada pelo Marco e está incluída no agradecimento dele. As restantes fotografias novas foram identificadas pelo Marco como sendo dos colegas presentes no encontro e aparecem na galeria sem atribuição de nomes individuais.
