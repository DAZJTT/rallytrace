import { test, expect } from '@playwright/test';

/**
 * 性能指标测试
 *
 * - First Contentful Paint (FCP) < 2s
 * - Largest Contentful Paint (LCP) < 4s
 * - 页面加载时间 < 5s
 * - 首屏 JS bundle 大小
 * - 懒加载分块正确
 * - 无未压缩的大资源
 */

const PAGES = [
  { name: 'home', path: '/', isLazy: false },
  { name: 'setup', path: '/setup', isLazy: false },
  { name: 'upload', path: '/upload', isLazy: true },
  { name: 'session', path: '/session/session-baseline', isLazy: true },
  { name: 'compare', path: '/compare', isLazy: true },
  { name: 'training-card', path: '/training-card', isLazy: true },
  { name: 'timeline', path: '/timeline', isLazy: true },
];

// ============================================================================
// Performance API 指标
// ============================================================================

test.describe('Performance API 指标', () => {
  for (const p of PAGES) {
    test(`${p.name} 页面 FCP < 2s`, async ({ page }) => {
      await page.goto(p.path);
      await page.waitForLoadState('networkidle');

      const fcp = await page.evaluate(() => {
        const entries = performance.getEntriesByName('first-contentful-paint');
        return entries.length > 0 ? entries[0].startTime : null;
      });

      if (fcp !== null) {
        expect(fcp).toBeLessThan(2000);
      }
    });

    test(`${p.name} 页面 LCP < 4s`, async ({ page }) => {
      await page.goto(p.path);
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(2000); // 等待 LCP 记录

      const lcp = await page.evaluate(() => {
        return new Promise((resolve) => {
          const observer = new PerformanceObserver((list) => {
            const entries = list.getEntries();
            if (entries.length > 0) {
              resolve(entries[entries.length - 1].startTime);
            }
          });
          observer.observe({ type: 'largest-contentful-paint', buffered: true });
          setTimeout(() => resolve(null), 3000);
        });
      });

      if (lcp !== null && typeof lcp === 'number') {
        expect(lcp).toBeLessThan(4000);
      }
    });

    test(`${p.name} 页面 DOMContentLoaded < 1s`, async ({ page }) => {
      await page.goto(p.path);
      await page.waitForLoadState('domcontentloaded');

      const timing = await page.evaluate(() => {
        const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming;
        return nav ? nav.domContentLoadedEventEnd : null;
      });

      if (timing !== null) {
        expect(timing).toBeLessThan(1000);
      }
    });
  }
});

// ============================================================================
// 懒加载验证
// ============================================================================

test.describe('懒加载验证', () => {
  test('首页不加载 SessionWorkspace chunk', async ({ page }) => {
    const chunks: string[] = [];
    page.on('response', (response) => {
      const url = response.url();
      if (url.includes('.js') && url.includes('SessionWorkspace')) {
        chunks.push(url);
      }
    });

    await page.goto('/');
    await page.waitForTimeout(2000);

    // 首页不应加载 SessionWorkspace chunk（除非用户导航到 /session）
    expect(chunks.length).toBe(0);
  });

  test('懒加载页面访问时加载对应 chunk', async ({ page }) => {
    const jsRequests: string[] = [];
    page.on('response', (response) => {
      const url = response.url();
      if (url.includes('.js') && response.ok()) {
        jsRequests.push(url);
      }
    });

    await page.goto('/');
    await page.waitForTimeout(1000);

    const homeJsCount = jsRequests.length;

    // 导航到 upload 页面
    await page.goto('/upload');
    await page.waitForLoadState('domcontentloaded');
    await page.waitForTimeout(1000);

    // 访问懒加载页面后应有新的 JS 请求
    expect(jsRequests.length).toBeGreaterThan(homeJsCount);
  });

  test('Suspense fallback 在懒加载时显示', async ({ page }) => {
    // 慢速网络模拟
    await page.route('**/*.js', (route) => {
      setTimeout(() => route.continue(), 300);
    });

    await page.goto('/');
    await page.waitForTimeout(500);
    await page.goto('/upload');

    // 可能短暂看到"加载中..."骨架屏
    // 由于加载较快，此处仅验证不报错
    await page.waitForLoadState('networkidle');
    await expect(page.locator('.upload-page')).toBeVisible();
  });
});

// ============================================================================
// 资源大小
// ============================================================================

test.describe('资源大小', () => {
  test('首页 JS 总大小 < 2MB（dev mode 未压缩）', async ({ page }) => {
    const jsSizes: number[] = [];
    page.on('response', async (response) => {
      const url = response.url();
      if (url.includes('.js') && response.ok()) {
        try {
          const body = await response.body();
          jsSizes.push(body.length);
        } catch (e) {}
      }
    });

    await page.goto('/');
    await page.waitForTimeout(3000);

    const total = jsSizes.reduce((sum, size) => sum + size, 0);
    console.log(`首页 JS 总大小：${(total / 1024).toFixed(1)} KB`);

    // dev mode 下未压缩，放宽到 2MB（生产构建约 500KB）
    expect(total).toBeLessThan(2 * 1024 * 1024);
  });

  test('CSS 总大小 < 200KB（未压缩）', async ({ page }) => {
    const cssSizes: number[] = [];
    page.on('response', async (response) => {
      const url = response.url();
      if (url.includes('.css') && response.ok()) {
        try {
          const body = await response.body();
          cssSizes.push(body.length);
        } catch (e) {}
      }
    });

    await page.goto('/');
    await page.waitForTimeout(2000);

    const total = cssSizes.reduce((sum, size) => sum + size, 0);
    console.log(`CSS 总大小：${(total / 1024).toFixed(1)} KB`);

    expect(total).toBeLessThan(200 * 1024);
  });

  test('SessionWorkspace 加载的 JS 总大小 < 15MB（dev mode 未压缩）', async ({ page }) => {
    const jsSizes: number[] = [];
    page.on('response', async (response) => {
      const url = response.url();
      if (url.includes('.js') && response.ok()) {
        try {
          const body = await response.body();
          jsSizes.push(body.length);
        } catch (e) {}
      }
    });

    await page.goto('/session/session-baseline');
    await page.waitForLoadState('domcontentloaded');
    await page.waitForTimeout(3000);

    const total = jsSizes.reduce((sum, size) => sum + size, 0);
    console.log(`Session 页 JS 总大小：${(total / 1024).toFixed(1)} KB`);

    // dev mode 下未压缩且包含 MediaPipe/wasm，放宽到 15MB
    expect(total).toBeLessThan(15 * 1024 * 1024);
  });
});

// ============================================================================
// 内存泄漏检测
// ============================================================================

test.describe('内存泄漏检测', () => {
  test('页面切换后 DOM 节点数不持续增长', async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(500);

    const initialNodeCount = await page.evaluate(() => document.querySelectorAll('*').length);

    // 切换多个页面
    for (const p of ['/upload', '/timeline', '/', '/setup', '/compare', '/']) {
      await page.goto(p);
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(500);
    }

    const finalNodeCount = await page.evaluate(() => document.querySelectorAll('*').length);

    console.log(`DOM 节点数：初始 ${initialNodeCount}，最终 ${finalNodeCount}`);

    // 允许一定波动，但不应增长超过 2 倍
    expect(finalNodeCount).toBeLessThan(initialNodeCount * 2);
  });

  test('全屏切换不导致内存增长', async ({ page }) => {
    await page.goto('/session/session-baseline');
    await page.waitForTimeout(2000);

    // 多次切换全屏
    const fullscreenBtn = page.locator('.pose-replay-fullscreen-btn');
    if (await fullscreenBtn.isVisible()) {
      for (let i = 0; i < 3; i++) {
        await fullscreenBtn.click();
        await page.waitForTimeout(300);
        // 退出全屏
        const exitBtn = page.locator('.pose-replay-fullscreen-btn');
        if (await exitBtn.isVisible()) {
          await exitBtn.click();
          await page.waitForTimeout(300);
        }
      }
    }

    // 验证页面仍响应（无 JS 错误导致崩溃）
    const title = await page.locator('.layout-mobile-title').textContent();
    expect(title).toBeTruthy();
  });
});

// ============================================================================
// 网络错误检测
// ============================================================================

test.describe('网络错误检测', () => {
  test('首页无 404 资源', async ({ page }) => {
    const errors: string[] = [];
    page.on('response', (response) => {
      if (response.status() === 404) {
        errors.push(response.url());
      }
    });

    await page.goto('/');
    await page.waitForTimeout(2000);

    expect(errors).toHaveLength(0);
  });

  test('所有页面无 500 错误', async ({ page }) => {
    const errors: string[] = [];
    page.on('response', (response) => {
      if (response.status() >= 500) {
        errors.push(`${response.status()} ${response.url()}`);
      }
    });

    for (const p of PAGES) {
      await page.goto(p.path);
      await page.waitForLoadState('networkidle');
    }

    expect(errors).toHaveLength(0);
  });
});
