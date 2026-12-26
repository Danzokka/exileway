# Perguntas prontas para enviar

Quem envia é a pessoa dona do projeto, com o próprio endereço. Troque o que está entre `<` e `>`. Ao receber uma resposta, registre abaixo a data, o canal e o que foi autorizado, sem nome de quem respondeu nem endereço de e-mail.

O que foi lido em 26/12/2026:
- [Documentação da GGG](https://www.pathofexile.com/developer/docs): não aceita aplicativos novos (“We are currently unable to process new applications”) e, como regra geral, não deixa a propriedade dela gerar receita (“we cannot allow our Intellectual Property to be used to generate commercial revenue”). Leitura da tela ou da área de transferência só uma vez por tecla. Não fala de anúncios nem de doações, e **não mostra um endereço de contato**: confira no site qual canal usar.
- [Documentação do poe.ninja](https://poe.ninja/docs/api): cobre os preços, não os builds. A página recusou a leitura automática; o resumo veio de uma busca.
- Mobalytics: o site recusou a leitura automática. Confira os termos e o contato no navegador.

## 1. GGG

**Subject:** ExileWay, a free fan-made build tool for PoE2: questions about your third-party policy

> Hello,
>
> I make ExileWay, a free, open-source desktop app for Path of Exile 2 players: https://github.com/Danzokka/exileway. It reads the character the player saved in Path of Building and shows which changes improve the build. It does not read the game's memory, does not act on the game, and never contacts sellers or buys anything. It does read two of your websites' undocumented endpoints, without login; I describe both in questions 8 and 9. The app and the site show that the product isn't affiliated with or endorsed by Grinding Gear Games.
>
> I read your developer documentation and want to be sure I follow it. Could you tell me:
>
> 1. **Item shortcut.** With the mouse over an item, one key press by the player makes the app copy that item once and read the clipboard once. The result appears in a small window over the game. Is this allowed?
> 2. **Stash picture.** One key press takes one picture of the game window. The app counts the items on the player's computer and discards the picture after the player checks the result. Is this allowed?
> 3. **Game log.** With the player's permission, the app follows `Client.txt` while the game is open, to know level, deaths, areas and completed trades. It shows information and notifications to the player, and never acts on the game. Conversations are discarded, and nothing leaves the computer. Is reading the log continuously in this way allowed?
> 4. **Icons and names.** The app shows item and gem icons, the passive tree art and the game's own texts, for free. Is this acceptable? Is there a source you prefer us to use?
> 5. **Ads on a website.** I plan a website where players share builds. May it show ads to pay for hosting, if the desktop app never shows any? Would the answer change if the site used no game art?
> 6. **Donations.** May I accept voluntary donations that unlock nothing?
> 7. **Accounts.** When you accept applications again, may a free desktop app (public client) request `account:characters`, and is there a plan to offer stash access for Path of Exile 2? Is there a way to be told when registration reopens?
> 8. **Patch notes.** Once a day the app reads the public patch notes list of pathofexile2.com, to show the player which changes touch their character. The player can turn it off. May it continue, or is there a feed you prefer us to use?
> 9. **The player's own listings.** If the player turns it on, the app searches the trade site for that player's own account name, on opening and about every 15 minutes, to notice what was sold. It keeps to half of your rate limits, stops when refused, and discards any answer about another account. Is there an allowed way to do this?
>
> If any answer is no, I will remove or not build that feature. I know your documentation does not open the endpoints of questions 8 and 9 to third parties, so tell me if you want them removed now. Until I hear from you, I treat ads, donations and account access as not allowed.
>
> Thank you,
> \<name\>

## 2. Mobalytics

**Subject:** Asking for an authorised way to check if a PoE2 build was updated

> Hello,
>
> I make ExileWay, a free, open-source desktop app for Path of Exile 2: https://github.com/Danzokka/exileway. Players download the `.build` file of a guide from your site by hand and import it. The app shows the author's name and links to your page.
>
> The app does not open or scrape your pages. I would like to tell players when a guide they follow has a new version, so they can go back to your page and download it.
>
> 1. Is there an API, feed or file that gives the date of the last update of a guide, and may the app use it?
> 2. If so, how often may it ask, and how should it identify itself?
> 3. May the app keep, only on the player's computer, the `.build` file that the player downloaded?
>
> If the answer is no, the app stays as it is: the player checks and downloads by hand.
>
> Thank you,
> \<name\>

## 3. poe.ninja

**Subject:** ExileWay: price data in use, and a question about builds

> Hello,
>
> I make ExileWay, a free, open-source desktop app for Path of Exile 2: https://github.com/Danzokka/exileway. It uses your currency exchange prices for PoE2 (at most one refresh per hour), credits poe.ninja on screen and keeps the answer cached on the player's computer. When a player pastes a `poe.ninja/poe2/pob/...` link, the app downloads that one build.
>
> 1. Is this use of the prices and of the build links fine? Is there a request limit or an identification you want?
> 2. Is there an authorised way for the app to know that a public character changed since the player copied it, or to open a `poe.ninja/poe2/builds/...` link that the player pastes?
> 3. May the app keep one price a day per item, on the player's computer, to draw a longer chart?
>
> If builds are not available to other apps, players keep copying the code by hand.
>
> Thank you,
> \<name\>

## Respostas

| Data | De quem | Pergunta | Resposta | O que muda |
|---|---|---|---|---|
