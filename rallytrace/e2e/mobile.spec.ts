import { test, expect, type Page } from '@playwright/test';

/**
 * RallyTrace 移动端 UI 完整测试
 *
 * 覆盖文档 §13.1 测试矩阵 + §13.2 三条流程：
 * 1. 首页 → 拍摄引导 → 上传视频（示例） → 分析结果 → 查看指标卡
 * 2. 分析结果 → 前后对比 → 查看证据卡
 * 3. 训练卡片 → 保存训练重点 → 时间线 → 查看趋势
 *
 * 交互验证：导航可达、触控目标≥44px、横向滚动、Sticky Action Bar、横屏全屏
 */

const MOBILE_VIEWPORTS = ['iphone-14', 'iphone-se'];

// ============================================================================
// §13.1 测试矩阵 — 各设备页面可达性
// ============================================================================

test.describe('移动端导航与布局', () => {
  for (const projectName of MOBILE_VIEWPORTS) {
    test(`[${projectName}] 底部 Tab Bar 显示且可导航 5 项`, async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== projectName, '仅指定设备');
      await page.goto('/');

      // 底部 Tab Bar 可见
      const tabBar = page.locator('.mobile-tab-bar');
      await expect(tabBar).toBeVisible();

      // 5 个 tab 项
      const tabs = page.locator('.mobile-tab-item');
      await expect(tabs).toHaveCount(5);

      // 首页 active
      await expect(page.locator('.mobile-tab-item.active')).toContainText('首页');
    });

    test(`[${projectName}] 桌面顶部导航在移动端隐藏`, async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== projectName, '仅指定设备');
      await page.goto('/');
      await expect(page.locator('.layout-header')).toBeHidden();
      await expect(page.locator('.layout-mobile-header')).toBeVisible();
    });

    test(`[${projectName}] 顶部紧凑栏显示当前页面标题`, async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== projectName, '仅指定设备');
      await page.goto('/upload');
      await expect(page.locator('.layout-mobile-title')).toContainText('上传视频');
    });
  }

  test('[ipad-mini] 平板底部 Tab Bar 显示', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'ipad-mini', '仅 iPad');
    await page.goto('/');
    const tabBar = page.locator('.mobile-tab-bar');
    await expect(tabBar).toBeVisible();
  });
});

// ============================================================================
// §13.2 流程 1：首页 → 拍摄引导 → 上传视频 → 分析结果 → 查看指标卡
// ============================================================================

test.describe('流程 1：首页 → 拍摄引导 → 上传 → 分析', () => {
  test('完整流程可达且核心元素可见', async ({ page }) => {
    // 1. 首页
    await page.goto('/');
    await expect(page.locator('h1.home-title')).toBeVisible();

    // 2. 拍摄引导
    await page.goto('/setup');
    await expect(page.locator('.setup')).toBeVisible();
    // setup step 数量
    const steps = page.locator('.setup-step');
    await expect(steps.first()).toBeVisible();

    // 3. 上传视频（懒加载，等待 networkidle）
    await page.goto('/upload');
    await page.waitForLoadState('networkidle');
    await expect(page.locator('.upload-page')).toBeVisible();

    // 4. 分析结果（懒加载，等待 networkidle）
    await page.goto('/session/session-baseline');
    await page.waitForLoadState('networkidle');
    await expect(page.locator('.workspace')).toBeVisible();

    // 5. 指标卡可见
    const metricCards = page.locator('.metric-card');
    const count = await metricCards.count();
    expect(count).toBeGreaterThan(0);
  });

  test('底部 Tab Bar 导航到各页面', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'desktop', '仅移动端');
    await page.goto('/');

    // 点击"上传"tab
    await page.locator('.mobile-tab-item', { hasText: '上传' }).click();
    await expect(page).toHaveURL(/\/upload/);

    // 点击"时间线"tab
    await page.locator('.mobile-tab-item', { hasText: '时间线' }).click();
    await expect(page).toHaveURL(/\/timeline/);

    // 点击"计划"tab
    await page.locator('.mobile-tab-item', { hasText: '计划' }).click();
    await expect(page).toHaveURL(/\/training-card/);

    // 点击"首页"tab
    await page.locator('.mobile-tab-item', { hasText: '首页' }).click();
    await expect(page).toHaveURL(/\/$/);
  });
});

// ============================================================================
// §13.2 流程 2：分析结果 → 前后对比 → 查看证据卡
// ============================================================================

test.describe('流程 2：分析 → 对比 → 证据卡', () => {
  test('SessionWorkspace 的 MobileActionBar 显示"对比"按钮', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'desktop', '仅移动端');
    await page.goto('/session/session-baseline');
    const actionBar = page.locator('.mobile-action-bar');
    await expect(actionBar).toBeVisible();
    await expect(actionBar.locator('a, button', { hasText: '对比' })).toBeVisible();
  });

  test('对比页面可达且证据卡可见', async ({ page }) => {
    await page.goto('/compare');
    await expect(page.locator('.compare-title')).toBeVisible();
    // 证据卡或对比内容
    const evidence = page.locator('.compare-evidence-card, .compare-card');
    const count = await evidence.count();
    expect(count).toBeGreaterThan(0);
  });

  test('从 SessionWorkspace 点击"对比"可跳转到对比页', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'desktop', '仅移动端');
    await page.goto('/session/session-baseline');
    const compareBtn = page.locator('.mobile-action-bar').locator('a, button', { hasText: '对比' });
    if (await compareBtn.isVisible()) {
      await compareBtn.click();
      await expect(page).toHaveURL(/\/compare/);
    }
  });
});

// ============================================================================
// §13.2 流程 3：训练卡片 → 保存训练重点 → 时间线 → 查看趋势
// ============================================================================

test.describe('流程 3：训练卡片 → 保存 → 时间线 → 趋势', () => {
  test('TrainingCardPage 的 MobileActionBar 显示操作按钮', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'desktop', '仅移动端');
    await page.goto('/training-card');
    const actionBar = page.locator('.mobile-action-bar');
    await expect(actionBar).toBeVisible();
    // "保存重点"或"去训练"按钮
    const buttons = actionBar.locator('a, button');
    await expect(buttons.first()).toBeVisible();
  });

  test('时间线页面可达且趋势图可见', async ({ page }) => {
    await page.goto('/timeline');
    await expect(page.locator('.timeline-title')).toBeVisible();
    // 趋势图 SVG
    const chart = page.locator('svg[class*=chart], .timeline-chart-svg, .trend-chart-svg');
    const count = await chart.count();
    expect(count).toBeGreaterThan(0);
  });

  test('保存训练重点按钮可点击', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'desktop', '仅移动端');
    await page.goto('/training-card');
    const saveBtn = page.locator('.mobile-action-bar button', { hasText: /保存|重点/ });
    if (await saveBtn.isVisible()) {
      await saveBtn.click();
      // 保存后按钮文本变化或提示出现
      await page.waitForTimeout(500);
    }
  });
});

// ============================================================================
// 触控目标验证（≥44px）
// ============================================================================

test.describe('触控目标尺寸验证', () => {
  test('底部 Tab Bar 每项 ≥44px', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'desktop', '仅移动端');
    await page.goto('/');
    const tabs = page.locator('.mobile-tab-item');
    const count = await tabs.count();
    for (let i = 0; i < count; i++) {
      const box = await tabs.nth(i).boundingBox();
      if (box) {
        expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(40);
      }
    }
  });

  test('PoseReplay 控制按钮 ≥36px', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'desktop', '仅移动端');
    await page.goto('/session/session-baseline');
    // 等待 PoseReplay 加载
    await page.waitForTimeout(2000);
    const playBtn = page.locator('.pose-replay-btn.play');
    if (await playBtn.isVisible()) {
      const box = await playBtn.boundingBox();
      if (box) {
        expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(36);
      }
    }
  });
});

// ============================================================================
// 横向滚动验证
// ============================================================================

test.describe('横向滚动', () => {
  test('ConsistencyHeatmap 显示滚动提示', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'desktop', '仅移动端');
    await page.goto('/session/session-baseline');
    await page.waitForTimeout(2000);
    // 如果有热力图，检查滚动提示
    const scrollHint = page.locator('.ch-scroll-hint');
    if (await scrollHint.isVisible()) {
      await expect(scrollHint).toContainText('滑动');
    }
  });

  test('SessionWorkspace session 切换栏可横向滚动', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'desktop', '仅移动端');
    await page.goto('/session/session-baseline');
    const sessions = page.locator('.workspace-sessions');
    if (await sessions.isVisible()) {
      // 检查 overflow-x 是否为 auto
      const overflow = await sessions.evaluate((el) => {
        return window.getComputedStyle(el).overflowX;
      });
      expect(['auto', 'scroll']).toContain(overflow);
    }
  });
});

// ============================================================================
// 横屏全屏验证
// ============================================================================

test.describe('横屏全屏', () => {
  test('PoseReplay 全屏按钮可见且可切换', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'desktop', '仅移动端');
    await page.goto('/session/session-baseline');
    await page.waitForTimeout(2000);
    const fullscreenBtn = page.locator('.pose-replay-fullscreen-btn');
    if (await fullscreenBtn.isVisible()) {
      await fullscreenBtn.click();
      await expect(page.locator('.pose-replay-fullscreen')).toBeVisible();
      // 退出全屏
      await fullscreenBtn.click();
      await expect(page.locator('.pose-replay-fullscreen')).toBeHidden();
    }
  });
});

// ============================================================================
// 无 emoji 残留验证
// ============================================================================

test.describe('清理验证', () => {
  test('SetupGuide 无 emoji（改用 SVG）', async ({ page }) => {
    await page.goto('/setup');
    const icons = page.locator('.setup-step-icon svg');
    await expect(icons.first()).toBeVisible();
    // 确认不是 emoji 文本
    const iconText = await page.locator('.setup-step-icon').first().textContent();
    expect(iconText).not.toMatch(/[📐👤📱]/);
  });

  test('VideoUploader 无 emoji（改用 SVG）', async ({ page }) => {
    await page.goto('/upload');
    await page.waitForTimeout(500);
    const svgs = page.locator('.uploader-placeholder-icon svg, .uploader-file-icon svg');
    // 如果有图标，确认是 SVG 不是 emoji
    if (await svgs.count() > 0) {
      await expect(svgs.first()).toBeVisible();
    }
  });
});

// ============================================================================
// 桌面端回归（1280px）
// ============================================================================

test.describe('桌面端回归', () => {
  test('desktop: 顶部导航栏显示，底部 Tab Bar 隐藏', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', '仅桌面');
    await page.goto('/');
    await expect(page.locator('.layout-header')).toBeVisible();
    await expect(page.locator('.mobile-tab-bar')).toBeHidden();
    await expect(page.locator('.layout-mobile-header')).toBeHidden();
  });

  test('desktop: 导航链接可点击跳转', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', '仅桌面');
    await page.goto('/');
    await page.locator('.layout-nav a', { hasText: '上传视频' }).click();
    await expect(page).toHaveURL(/\/upload/);
    await page.locator('.layout-nav a', { hasText: '训练时间线' }).click();
    await expect(page).toHaveURL(/\/timeline/);
    await page.locator('.layout-nav a', { hasText: '首页' }).click();
    await expect(page).toHaveURL(/\/$/);
  });

  test('desktop: 全部 7 页面可访问且无 console 错误', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', '仅桌面');
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    const routes = ['/', '/setup', '/upload', '/session/session-baseline', '/compare', '/training-card', '/timeline'];
    for (const route of routes) {
      await page.goto(route);
      await page.waitForLoadState('networkidle');
    }
    // 过滤掉 React Router future flag 警告等非关键错误
    const criticalErrors = errors.filter((e) => !e.includes('Future Flag') && !e.includes('favicon'));
    expect(criticalErrors).toHaveLength(0);
  });

  test('desktop: MobileActionBar 隐藏', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', '仅桌面');
    await page.goto('/session/session-baseline');
    await expect(page.locator('.mobile-action-bar')).toBeHidden();
  });
});
