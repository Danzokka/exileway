## MODIFIED Requirements

### Requirement: Sem preço de equipamento
O app MUST NOT consultar a API do trade para achar preço, nem apresentar preço de item raro como preço de mercado. A única consulta permitida é a dos anúncios da própria pessoa, em `sales`.

#### Scenario: Item raro
- **WHEN** a pessoa mede um item raro
- **THEN** o preço só aparece se ela o informar
