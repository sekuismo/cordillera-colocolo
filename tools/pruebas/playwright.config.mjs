// Pruebas del juego en Chromium con la gráfica por software y la calidad liviana (?q=lo).
import { defineConfig } from '@playwright/test';

const puerto = +process.env.PUERTO || 4173;
export default defineConfig({
  testDir: './juego',
  outputDir: './resultados/playwright',
  fullyParallel: true,
  workers: process.env.CI ? 1 : 2, // cada juego por software ocupa varios núcleos; en GitHub se reparte en trabajos (--shard)
  retries: 0, // una prueba que falla a veces es un problema que hay que ver
  timeout: 480_000, // solo ataja una prueba colgada: en las máquinas de GitHub la misma prueba tarda entre 180 y más de 240 s
  expect: { timeout: 60_000 },
  reporter: process.env.CI ? [['list'], ['github']] : [['list']],
  use: {
    baseURL: `http://localhost:${puerto}/`,
    viewport: { width: 480, height: 270 },
    serviceWorkers: 'block',
    screenshot: 'only-on-failure',
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] },
  },
  webServer: { command: 'node servidor.mjs', url: `http://localhost:${puerto}/version.json`, env: { PUERTO: String(puerto) }, reuseExistingServer: false },
});
