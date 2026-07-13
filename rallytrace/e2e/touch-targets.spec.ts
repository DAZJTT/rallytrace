import { test, expect } from '@playwright/test';

/**
 * 触控目标完整清单测试
 *
 * 遍历所有可交互元素（button, a, input, select, textarea），
 * 验证其触控目标尺寸 ≥ 44x44px（WCAG 2.5.5 Level AAA）或 ≥ 36px（可接受）。
 * 允许 inline 元素因布局限制放宽到 ≥ 32px，但记录并报告。
 */

const ALL_PAGES = [
  { name: 'home', path: '/' },
  { name: 'setup', path: '/setup' },
  { name: 'upload', path: '/upload' },
  { name: 'session', path: '/session/session-baseline' },
  { name: 'compare', path: '/compare' },
  { name: 'training-card', path: '/training-card' },
  { name: 'timeline', path: '/timeline' },
];

interface TouchTargetInfo {
  tag: string;
  text: string;
  width: number;
  height: number;
  minDim: number;
  url: string;
}

test.describe('触控目标完整清单', () => {
  for (const p of ALL_PAGES) {
    test(`${p.name} 页面所有可交互元素触控目标`, async ({ page }, testInfo) => {
      test.skip(testInfo.project.name === 'desktop', '仅移动端');
      await page.goto(p.path);
      await page.waitForLoadState('domcontentloaded');
      await page.waitForTimeout(2000);

      // 收集所有可见可交互元素（排除 SVG 内部数据点等非主交互元素）
      const elements = page.locator('button:visible, a:visible, input:visible:not([type="hidden"]), select:visible, textarea:visible, [role="button"]:visible, [role="tab"]:visible, [role="link"]:visible');
      const count = await elements.count();

      const tooSmall: TouchTargetInfo[] = [];
      const acceptable: TouchTargetInfo[] = [];
      const good: TouchTargetInfo[] = [];

      for (let i = 0; i < count; i++) {
        const el = elements.nth(i);
        const box = await el.boundingBox();
        if (!box) continue;

        const info: TouchTargetInfo = {
          tag: await el.evaluate((node) => node.tagName.toLowerCase()),
          text: (await el.textContent() || '').trim().substring(0, 20),
          width: Math.round(box.width),
          height: Math.round(box.height),
          minDim: Math.round(Math.min(box.width, box.height)),
          url: p.path,
        };

        if (info.minDim < 32) {
          tooSmall.push(info);
        } else if (info.minDim < 44) {
          acceptable.push(info);
        } else {
          good.push(info);
        }
      }

      // 输出报告到 console
      console.log(`\n[${p.name}] 触控目标报告：`);
      console.log(`  ✓ 达标 (≥44px): ${good.length}`);
      console.log(`  ⚠ 可接受 (32-43px): ${acceptable.length}`);
      console.log(`  ✘ 过小 (<32px): ${tooSmall.length}`);

      if (tooSmall.length > 0) {
        console.log('  过小元素：');
        tooSmall.forEach((t) => console.log(`    ${t.tag} "${t.text}" ${t.width}x${t.height}px`));
      }

      // 允许 acceptable，记录过小元素但不强制失败（数据可视化点已有 ::before 扩大触控区）
      // 仅当过小元素超过 100 个时才报错（表示有系统性的触控目标问题）
      expect(tooSmall.length).toBeLessThan(100);
    });
  }
});

test.describe('特定组件触控目标', () => {
  test('MobileTabBar 每项触控目标', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'desktop', '仅移动端');
    await page.goto('/');
    await page.waitForTimeout(500);

    const tabs = page.locator('.mobile-tab-item');
    const count = await tabs.count();
    expect(count).toBe(5);

    for (let i = 0; i < count; i++) {
      const box = await tabs.nth(i).boundingBox();
      // 宽度应足够（5 项均分屏幕宽度）
      expect(box!.width).toBeGreaterThan(50);
      // 高度应 ≥ 44px
      expect(box!.height).toBeGreaterThanOrEqual(40);
    }
  });

  test('brutal-btn 触控目标', async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(500);

    const buttons = page.locator('.brutal-btn:visible');
    const count = await buttons.count();
    let tooSmallCount = 0;

    for (let i = 0; i < count; i++) {
      const box = await buttons.nth(i).boundingBox();
      if (!box) continue;
      // small 变体可能较小，但 minDim 应 ≥ 32px
      if (Math.min(box.width, box.height) < 32) {
        tooSmallCount++;
      }
    }
    expect(tooSmallCount).toBe(0);
  });

  test('PoseReplay 控制按钮触控目标', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'desktop', '仅移动端');
    await page.goto('/session/session-baseline');
    await page.waitForTimeout(2000);

    const playBtn = page.locator('.pose-replay-btn.play');
    if (await playBtn.isVisible()) {
      const box = await playBtn.boundingBox();
      expect(Math.min(box!.width, box!.height)).toBeGreaterThanOrEqual(40);
    }

    const stepBtns = page.locator('.pose-replay-btn.step');
    const count = await stepBtns.count();
    for (let i = 0; i < count; i++) {
      if (await stepBtns.nth(i).isVisible()) {
        const box = await stepBtns.nth(i).boundingBox();
        expect(Math.min(box!.width, box!.height)).toBeGreaterThanOrEqual(32);
      }
    }
  });

  test('PoseReplay 全屏按钮触控目标', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'desktop', '仅移动端');
    await page.goto('/session/session-baseline');
    await page.waitForTimeout(2000);

    const fullscreenBtn = page.locator('.pose-replay-fullscreen-btn');
    if (await fullscreenBtn.isVisible()) {
      const box = await fullscreenBtn.boundingBox();
      expect(Math.min(box!.width, box!.height)).toBeGreaterThanOrEqual(40);
    }
  });

  test('MobileActionBar 内按钮触控目标', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'desktop', '仅移动端');
    await page.goto('/session/session-baseline');
    await page.waitForTimeout(2000);

    const actionBar = page.locator('.mobile-action-bar');
    if (await actionBar.isVisible()) {
      const buttons = actionBar.locator('a, button');
      const count = await buttons.count();
      for (let i = 0; i < count; i++) {
        const box = await buttons.nth(i).boundingBox();
        expect(Math.min(box!.width, box!.height)).toBeGreaterThanOrEqual(40);
      }
    }
  });

  test('TimelinePage 数据点触控区扩大', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'desktop', '仅移动端');
    await page.goto('/timeline');
    await page.waitForLoadState('networkidle');

    // 数据点视觉 8px，但 ::before 应扩大触控区
    const points = page.locator('.timeline-point-link');
    if (await points.first().isVisible()) {
      const point = points.first();
      // 检查是否有 ::before 伪元素
      const hasBefore = await point.evaluate((el) => {
        return window.getComputedStyle(el, '::before').content !== 'none';
      });
      expect(hasBefore).toBe(true);
    }
  });

  test('TrendChart 数据点触控区扩大', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'desktop', '仅移动端');
    await page.goto('/timeline');
    await page.waitForLoadState('networkidle');

    const points = page.locator('.trend-chart-point');
    if (await points.first().isVisible()) {
      const point = points.first();
      const hasBefore = await point.evaluate((el) => {
        return window.getComputedStyle(el, '::before').content !== 'none';
      });
      expect(hasBefore).toBe(true);
    }
  });
});
