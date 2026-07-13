import { defineConfig } from '@playwright/test';

/**
 * Playwright 配置 — RallyTrace 移动端 UI 测试
 *
 * 使用 chromium 引擎模拟移动设备（避免安装 webkit）
 * 测试矩阵（§13.1）：
 * - iPhone 14 (390×844) 竖屏
 * - iPhone SE (375×667) 竖屏
 * - iPad Mini (768×1024) 竖屏
 * - Desktop 1280px（回归）
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  reporter: 'list',
  timeout: 30000,
  expect: { timeout: 8000 },

  use: {
    baseURL: 'http://localhost:5400',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    actionTimeout: 8000,
    browserName: 'chromium',
  },

  projects: [
    {
      name: 'iphone-14',
      use: {
        browserName: 'chromium',
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 3,
        isMobile: true,
        hasTouch: true,
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1',
      },
    },
    {
      name: 'iphone-se',
      use: {
        browserName: 'chromium',
        viewport: { width: 375, height: 667 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 15_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.0 Mobile/15E148 Safari/604.1',
      },
    },
    {
      name: 'ipad-mini',
      use: {
        browserName: 'chromium',
        viewport: { width: 768, height: 1024 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
      },
    },
    {
      name: 'desktop',
      use: {
        browserName: 'chromium',
        viewport: { width: 1280, height: 800 },
        deviceScaleFactor: 1,
      },
    },
  ],

  // dev server 需手动启动在 5400 端口：npx vite --port 5400 --strictPort
});
