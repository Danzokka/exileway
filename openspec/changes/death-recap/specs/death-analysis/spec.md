## Purpose
Explicação de um golpe recebido, com o papel de cada defesa do personagem.

## ADDED Requirements

### Requirement: Informar o golpe
A pessoa SHALL poder digitar tipo e valor do dano ou usar o atalho de imagem com o recap aberto, conferindo antes de calcular.

#### Scenario: Leitura incerta
- **WHEN** o valor não foi lido com segurança
- **THEN** ele aparece marcado para corrigir

### Requirement: O que evitaria
O app SHALL mostrar quanto cada defesa reduziu e as menores mudanças que deixariam a pessoa viva.

#### Scenario: Nenhuma basta
- **WHEN** nenhuma mudança sozinha evita a morte
- **THEN** o app mostra quanto faltaria

### Requirement: Suposições
O app SHALL dizer se o valor do recap é antes ou depois das defesas e o que supôs.

#### Scenario: Efeito temporário
- **WHEN** a pessoa estava com um efeito ativo
- **THEN** ela pode ligá-lo na conta
