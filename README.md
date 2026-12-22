# The Future Is Now — Marco Dias

Apresentação das quatro edições de 2026, preparada para publicação estática no GitHub Pages. Inclui os slides, vídeos, PDFs, fotografias da equipa e a quarta edição com as respostas e agradecimentos de Marco Dias.

## Abrir e apresentar

Carregar em **Iniciar apresentação** abre a recordação de 75 segundos. Depois da abertura, a música instrumental acompanha os slides. **Abrir a 4.ª edição** inicia diretamente a apresentação com música.

Os separadores dão acesso às quatro edições e à galeria **Momentos**. Os botões **Voltar** e **Avançar**, ou as setas do teclado, mudam de ecrã. **Ecrã inteiro** está disponível em navegadores compatíveis. O desenho adapta-se a computador e telemóvel.

## Música

O instrumental local repete-se e continua durante a passagem dos slides, sem reiniciar a cada mudança. O volume adapta-se suavemente aos contributos, aprendizagens, agradecimentos e fotografias, respeitando o máximo escolhido pelo utilizador. A música faz pausa durante os vídeos e retoma depois. Uma pausa manual mantém-se até carregar novamente em **Ouvir**; voltar ao início termina a sessão de música.

A abertura e os vídeos conservam o seu som original. As opções adicionais de música usam os leitores oficiais do YouTube e dependem da disponibilidade desse serviço. O instrumental local funciona independentemente do YouTube. Os navegadores podem exigir um toque em **Ouvir** para permitir som.

## Desenvolvimento

Requisitos: Node.js 22.13 ou superior e npm.

```sh
npm ci
npm run dev
```

Para preparar a publicação:

```sh
npm run build
npm run preview
```

O build reconstrói os materiais distribuídos em partes, verifica o TypeScript e produz a pasta `dist/`. Os caminhos relativos permitem publicar esta pasta tanto na raiz de um domínio como num subdiretório, incluindo o caminho do projeto no GitHub Pages. A navegação usa fragmentos `#`, que não exigem regras de redirecionamento no servidor.

## Publicação no GitHub Pages

O workflow `pages.yml` verifica e publica cada envio para `main`, depois de o GitHub Pages estar configurado com **Source: GitHub Actions**. Também pode ser executado manualmente em **Actions → Apresentação — verificar e publicar → Run workflow**. A publicação só avança após a verificação e construção terminarem com sucesso. O workflow não altera a visibilidade do repositório nem ativa Pages por si.

O vídeo maior fica guardado em três partes em `media-parts/`. O build recompõe o MP4 original e verifica o tamanho e SHA-256 antes de publicar. A segunda edição usa a imagem inicial do próprio vídeo, sem depender de um ficheiro de capa separado.

## Atualizar conteúdo

Os textos da quarta edição estão em `content/edition4.json`. As listas de slides e de fotografias estão em `content/archive.json` e `content/moments.json`. Os materiais ficam em `public/assets/`.

Esta versão é estática: as alterações são feitas nos ficheiros do repositório e publicadas num novo build. O editor com armazenamento no servidor da versão anterior não faz parte deste alojamento.

## Estrutura principal

- `app/page.tsx`: apresentação e navegação.
- `app/main.tsx` e `index.html`: entrada da aplicação.
- `app/music-player.tsx`, `app/youtube-player.tsx` e `app/music-cues.ts`: reprodução de áudio e transições de volume.
- `app/globals.css`, `app/moments.css` e `app/music-player.css`: apresentação visual.
- `content/`: textos e índices.
- `public/assets/`: fotografias, slides, PDFs, vídeos e instrumental.

Não guardar palavras-passe, tokens ou outros dados de acesso no repositório.
