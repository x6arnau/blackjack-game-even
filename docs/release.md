# Twenty One · Release 0.2.1

Local candidate / Candidato local · 2026-12-27. No portal submission or public deployment. Sin publicar.

| Field / Campo | Value / Valor |
| --- | --- |
| Display name | Twenty One |
| Package ID | `com.x6arnau.blackjackgame` |
| Languages | English · Español |
| Runtime | G2 connected · G2 conectadas |
| Permissions | `[]` · No backend, network calls, purchases or tracking |
| Support / Soporte | [GitHub Issues](https://github.com/x6arnau/blackjack-game-even/issues) · Public messages only / Mensajes públicos |
| Privacy / Privacidad | [Policy source](../public/privacy.html) · Publish and verify the public URL before submission / Publicar y comprobar la URL antes del envío |

## Store copy · English

**Tagline**

Play blackjack on G2, one hand at a time.

**Description**

Swipe to choose your stake and tap to deal. Keep the dealer above your hand, with both totals in view. Hit, stand, double or split a pair into two hands. Use your glasses throughout or tap the controls on your phone while G2 is connected. Check your results and best streak on the phone.

Start with 1,000 free virtual chips and refill for free below 10. Chips have no monetary value. There are no purchases, cash bets, prizes or withdrawals.

**Release notes**

Play blackjack in English or Spanish with G2 gestures, optional phone controls, local statistics and free virtual chips.

## Ficha · Español

**Frase corta**

Juega al blackjack en tus G2, mano a mano.

**Descripción**

Desliza para elegir tu apuesta y toca para repartir. Verás al crupier encima de tus cartas y ambos totales junto a cada mano. Pide otra carta, plántate, dobla o divide una pareja en dos manos. Juega desde las gafas o toca los botones del móvil con las G2 conectadas. Consulta tus resultados y tu mejor racha desde el móvil.

Empiezas con 1.000 fichas virtuales y puedes recargar gratis si te quedan menos de 10. Las fichas carecen de valor monetario. No hay compras, apuestas de dinero real, premios ni retiradas.

**Notas de versión**

Juega al blackjack en español o inglés con gestos en las G2, controles opcionales en el móvil, estadísticas locales y fichas virtuales gratuitas.

## Assets / Recursos

- [Icon](../public/icon.png) · `npm run make:icon` checks 24 × 24 PNG, ≤1 MB, complete 2 × 2 blocks and transparent or opaque `#F4F4F4` pixels.
- [Transparent cover / Primer plano](store/foreground.png) and [background / Fondo](store/background.png) · `npm run make:art` generates original monochrome artwork. 1152 × 576 is the working canvas. Check actual dimensions and crop in the portal.
- [English HUD](screenshots/en/) · [Gafas en español](screenshots/es/) · Nine unmodified 576 × 288 RGBA captures per language. Choose the shots showing the bet, the active hand, the split and the result. [Mobile previews](mobile/) are for documentation.
- The [README](../README.md) contains build commands, controls and rules. `npm run make:qr` refreshes the GitHub Pages QR. Only generate an Even Hub QR with `npm run make:qr -- --evenhub <url>` after obtaining the public listing link.

## Evidence and outstanding checks

Local run on Windows, 2026-12-27 · Node 22.23.3. TypeScript passed. All 117 unit and phone tests passed, including a 2,000-round accounting check, zero-image-swipe verification and exit-dialog rebuild recovery. All eight simulator runs passed with the hybrid low-latency G2 HUD (instant ~60 ms native LVGL text action bar and bet carousel/counters, compact bright-on-dark waveguide-tuned card tiles, fast level-1 PNG encoding, 120 ms initial image pause, 150 ms swipe throttle and 450 ms dealer reveal) and fixed phone multi-card stacking. The production web build ignored the test balance and card sequence. The CLI reported no warnings. The package check covered the files in `dist/`, the `blackjack-game.ehpk` archive, `public/icon.png`, `docs/store/` artwork and `docs/qr/github-pages.png`.

Resultado local · Pasaron las 117 pruebas unitarias y de móvil y los ocho escenarios bilingües del simulador con el HUD híbrido de baja latencia para G2 (barra de acciones y selector/contadores de apuesta en texto nativo LVGL a ~60 ms sin envíos de imagen al deslizar, tarjetas compactas brillantes sobre cristal oscuro, PNG `level: 1`, pausa inicial de 120 ms, throttle de 150 ms y turno del crupier a 450 ms). Se verificaron las 18 capturas RGBA de las G2, las 4 capturas móviles, las dos capas de portada (`A♠ K♦`), el icono `24 × 24`, el QR de GitHub Pages y el paquete `blackjack-game.ehpk`.

| Stage | Evidence / Required action |
| --- | --- |
| Local | SDK 0.0.16, CLI 0.3.1, simulator 0.9.5. Manifest and pack flag use SDK 0.0.16. CLI derives host 2.2.10. Inspect `dist`, packaged metadata and build warnings again after changes. |
| Simulator | Four scenarios per language. Check 14 → 19 against 18 after 36 focus changes, tap to repeat, system exit request, both split turns, natural +15 and refill. Verify images and console output. |
| QR on hardware | **Pending.** Launch this checkout via LAN. Confirm all ranks, four suits, brightness, text fit, action focus, repeated taps and BLE latency. Play a whole round with glasses alone, with touch alone while connected, then alternating. Verify play pauses on real disconnect and resumes on reconnect. |
| Installed beta | **Pending.** Launch from G2 with phone locked and Even app backgrounded. Play for five minutes including two minutes idle, switch phone apps, relock, test ring and temples, suspend and cold restart during a split and the dealer turn. Verify a single payout. Cancel exit and continue. Confirm exit closes the WebView, then open Conversate. |
| Portal | **Pending.** Verify namespace, package ID availability and version history. Bump if already used. Check the listing category and eligibility of simulated blackjack, publisher identity, support and privacy contact, and legal basis in each target market. Make the policy available before use. Expected Pages path after deployment is `https://x6arnau.github.io/blackjack-game-even/privacy.html`. Check both locales and artwork previews. |
| Test record | Record date, build, phone model, OS, host version, G2 firmware, R1 version if used, observed result and evidence for each physical test. Keep failures open until retested. |

**Antes del envío** prueba el QR local y una beta instalada con las gafas reales. Registra las versiones, la duración, el resultado y las capturas. Confirma la disponibilidad del identificador y la versión, la categoría del juego, el contacto, la política publicada y el recorte de las dos capas. La aprobación corresponde a Even Hub.

Sources checked on 2026-12-27 · [Submission and QA](https://hub.evenrealities.com/docs/ship/app-submission) · [Icon requirements](https://hub.evenrealities.com/docs/cli/apps) · [Packaging](https://hub.evenrealities.com/docs/ship/packaging) · [Beta testing](https://hub.evenrealities.com/docs/test/beta-testing) · [Developer terms](https://support.evenrealities.com/hc/en-us/articles/15606676690703-Even-Hub-Developer-Platform-Terms-of-Service)
