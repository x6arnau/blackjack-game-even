import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'unit',
          environment: 'node',
          include: ['tests/unit/**/*.test.ts'],
        },
      },
      {
        // Phone UI (src/phone): jsdom + @testing-library/react.
        test: {
          name: 'phone',
          environment: 'jsdom',
          include: ['tests/phone/**/*.test.tsx'],
          setupFiles: ['tests/phone/setup.ts'],
          // even-toolkit's dist uses extensionless ESM imports: let Vite transform it.
          server: { deps: { inline: ['even-toolkit'] } },
        },
      },
    ],
  },
});
