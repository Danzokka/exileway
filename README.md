# ExileWay

[Português do Brasil](README.pt-BR.md)

A build lab for Path of Exile 2 on Windows. It reads the character you saved in [Path of Building](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2), runs the same calculation engine and shows what improves your build the most.

> This product isn't affiliated with or endorsed by Grinding Gear Games in any way.

## Install

1. Download `exileway-setup.exe` from the [latest release](https://github.com/Danzokka/exileway/releases/latest). The installer is not signed with a Microsoft certificate: when SmartScreen warns you, click More info, then Run anyway.
2. In Path of Building for PoE2, import your character and save the build.
3. Open ExileWay and choose the build.

It installs to `%LOCALAPPDATA%\Programs\ExileWay`, without administrator rights, and updates itself.

## What it does

- **Path of Leveling**: Leveling measures each next step on top of the one before. Character, Gear, Gems, Passive tree and Atlas show what you have, with the tier of each mod, and compare it with the guide you follow, read from a file of the in-game planner or from a Path of Building. Saved builds keeps other people's builds for reference, shows what changed in each new version, and simulates moving your tree to one of theirs, stage by stage.
- **History**: keeps every save that changes your character on your computer, shows DPS, effective HP and level over time, and compares two dates.
- **Session and Maps**: maps per hour, time per map, time in the hideout, deaths and levels for each session, and the maps that kill you most. It uses the game log, with your permission.
- **Explain a death**: each death arrives on its own from the game log, with the weakest point of your character and what raises it the most. Add the damage from the Death Recap to see how much each defence stopped, and the smallest change that would have kept you alive.
- **Real damage**: choose the target, the distance, how long you attack and what you keep active in the fight, and see the simulation over time with everything it assumes.
- **What if**: change a mod, item, gem, support or level and see the result right away.
- **Upgrade queue and Compare**: weighs every possible mod of a slot for your character, opens a trade search with those weights and measures the items you copy.
- **Market**: price, 7-day chart and volume of currency, runes, essences, omens and uncut gems, with data from poe.ninja. It has a converter, favourites, biggest rises and falls, a warning when something is rarely traded and a price history kept on your computer.
- **Notifications**: purchase request, accepted trade, target price of a favourite, item sold and new version. They appear inside the app when it is in front, or through Windows when it is behind the game. Each type turns on and off separately and has its own volume.
- **Stash**: adds up your stacks in divine. Enter them by hand, one at a time with Alt+X, or a whole tab from a picture. The “Sell first” view sorts what is worth selling now, with the reason, and leaves out what you keep, want or use in the build you follow.
- **Tags**: mark items and stacks as Keep, Sell, Other character or with a tag of your own, add a note, and filter Compare and Stash by them. They are kept only on your computer.
- **Wishlist**: save what you want to buy or make, with a reason and a price. The gain is measured again on the character in use, and the app tells you when your stash covers the price. It is kept only on your computer.
- **Sales**: if you turn it on, the screen fills itself with your trade listings. What leaves the shop counts as sold, with the price and the time range, and goes into the Ledger once; if the same item comes back, the sale is discarded. Took it off without selling? One click fixes it. You can also add items by hand. It is kept only on your computer.
- **Ledger**: read your tabs when you start and when you stop playing, and the Session screen shows what came in, what went out and the balance per hour in divine, with price changes shown separately. You say whether each entry was farming, a sale, a purchase or a craft, see the totals and export them as CSV. It is kept only on your computer.
- **Crafts**: the sequence of each item you crafted while reading it with Alt+C before and after each currency, with what changed, the difference on your character and the cost. It is kept only on your computer.
- **League crafts**: 34 crafts taken from community videos and guides, by item type, with the base, materials at today's price, steps, risks and credit to each author, at the minute of the video. What each author says they earned is shown as their claim; the app does not calculate a profit. The assistant can also make a guide from the captions of a video, which you review before saving.
- **Areas and notes**: the permanent rewards of the campaign and the rules of the Trials, with sources, what each character already picked up, and your own notes and tablet sets, found by name. A shortcut, off until you choose one, shows over the game what matters in the current area, read from the log if you allow it.
- **Over the game**: Alt+X measures the item under the mouse. Alt+C suggests up to three craft routes with currency prices, compares them with buying the finished item and tracks the route you pin. The card also measures the item on up to three other characters and can send it to the assistant. The game must be in English.
- **Patch notes**: once a day the app reads the game's public patch notes page, without login, tells you when a patch comes out and shows only what mentions your character, your saved builds and your wishes, with the original passage. When you ask, the assistant explains it and proposes changes for you to approve. GGG's terms do not allow this automatic reading: you can turn it off in Settings and paste the notes yourself.
- **Assistant**: answers questions about builds, items and mechanics by running the numbers in Path of Building. A change it suggests only goes into What if when you approve it.
- **Language and reading**: Portuguese or English, high contrast, text up to 150% and an easier-to-read font, in the app and on the in-game card.
- **Characters**: switch between the builds saved in Path of Building, or import one from a link or code.

### Game log

If you allow it, the app reads the `Client.txt` that the game writes, to know the level of your character and tell you when your Path of Building save is out of date. It keeps levels, deaths, areas (with the number the game gives to each map you open), trades, the time the game opened and closed, and the fact that a purchase request arrived, without its text or the name. This is where purchase, trade and death notifications come from. With each death it also keeps the measurement of your character and the hit you entered. Conversations are discarded, and none of this leaves your computer. You can turn it off and delete the data in Settings. For now it only understands the game in English.

### Alongside the game

On Windows, the app can start with the system, stay in the tray and react when the game opens. This is off by default. To know whether the game is open, it only looks for its name in the list of running programs, without opening the process. To quit from the tray, right-click the icon and choose Quit.

### Assistant

It uses the [Claude Code](https://code.claude.com/docs) or [Codex](https://developers.openai.com/codex) that you already have installed and signed in. The app does not ask for an API key. Your question and your character's data go to the agent you choose, through your own account. The agent only gets the lab's tools and web search: no terminal and no access to your files. When you ask something, it can also read the stash you counted, your saved builds, the history of your character and the wishes that the patch notes mention. The answer says what it used, and you can turn each one off in Settings, which also applies to MCP.

### Trade and GGG's rules

For searching and buying, the app only builds links, and you do the searching and buying. It **does not use the account API**, and it only contacts the trade site if you turn on “My shop” on the Sales screen: it then reads the listings of your own account, by its name and with no login, password or cookie, when the app opens and every 15 minutes while it is open. [GGG's documentation](https://www.pathofexile.com/developer/docs) does not open this query to third parties, and it goes against the terms of use: the site may block your network for a while, and GGG may act against the account. It is off by default, and a switch in Settings turns it off again. The app does not read the game's memory. With the mouse over an item, the shortcut (Alt+X, which you can change or turn off) copies the item once, reads the clipboard once and shows the result over the game; only item text is used. The stash tab shortcut (Alt+S) is off by default: when on, it takes one picture of the game window per press, reads the items on your computer and discards the picture after you check the result.

## Terminal

`exway.exe` is in the app folder.

    exway char                                  # character
    exway calc --mod "30% increased Attack Speed"
    exway upgrades Boots --goal defence --max "5 chaos"
    exway rate item1.txt item2.txt              # or "-" to read from standard input
    exway lookup execute --kind support
    exway ask "what is holding my damage back?"
    exway public                                # what a public page would show; nothing is sent
    exway builds | use NAME | plans | collect
    exway --help

### MCP

The same tools in any agent:

    claude mcp add exileway -- "%LOCALAPPDATA%\Programs\ExileWay\exway.exe" mcp

## Development

Linux or WSL, with Rust, gcc, make, `libwebkit2gtk-4.1-dev` and `libgtk-3-dev`. The roadmap and the code comments are in Portuguese.

    scripts/vendor.sh                             # Path of Building, LuaJIT and luautf8
    cargo run --release -p exileway-app
    cargo test --workspace                        # add -- --ignored for the ones that use the engine
    node --test tests/ui/*.test.js                # interface, no dependencies

| Folder | What it is |
|---|---|
| `engine/calc.lua` | talks to Path of Building without its interface |
| `crates/exileway-pob` | LuaJIT engine, character, scenarios and item text |
| `crates/exileway-trade` | trade searches and links, with no network access |
| `crates/exileway-vision` | items and quantities in a picture of the stash |
| `crates/exileway-core` | folders, settings, planner, collection, advice and tools |
| `crates/exileway-assistant` | AI agent and MCP server |
| `crates/exileway-cli` | the `exway` command |
| `app/src-tauri` | the window, the shortcut, the window over the game and the updater |
| `delivery` | the Cloudflare Worker that will deliver the installer, not connected yet, and its [runbook](delivery/RUNBOOK.md) (in Portuguese) |
| `ui` | the screens; `lang/` has the texts in Portuguese and English, `strings.js` names the codes that come from Rust, and `notes.json` holds what Path of Building does not calculate, with the condition, source and version of each note |

Installer: `scripts/package.sh`, with `cargo-xwin`, `mingw-w64`, `nsis` and `rsync`. After a patch that changes the tree: `python3 ui/tree_data.py && python3 ui/assets.py`.

### Publishing

Raise the version in `Cargo.toml`, describe it in `CHANGELOG.md` and `CHANGELOG.en.md` and push the tag `vX.Y.Z`. GitHub Actions builds, signs and publishes; installed apps update from there. The checks must pass first. The `installer` label on a pull request builds a test installer, unsigned, and leaves it in the files of that run.

## Roadmap

What is left to do, in order, is in [openspec/ROADMAP.md](openspec/ROADMAP.md) (in Portuguese).

## License

[MIT](LICENSE). Third-party components are listed in [THIRD_PARTY.md](THIRD_PARTY.md).
