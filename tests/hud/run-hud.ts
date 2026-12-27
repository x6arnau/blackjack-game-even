// npm run test:hud [-- --scenario name[,name]] [--lang en,es]
// Starts Vite if needed, then for each language × scenario launches the simulator with automation,
// replays the steps and writes screenshots to tests/hud/out/<lang>/<slug>.png. Fails on console
// errors, on a scenario step that times out, or on a blank screenshot.
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Automation, sleep } from './lib/automation';
import { litPixels } from './lib/png';
import { APP_DIR, ensureVite, launchSimulator, stopProcess } from './lib/sim';
import { SCENARIOS, type Scenario } from './scenarios';

export const OUT_DIR = path.join(APP_DIR, 'tests', 'hud', 'out');

function arg(name: string): string | undefined {
  const i = process.argv.lastIndexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function runOne(s: Scenario, lang: string): Promise<boolean> {
  const query = `reset=1&seed=21&lang=${lang}&${s.query}`;
  const sim = await launchSimulator(query);
  const auto = new Automation();
  const dir = path.join(OUT_DIR, lang);
  mkdirSync(dir, { recursive: true });
  try {
    await auto.waitForPing(30_000);
    await auto.waitForLog(/screen=/, 30_000);
    // Input is dropped until the capture container exists.
    await sleep(s.startDelay ?? 1_500);
    let beforeInput = 0;
    for (const step of s.steps) {
      if (step === 'quiet') await auto.waitQuiet();
      else if (typeof step === 'string') {
        await auto.poll();
        beforeInput = auto.seen.length;
        await auto.input(step);
        await sleep(350); // beyond the 300 ms swipe throttle
      } else if ('wait' in step) await sleep(step.wait);
      else if ('expectLog' in step) await auto.waitForLog(new RegExp(step.expectLog), 5_000, beforeInput);
      else {
        const png = await auto.screenshot();
        if (litPixels(png) === 0) throw new Error(`${step.shot}: blank screenshot`);
        writeFileSync(path.join(dir, `${step.shot}.png`), png);
        if (step.shot === 'player-turn' || step.shot === 'split' || step.shot === 'betting') {
          writeFileSync(path.join(dir, step.shot + '-phone.png'), await auto.webviewScreenshot());
        }
        console.log(`  ✓ ${lang}/${step.shot}.png`);
      }
    }
    await auto.poll();
    const errors = auto.errors();
    if (errors.length) {
      for (const e of errors) console.error(`  console ${e.level}: ${e.message}`);
      return false;
    }
    return true;
  } catch (err) {
    console.error(`  ✗ ${s.name} [${lang}]: ${(err as Error).message}`);
    const tail = auto.seen.slice(-12).map((e) => `    ${e.level} ${e.message}`);
    console.error(tail.join('\n'));
    return false;
  } finally {
    sim.stop();
    await sleep(500);
  }
}

export async function runScenarios(names: string[] | null, langs: string[]): Promise<boolean> {
  const vite = await ensureVite();
  let ok = true;
  try {
    for (const lang of langs) {
      for (const s of SCENARIOS) {
        if (names && !names.includes(s.name)) continue;
        console.log(`▶ ${s.name} [${lang}]`);
        ok = (await runOne(s, lang)) && ok;
      }
    }
  } finally {
    stopProcess(vite);
  }
  return ok;
}

async function main(): Promise<void> {
  const names = arg('scenario')?.split(',') ?? null;
  const langs = (arg('lang') ?? 'en,es').split(',');
  const ok = await runScenarios(names, langs);
  console.log(ok ? 'HUD scenarios passed' : 'HUD scenarios FAILED');
  process.exit(ok ? 0 : 1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url)))
  void main();
