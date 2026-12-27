# Twenty One

<p align="center"><img src="docs/store/foreground.png" width="420" alt="Twenty One · A♠ K♦"></p>

Blackjack for **Even Realities G2**. Go straight to the table, choose a virtual stake and play entirely from the glasses. With your G2 connected, the phone can take over any decision on the same hand.

Blackjack para **Even Realities G2**. Entra directamente en la mesa, elige una apuesta virtual y juega desde las gafas. Con las G2 conectadas también puedes pulsar los botones del móvil en cualquier turno de la misma partida.

[Español](#español) · [English](#english) · [G2](#g2) · [Development / Desarrollo](#development--desarrollo) · [Release / Publicación](docs/release.md)

## Español

### Cómo jugar

1. Conecta tus G2 en la aplicación Even Realities y abre Twenty One. Empiezas con 1.000 fichas virtuales. No se pueden comprar, vender ni canjear por dinero o premios.
2. Desliza para elegir tu apuesta (10, 20, 50, 100, 200 o 500) sobre el puntero y toca para repartir. La carta rayada del crupier sigue oculta hasta su turno.
3. Desliza entre las acciones (**Pedir**, **Plantarse**, **Doblar**, **Dividir**) y toca para confirmar. Solo aparecen acciones válidas para la mano y el saldo. Las manos blandas muestran ambos valores (`7/17`) durante tu turno. Al dividir, el subrayado marca la mano activa y la otra se atenúa.
4. Tras el resultado, toca para repetir la apuesta base o desliza para ajustarla antes de repartir. Si tu saldo no la cubre, se selecciona la mayor apuesta disponible. Con menos de 10 fichas, toca para sumar 1.000 fichas gratis y conservar las estadísticas.
5. El doble toque abre el diálogo de salida del sistema.

**Reglas fijas.** Gana quien se acerque más a 21 sin pasarse. Se usan seis barajas. El as vale 1 u 11 y las figuras valen 10. El crupier se planta con cualquier 17. Una victoria paga 1 a 1, un blackjack natural ganador paga 3 a 2 y un empate devuelve la apuesta. Se puede doblar con dos cartas para recibir una última carta. Se puede dividir una pareja del mismo rango una sola vez, pagando otra apuesta igual. Se permite doblar tras dividir. Cada as dividido recibe una sola carta. Un 21 tras dividir se paga como victoria normal. Sin seguro ni rendición.

**Móvil.** Inicio muestra la partida en directo. Estadísticas cuenta cada mano dividida por separado y calcula las rachas por ronda. Ajustes incluye idioma, ayuda, reglas y reinicio con confirmación. Puedes seguir jugando con las gafas desde cualquier pestaña. Al desconectar las G2 se pausa el juego en ambos dispositivos.

## English

### How to play

1. Pair the G2 in the Even Realities app and open Twenty One. Start with 1,000 free virtual chips. Chips cannot be bought, sold or redeemed for cash or prizes.
2. Swipe to pick your stake (10, 20, 50, 100, 200 or 500) above the pointer and tap to deal. The dealer's striped card stays hidden until the dealer's turn.
3. Swipe between the action controls (**Hit**, **Stand**, **Double**, **Split**) and tap to confirm. Only legal, affordable actions appear. Soft hands display both values (`7/17`) during your turn. On a split, an underline marks the active hand while the waiting hand dims.
4. Tap after the result to repeat the base stake or swipe to adjust it before dealing. An unaffordable bet drops to the highest available stake. Below 10 chips, tap to add 1,000 free chips and keep your statistics.
5. Double tap to open the system exit dialog.

**Fixed rules.** Get closer to 21 than the dealer without going over. Six decks. Aces count as 1 or 11, face cards as 10. Dealer stands on all 17s. Wins pay even money, a winning natural pays 3 to 2 and a push returns the bet. Double on two cards for one final card. Split equal ranks once for a matching bet, up to two hands. Doubling after splitting is allowed. Split aces get one extra card each. A winning split 21 pays even money. No insurance or surrender.

**Phone.** Home mirrors the table and accepts touch input. Statistics counts each split hand separately and tracks streaks by round. Settings includes language, help, rules and a confirmed reset. Glasses controls work in every tab. Disconnecting G2 pauses play on both screens.

## G2

Original simulator captures with transparency · Capturas originales del simulador con transparencia.

<!-- screens:start -->
| Screen / Pantalla | English | Español |
| --- | --- | --- |
| **Choose a stake**<br>Elegir apuesta | ![Choose a stake](docs/screenshots/en/01-betting.png) | ![Elegir apuesta](docs/screenshots/es/01-betting.png) |
| **Your turn**<br>Tu turno | ![Your turn](docs/screenshots/en/02-player-turn.png) | ![Tu turno](docs/screenshots/es/02-player-turn.png) |
| **After a hit**<br>Tras pedir | ![After a hit](docs/screenshots/en/03-nineteen.png) | ![Tras pedir](docs/screenshots/es/03-nineteen.png) |
| **Pair**<br>Pareja | ![Pair](docs/screenshots/en/04-pair.png) | ![Pareja](docs/screenshots/es/04-pair.png) |
| **Split hands**<br>Dividir | ![Split hands](docs/screenshots/en/05-split.png) | ![Dividir](docs/screenshots/es/05-split.png) |
| **Second hand**<br>Segunda mano | ![Second hand](docs/screenshots/en/06-second.png) | ![Segunda mano](docs/screenshots/es/06-second.png) |
| **Result and replay**<br>Resultado y nueva mano | ![Result and replay](docs/screenshots/en/07-result-win.png) | ![Resultado y nueva mano](docs/screenshots/es/07-result-win.png) |
| **Blackjack**<br>Blackjack | ![Blackjack](docs/screenshots/en/08-blackjack.png) | ![Blackjack](docs/screenshots/es/08-blackjack.png) |
| **Free refill**<br>Recarga gratis | ![Free refill](docs/screenshots/en/09-refill.png) | ![Recarga gratis](docs/screenshots/es/09-refill.png) |
<!-- screens:end -->

## Phone / Móvil

| English | Español |
| --- | --- |
| <img src="docs/mobile/en-player-turn.png" width="260" alt="Your turn"> | <img src="docs/mobile/es-player-turn.png" width="260" alt="Tu turno"> |
| <img src="docs/mobile/en-split.png" width="260" alt="Split hands"> | <img src="docs/mobile/es-split.png" width="260" alt="Manos divididas"> |

## Install / Instalar

<!-- evenhub:start -->
**Even Hub** · Beta `0.2.1` (`com.x6arnau.blackjackgame`, Even App `2.2.10+`) · Pending public review / En beta privada, pendiente de revisión pública.
<!-- evenhub:end -->

<img src="docs/qr/github-pages.png" alt="GitHub Pages QR" width="148">

[GitHub Pages](https://x6arnau.github.io/blackjack-game-even/) · Beta testers invited on Even Hub can install `v0.2.1` directly in the Even app (supports locked-phone play). For sideloading the latest `master` web build without beta access, open **Developer Mode → Scan QR** in the Even app; use `npm run qr` for local LAN testing.

Los testers invitados en Even Hub pueden instalar la beta `v0.2.1` directamente desde la app de Even (válida con el móvil bloqueado). Para cargar la última compilación web de `master` sin beta, usa **Modo desarrollador → Escanear QR** en la app de Even; usa `npm run qr` para probar cambios locales por red.

## Development / Desarrollo

Use Node 22.13+ on the 22.x line and run these commands from `apps/blackjack-game`. Ejecuta los comandos desde el submódulo. Para usar `npm run qr` necesitas el script de la raíz del monorepo.

```sh
npm ci
npm run dev
# Second terminal / Segunda terminal
npm run emulator
npm run qr
```

```sh
npm run typecheck
npm test
npm run test:hud -- --lang en,es
npm run screens -- --skip-run
npm run make:icon
npm run make:art
npm run pack
```

`npm run screens` runs the simulator itself unless given `--skip-run`. Use that option only after a successful bilingual run. The build outputs `blackjack-game.ehpk`. [Release checklist](docs/release.md) · [Privacy / Privacidad](public/privacy.html) · [Support / Soporte](https://github.com/x6arnau/blackjack-game-even/issues).

**Architecture & G2 Performance / Arquitectura y rendimiento en G2.** The TypeScript engine and local store feed both the React companion and the SDK renderer. The glasses HUD uses a hybrid low-latency pipeline tuned for real G2 waveguides: instant native LVGL text containers (`textContainerUpgrade`, ~60 ms on hardware) measured with [pretext](https://www.npmjs.com/package/@evenrealities/pretext) drive the stake selector, bet counters (`◎`) and fixed-slot action bar (`▶ ... ◀`) with **zero BLE image transfers on swipes**, paired with compact bright-on-dark Canvas 2D card tiles (only 2 tiles in single-hand, 3 in split, `level: 1` PNG encoding, 120 ms initial image pause, 150 ms swipe throttle, 450 ms dealer reveal, and a serial text-first BLE queue with a headless [g2-kit](https://github.com/RAZKOM/g2-kit) fallback). The phone companion uses [even-toolkit](https://github.com/fabioglimb/even-toolkit) styles. Development fixtures are excluded from production.

**Datos / Data.** `twenty-one.*` stores the game and language locally. Settings → Reset game clears progress and statistics, keeping the language. Older game data stays untouched. Ajustes → Reiniciar partida borra la partida y las estadísticas y conserva el idioma. Los datos del juego anterior quedan separados.
