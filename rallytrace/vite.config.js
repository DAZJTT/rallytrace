/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';
export default defineConfig({
    plugins: [react()],
    resolve: {
        alias: {
            '@': resolve(__dirname, 'src'),
        },
    },
    test: {
        environment: 'jsdom',
        include: ['src/__tests__/**/*.test.ts', 'src/__tests__/**/*.test.tsx'],
        setupFiles: ['src/__tests__/setup.ts'],
    },
});
