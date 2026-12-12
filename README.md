# Wasteland 21

**Blackjack on your Even Realities G2 glasses, played on a retro green-phosphor terminal at the end of the world.**

Your cards are pixel art right in the HUD. DEALTRON, a robot croupier, deals them, keeps score and reacts to every hand, usually with a joke at your expense. You play with **caps**: play money with no real value. Caps can't be bought, won or cashed out.

> 🇪🇸 Juego de Blackjack para las gafas Even Realities G2 con estética de terminal retro post-apocalíptica. Interfaz de las gafas y del móvil en **inglés y español**.

## Install / Instalar

<table>
<tr>
<td align="center" width="50%">
<img src="docs/qr/github-pages.png" alt="QR code: https://x6arnau.github.io/blackjack-game-even/" width="220"><br>
<b>Play now · Jugar ya</b><br>
<a href="https://x6arnau.github.io/blackjack-game-even/">https://x6arnau.github.io/blackjack-game-even/</a>
</td>
<td align="center" width="50%">
<!-- evenhub:start -->
<b>Even Hub</b><br>
<i>Coming soon · Próximamente</i><br>
The store listing QR goes here once the app is published.
<!-- evenhub:end -->
</td>
</tr>
</table>

**Play now (EN):**
1. Pair your G2 glasses with the Even Realities app.
2. In the Even app, turn on **Developer Mode** and tap **Scan QR**.
3. Scan the code on the left. The game opens on your glasses.

This loads the hosted web build, the latest release published from `master`. It is meant for trying the game: like any QR-loaded app, it stops when the phone locks. For a regular install, use Even Hub once the app is listed there.

**Jugar ya (ES):**
1. Empareja tus gafas G2 con la app Even Realities.
2. En la app Even, activa el **modo desarrollador** y pulsa **Scan QR**.
3. Escanea el código de la izquierda. El juego se abre en tus gafas.

Carga la versión web alojada, la última publicada desde `master`. Sirve para probar el juego: como toda app cargada por QR, se detiene al bloquear el móvil. Para una instalación normal, usa Even Hub cuando la app esté publicada.

## Screens

Captured from the Even Hub simulator with `npm run screens`. Real glasses use a different font and grey levels.

<!-- screens:start -->
| Screen / Pantalla | English | Español |
| --- | --- | --- |
| **Boot sequence**<br>Arranque | ![Boot sequence](docs/screenshots/en/01-boot.png) | ![Arranque](docs/screenshots/es/01-boot.png) |
| **Main menu**<br>Menú principal | ![Main menu](docs/screenshots/en/02-menu.png) | ![Menú principal](docs/screenshots/es/02-menu.png) |
| **Place your bet**<br>Apuesta | ![Place your bet](docs/screenshots/en/03-betting.png) | ![Apuesta](docs/screenshots/es/03-betting.png) |
| **Your move**<br>Turno del jugador | ![Your move](docs/screenshots/en/04-player-turn.png) | ![Turno del jugador](docs/screenshots/es/04-player-turn.png) |
| **Insurance**<br>Seguro | ![Insurance](docs/screenshots/en/05-insurance.png) | ![Seguro](docs/screenshots/es/05-insurance.png) |
| **Split hands**<br>Manos separadas (split) | ![Split hands](docs/screenshots/en/06-split.png) | ![Manos separadas (split)](docs/screenshots/es/06-split.png) |
| **Dealer's turn**<br>Turno del crupier | ![Dealer's turn](docs/screenshots/en/07-dealer-turn.png) | ![Turno del crupier](docs/screenshots/es/07-dealer-turn.png) |
| **Round won**<br>Mano ganada | ![Round won](docs/screenshots/en/08-result-win.png) | ![Mano ganada](docs/screenshots/es/08-result-win.png) |
| **Blackjack!**<br>¡Blackjack! | ![Blackjack!](docs/screenshots/en/09-blackjack.png) | ![¡Blackjack!](docs/screenshots/es/09-blackjack.png) |
| **Level up + perk unlocked**<br>Subida de nivel + perk | ![Level up + perk unlocked](docs/screenshots/en/10-level-up.png) | ![Subida de nivel + perk](docs/screenshots/es/10-level-up.png) |
| **Perks**<br>Perks | ![Perks](docs/screenshots/en/11-perks.png) | ![Perks](docs/screenshots/es/11-perks.png) |
| **Stats**<br>Cifras (estadísticas) | ![Stats](docs/screenshots/en/12-stats.png) | ![Cifras (estadísticas)](docs/screenshots/es/12-stats.png) |
| **Help**<br>Ayuda | ![Help](docs/screenshots/en/13-help.png) | ![Ayuda](docs/screenshots/es/13-help.png) |
| **Rules**<br>Reglas | ![Rules](docs/screenshots/en/14-rules.png) | ![Reglas](docs/screenshots/es/14-rules.png) |
| **Out of caps**<br>Sin chapas | ![Out of caps](docs/screenshots/en/15-broke.png) | ![Sin chapas](docs/screenshots/es/15-broke.png) |
<!-- screens:end -->

## Features

- **Full casino rules.** You can hit, stand, double, split (up to 4 hands), take insurance, take even money and surrender late.
  - The dealer stands on soft 17 and peeks for blackjack.
  - Blackjack pays 3:2. The shoe holds 6 decks and is reshuffled at the cut card (75 %).
- **Cards dealt like at a real table.** Each hand is a diagonal cascade of original pixel-art cards: every new card lands lower and to the right, so you can always read the corner index of every card. The dealer's column is on the left, yours on the right. The dealer reveals the hole card and then each draw, one step at a time. Text updates right away, so the game never waits on an image.
- **DEALTRON.** The mascot shows one of 6 expressions after each round: smug, dizzy, sweating, asleep and so on. It also makes dark-humour remarks, 8 per situation, in both languages.
- **Caps bankroll.** It is saved between sessions. You change your bet by swiping. When you run out, you can scavenge a free refill of 1,000 caps.
- **XP, levels and 12 perks.** You unlock perks with pixel-art badges, such as PACK MULE for winning with 5 cards. Perks are cosmetic: they never change the rules or the odds.
- **Never loses a hand.** Every action is saved straight away. If Android kills the WebView mid-hand, the game resumes exactly where you left off.
- **Text-only fallback.** If image transfers keep failing, cards are drawn as text (`K♠ 10◆ ▒▒`) until the image channel recovers.
- **Phone companion.** The phone screen shows your caps and level, full stats, settings and help. Settings cover language, CRT scanlines, dealer hits soft 17, surrender, double after split, number of decks and resets.

## Controls (glasses)

| Gesture | Menu | Table | Stats / Help / Rules / Perks |
| --- | --- | --- | --- |
| Swipe ▲▼ | Choose an option | Change your bet · choose an action · choose insurance yes/no | Page or scroll |
| Tap | Open | Deal · do the selected action · skip the dealer animation | Back |
| Double tap | **Exit** (system dialog) | Back to the menu (the hand is saved) | Back |
| Long press | | Switch the action bar between hints and a rules summary | |
| Tap, then hold | System menu: Stats, Help, Rules, Menu | | |

The table only offers actions that are legal right now: you only see SPLIT with a pair you can afford, and SURRENDER only on your first decision.

## Development

```bash
npm install
npm run dev         # Vite dev server on 0.0.0.0:5173
npm run emulator    # Even Hub simulator on the dev server (run npm run dev first)
npm run qr          # QR code to sideload on real glasses (phone on the same LAN)
```

### Tests

```bash
npm run typecheck   # tsc --noEmit
npm test            # unit (node) + phone (jsdom) suites
npm run test:hud    # simulator scenarios in EN and ES → tests/hud/out/<lang>/*.png
npm run screens     # test:hud, then docs/screenshots and the README table above
```

The unit suites cover four areas:

- **Rules and payouts.** Every rule and payout is tested, along with a property test over 10,000 seeded rounds. It checks that caps never go negative, that money is conserved, and that perks are cosmetic.
- **Save and restore.** Saves round-trip at every phase of a round.
- **Layout limits.** Each layout stays within the platform limits: 4 images and 8 text containers, one container capturing events, and no image overlapping text.
- **Text and art.** Every HUD string in both languages uses only glyphs that exist in the glasses font and fits its container. The pixel art renders the same bytes every time.

### Dev URL parameters (dev builds only)

`?reset=1` · `?seed=21` · `?lang=en|es` · `?boot=0` · `?caps=0` · `?xp=95` · `?stack=AS,KH,…`

`stack` sets the next cards in deal order: player, dealer up card, player, dealer hole card, then hits and dealer draws. The simulator scenarios in `tests/hud/scenarios.ts` use these parameters.

## Architecture

```
src/
  domain/        pure game logic: cards, shoe, rules, round state machine, payouts, stats,
                 progression (XP / perks), quips. No SDK, no DOM.
  store/         GameStore (observable, shared by phone and glasses), versioned localStorage save
  app-store.ts   the shared store instance + dev URL parameters
  i18n/          HUD copy (en.ts / es.ts) and phone copy (phone.ts)
  glasses/       HUD: session (serial bridge queue, image dedupe, 30 images/min cap, health),
                 layouts, input mapping, views (pure compose → render state), raster/ (pixel art:
                 cards, DEALTRON, logo, perks, CRT scanlines / glow / vignette → greyscale PNG)
  runtime/       controller (gestures → game → render), dealer pacer
  phone/         React + even-toolkit phone UI
  glasses-main.ts / main.tsx   entry points
```

The glasses side has no framework. Views are pure functions from state to render state, and the session only sends what changed. On a typical hand:

- a bet swipe sends text only;
- the deal sends 2 card images;
- each hit sends 1 image.

## Releasing

```bash
npm run make:icon   # public/icon.png (24×24 DEALTRON, 1-bit #F4F4F4, 2×2 blocks)
npm run pack        # typecheck + build + evenhub pack → blackjack-game.ehpk (SDK 0.0.16)
evenhub create blackjack-game.ehpk --name "Wasteland 21" --tagline "Blackjack at the end of the world" --icon public/icon.png
evenhub upload blackjack-game.ehpk -m "…"   # later versions
```

**Web build and install QR.** Every push to `master` runs `.github/workflows/deploy.yml`: typecheck, unit tests, build, then publish to GitHub Pages at <https://x6arnau.github.io/blackjack-game-even/>. `npm run make:qr` regenerates the QR in `docs/qr/github-pages.png`. Once the app is listed on Even Hub, run `npm run make:qr -- --evenhub <listing-url>` and put `docs/qr/even-hub.png` in the README's `evenhub` block.

The app uses no permissions (`permissions: []`): it runs fully offline. Before submitting, test a beta build on real glasses:

- the phone locked for 5 minutes;
- the app idle for 2 minutes;
- the root double-tap exit, then launch another app;
- an Android cold restart in the middle of a hand.

See the monorepo's `docs/submission.md` for the full checklist.

## Credits

All artwork, characters (DEALTRON), copy and brands in the game (CROUPIER SYSTEMS) are original. The visual style is a generic retro CRT terminal. It is not affiliated with any game franchise. Parts of the HUD infrastructure come from [Routex](../routex) (MIT, same author).
