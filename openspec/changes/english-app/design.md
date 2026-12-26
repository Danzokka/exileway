## Context
Os erros do Rust já eram códigos traduzidos em `strings.js`; o resto do texto estava dentro das telas. A base desta mudança está pronta e provada na casca do app, em Configurações, nos avisos e no Livro-caixa. As outras telas seguem as regras daqui.

## Goals / Non-Goals
**Goals:** abrir o app para a comunidade.
**Non-Goals:** outros idiomas agora. O que a pessoa escreveu, os títulos de vídeo e os nomes do jogo não são traduzidos.

## Decisions

### Como extrair um texto
- `tr('bloco.chave', { nome })` em `ui/language.js` devolve o texto no idioma em uso. Sem biblioteca. Uma chave que não existe devolve `undefined`: `tr(`marks.${code}`) ?? code`.
- **Plural**: o texto vira `{ one: '{n} aba', other: '{n} abas' }`, e o parâmetro `n` escolhe a forma. Em português, zero usa o plural.
- **Número**: um parâmetro numérico sai inteiro e com o milhar do idioma. Com casas decimais, passe já pronto: `fmt(x, 1)`. Data usa `locale()`, e lista usa `LIST.format`. `'pt-BR'` só existe em `language.js`.
- **Número digitado**: leia com `readNumber`, preencha o campo com `plainNumber`. Quem guarda o texto digitado entra em `respellNumbers` (`app.js`), que o reescreve na troca de idioma.
- **Quem escapa**: `tr` não escapa nada, igual a um template. Dado que vai para HTML entra com `esc()`; para `say({ text })` e nome de opção, entra cru, porque eles já escapam. O texto do idioma é nosso e pode ter `<b>`.
- **Frase inteira na chave**, com o dado no buraco. Nunca monte a frase com pedaços: a ordem muda de um idioma para o outro.
- **Tabela no topo do arquivo com texto vira função**, `const ROWS = () => [...]`, chamada ao desenhar. Uma constante guardaria o idioma da abertura. Bloco inteiro como tabela de nomes: `textsOf('marks')`.
- Guarde o código de uma mensagem, e não o texto dela: assim ela também muda.
- HTML fixo usa `data-tr="aria-label=shell.screens"`. O título da tela é `nav.<id>`. Texto em CSS vem por variável, como `--note`.

### Trocar o idioma redesenha, não recarrega
`look` leva a escolha às duas janelas, como o contraste. O app chama `repaint()` em `main.js`, e o cartão, em `overlay.js`. O que estava digitado, o rascunho do chat, a tela e o foco continuam. Um aviso já dado fica como foi dito.

### Um arquivo por idioma, sem conflito entre grupos
- `ui/lang/pt.js` e `ui/lang/en.js` têm as mesmas chaves, na mesma ordem. Cada arquivo a extrair já tem o seu bloco vazio, com o caminho no comentário. `ui/tree.js` usa `treeView`; os do assistente começam com `assistant`.
- Escreva só no bloco do seu arquivo. Use o que já existe em `common`, mas não acrescente nada lá: se faltar, repita no seu bloco. Não mude a ordem nem os comentários entre os blocos.
- Ao terminar um arquivo, tire-o do seu grupo em `TO_EXTRACT` (`tests/ui/languages.js`). Os quatro grupos podem juntar os arquivos sem conflito; foi testado com `git merge-file`.
- Nos testes de Node, `load()` já traz os idiomas. O padrão é português; para inglês, passe `navigator: { language: 'en-US' }`.

### O que o CI recusa
`node --test tests/ui/*.test.js` aponta a chave ou o arquivo e a linha: chave só num idioma, parâmetro ou marcação diferente, plural incompleto, chave usada sem texto, texto que ninguém usa, português fora de `ui/lang` e arquivo já limpo em `TO_EXTRACT`. Uma chave montada (`tr(`marks.${x}`)`) conta como uso de todas que combinam. A conferência acha português por acento e por palavras que só existem em `pt.js`: uma palavra curta igual nos dois idiomas pode passar, e a revisão em inglês pega.

`node tests/ui/screens/measure.js --lang=en` mede as telas em inglês e compara, tela por tela, trocar o idioma com o app aberto e abrir nele. Rode com as suas telas no fim do grupo; `--shots=pasta` guarda as imagens. Confira também que o português não mudou uma palavra.

### Texto em inglês
Frases curtas, só a primeira letra maiúscula, `’` e `“ ”`, sem “please”. Termos do jogo como o jogo escreve.

| Português | Inglês |
|---|---|
| Trilha | Leveling |
| Builds guardados | Saved builds |
| Notas de patch | Patch notes |
| Entender a morte | Explain a death |
| Equipamento | Gear |
| Árvore | Passive tree |
| Áreas e notas | Areas and notes |
| Dano real | Real damage |
| E se | What if |
| Fila de upgrades | Upgrade queue |
| Lista de desejos, desejo | Wishlist, wish |
| Troca de build | Build switch |
| Mercado, preço alvo | Market, target price |
| Vendas | Sales |
| Livro-caixa, lançamento | Ledger, entry |
| Crafts da liga | League crafts |
| Configurações | Settings |
| Avisos | Notifications |
| Etiqueta | Tag |
| Desfazer | Undo |
| vida efetiva, vida ef. | Effective HP, EHP |
| escudo | Energy shield |
| moeda | Currency |
| bolsa | Currency exchange |
| aba, pilha | Tab, stack |
| etapa, passo | Stage, step |
| guia | Guide |
| motor | Engine |
| cartão do jogo | In-game card |
| arma principal, secundária | Main hand, off hand |
| profanado, fraturado, da bancada | Desecrated, fractured, crafted |

### O português que não está nas telas
| Onde | Hoje | Como ganha o inglês com menos código |
|---|---|---|
| `crafts.json`, `areas.json`, `recommendations.json` | cerca de 1.000 textos diferentes (777, 116 e 107), 49 mil letras | Um `ui/lang/content.en.json` com `{ "texto em português": "texto em inglês" }` e uma função que percorre o JSON lido e troca o que achar. Números, nomes e fontes não se repetem em outro arquivo, e um texto repetido é traduzido uma vez. O CI recusa um texto dos campos de prosa que falte no mapa; se o português mudar, a tradução velha é recusada também. Guarde o original e traduza ao desenhar, para a troca valer na hora. |
| `notes.json` | já tem inglês, com o português em `pt` | Nada: `noteText` já escolhe. |
| Bandeja (`presence.rs`) | “Abrir o ExileWay” e “Sair” | Dois textos por idioma no Rust. Com “Seguir o sistema”, `GetUserDefaultUILanguage` do Windows, no `windows-sys` já instalado. Refazer o menu quando a escolha mudar. |
| Avisos do Windows (`notice.rs`) | o texto vem da tela | Nada: já saem no idioma escolhido. |
| Assistente | os prompts são em inglês e mandam responder no idioma da pergunta | Nada no Rust. As perguntas prontas saem da tela no idioma escolhido, então a resposta também. |
| CLI, ferramentas e erros do Rust | já em inglês | Nada; só conferir. |
| `engine/calc.lua` | códigos e textos em inglês | Nada. |
| Arquivo exportado (`ledger.rs`) | `exileway-livro-caixa.csv` | Um nome só para os dois idiomas, `exileway-ledger.csv`. O conteúdo já segue o idioma: em português, `;` e vírgula; em inglês, `,` e ponto. |
| Instalador (`installer.nsi`) | duas mensagens de erro | `LoadLanguageFile` de inglês e português e um `LangString` para cada mensagem. |
| `README.md` | todo em português | `README.md` em inglês e o texto de hoje em `README.pt-BR.md`, com um link em cada um. |

### O jogo em outro idioma
O app pede inglês. Um item copiado em outro idioma tem a mesma forma, com `nome: valor` na primeira linha e as seções separadas por traços, mas sem `Item Class:` nem `Rarity:`. O atalho e o texto colado reconhecem isso e explicam como resolver (código `not_in_english`). Ler o item traduzido pediria a tabela de mods de cada idioma, que o Path of Building não tem.

## Risks / Trade-offs
- Textos em inglês mudam o tamanho → revisar em 900 e 1920 px.
- Até os grupos terminarem, o inglês aparece misturado com português nas telas da lista → não lançar a versão antes de `TO_EXTRACT` ficar vazio.
- A forma do item em outro idioma foi testada com textos inventados → conferir no jogo.
