import { test, expect } from '@playwright/test';

/**
 * 视觉回归测试 — 全设备截图基线
 *
 * 为每个页面在每种设备下生成截图，捕捉布局回归。
 * 首次运行生成基线，后续运行对比差异。
 */

const PAGES = [
  { name: 'home', path: '/' },
  { name: 'setup', path: '/setup' },
  { name: 'upload', path: '/upload' },
  { name: 'session', path: '/session/session-baseline' },
  { name: 'compare', path: '/compare' },
  { name: 'training-card', path: '/training-card' },
  { name: 'timeline', path: '/timeline' },
];

for (const page of PAGES) {
  test(`${page.name} 页面视觉回归`, async ({ page: browserPage }) => {
    await browserPage.goto(page.path);
    await browserPage.waitForLoadState('networkidle');
    await browserPage.waitForTimeout(1500);

    // 全页截图（含滚动捕获）
    await expect(browserPage).toHaveScreenshot(`${page.name}.png`, {
      fullPage: true,
      maxDiffPixelRatio: 0.05, // 允许 5% 像素差异（字体渲染差异）
      animations: 'disabled',
    });
  });
}

// 关键组件视觉回归
test.describe('关键组件视觉回归', () => {
  test('MobileTabBar 视觉', async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(500);
    const tabBar = page.locator('.mobile-tab-bar');
    await expect(tabBar).toHaveScreenshot('mobile-tab-bar.png', {
      animations: 'disabled',
    });
  });

  test('brutal-btn 视觉', async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(500);
    // 首页的按钮
    const btn = page.locator('.brutal-btn').first();
    if (await btn.isVisible()) {
      await expect(btn).toHaveScreenshot('brutal-btn.png', {
        animations: 'disabled',
      });
    }
  });

  test('brutal-card 视觉', async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(500);
    const card = page.locator('.brutal-card').first();
    if (await card.isVisible()) {
      await expect(card).toHaveScreenshot('brutal-card.png', {
        animations: 'disabled',
      });
    }
  });
});
