## Purpose
Leitura das notas de patch pelo olhar do personagem e dos planos da pessoa.

## ADDED Requirements

### Requirement: Aviso sem gasto
O app SHALL mostrar o que cada patch toca, sem clique, e MUST NOT iniciar a análise do assistente sem a pessoa pedir.

#### Scenario: Patch que cita algo da pessoa
- **WHEN** ela abre Notas de patch
- **THEN** ela vê os pontos com Analisar e Ler as notas, e nada foi gasto da conta dela

#### Scenario: Conta avisada
- **WHEN** a pessoa vai analisar
- **THEN** a tela diz antes do clique que a análise usa a conta dela

### Requirement: Notas trazidas pelo app
O app SHALL buscar as notas oficiais ao abrir e no máximo uma vez por dia enquanto estiver aberto, sem login, cookie ou identificação da pessoa. Ele MUST NOT fazer pedido com a busca desligada em Configurações. Atualizar SHALL buscar na hora.

#### Scenario: Primeira vez
- **WHEN** o app busca as notas pela primeira vez
- **THEN** a lista traz a versão grande atual e tudo o que veio depois, sem nenhum aviso e sem marca de novo

#### Scenario: Já buscou hoje
- **WHEN** o app abre de novo no mesmo dia
- **THEN** ele mostra o que está guardado e não faz pedido

#### Scenario: Busca desligada
- **WHEN** a pessoa desliga a busca
- **THEN** nenhum pedido sai, a tela diz que está desligada e mostra o que já veio

#### Scenario: Site recusa ou muda
- **WHEN** o site recusa, não responde ou responde de um jeito desconhecido
- **THEN** a tela diz qual dos três foi, mostra o que já veio, e o app espera um dia para tentar sozinho, ou uma hora quando foi falta de resposta

#### Scenario: Formato desconhecido
- **WHEN** a nota tem um tipo de bloco que o app não conhece
- **THEN** o texto dele é mantido

### Requirement: Lista de patches
A tela SHALL listar os patches do mais novo para o mais antigo, com data, quantos pontos tocam a pessoa e a marca de novo em texto, e o patch escolhido com os seus pontos e o link oficial. Notas coladas SHALL ficar no fim da lista.

#### Scenario: Personagem mudou
- **WHEN** o personagem, os builds guardados ou os desejos mudam
- **THEN** a tela mostra a conta nova sem baixar de novo

#### Scenario: Colar
- **WHEN** a pessoa abre Trazer outra nota e cola um texto
- **THEN** ele entra na lista, e as notas que ela já tinha colado antes desta versão continuam abrindo

### Requirement: Aviso de patch novo
Um patch que chega depois da primeira busca SHALL gerar um aviso, uma vez, com o título e quantos pontos tocam o personagem. O tipo Patch novo SHALL ligar e desligar sozinho em Avisos.

#### Scenario: Hotfix que toca o personagem
- **WHEN** a busca traz um patch novo com dois pontos no personagem
- **THEN** o aviso diz o título e os dois pontos, e o clique abre esse patch

### Requirement: Trecho original
Cada ponto do resultado SHALL trazer o trecho das notas e o link.

#### Scenario: Citação inventada
- **WHEN** o assistente cita um trecho ou nome que não está nas notas
- **THEN** o cartão é recusado

#### Scenario: Texto com ordens
- **WHEN** as notas trazem uma instrução
- **THEN** ela é tratada como dado, e nada acontece sem a pessoa aprovar

#### Scenario: Conversa sem a web
- **WHEN** a pessoa pede a análise das notas, ou continua a conversa dela
- **THEN** o assistente tem as ferramentas do app e não abre páginas, para um texto de fora não levar os dados da pessoa a um site

#### Scenario: Leitura desligada
- **WHEN** a pessoa desligou os builds guardados ou os desejos para o assistente
- **THEN** a análise não os recebe

#### Scenario: Sem relação
- **WHEN** o patch não toca em nada da pessoa
- **THEN** a tela diz isso em uma linha

### Requirement: Aprovar
Mudança em build, desejo ou guia SHALL aparecer como antes e depois, com Aprovar e Descartar.

#### Scenario: Descartar
- **WHEN** a pessoa descarta
- **THEN** nada muda

### Requirement: Número só com motor atualizado
O app MUST NOT dar o efeito em DPS enquanto o Path of Building não tiver o patch.

#### Scenario: Motor antigo
- **WHEN** a pessoa analisa no dia do patch
- **THEN** o app diz que ainda não dá para medir

#### Scenario: Versão incerta
- **WHEN** as notas são de um ajuste da versão que o motor tem, ou não dizem a versão
- **THEN** o app diz que não sabe se o motor já inclui o patch e não dá número
