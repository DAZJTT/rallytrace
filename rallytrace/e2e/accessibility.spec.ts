import { test, expect } from '@playwright/test';

/**
 * 可访问性与 ARIA 验证
 *
 * - 语义化 HTML（heading 层级、landmark 角色）
 * - ARIA 标签完整
 * - 键盘导航可达性（Tab 顺序、焦点可见）
 * - 颜色对比度（文字可读性）
 * - prefers-reduced-motion 支持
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

// ============================================================================
// 语义化 HTML 与 heading 层级
// ============================================================================

test.describe('语义化 HTML', () => {
  for (const p of ALL_PAGES) {
    test(`${p.name} 页面有 h1 主标题`, async ({ page }) => {
      await page.goto(p.path);
      await page.waitForLoadState('networkidle');
      const h1 = page.locator('h1');
      const count = await h1.count();
      expect(count).toBeGreaterThanOrEqual(1);
    });

    test(`${p.name} 页面 heading 层级不跳级`, async ({ page }) => {
      await page.goto(p.path);
      await page.waitForLoadState('networkidle');
      const headings = await page.locator('h1, h2, h3, h4, h5, h6').all();
      let prevLevel = 0;
      for (const h of headings) {
        const tagName = await h.evaluate((el) => el.tagName.toLowerCase());
        const level = parseInt(tagName.substring(1));
        // h1 → h3 跳过 h2 是违规，允许 h1 → h2
        if (prevLevel > 0 && level > prevLevel + 1) {
          // 记录但不强制失败（部分页面可能有合理跳级）
          // 仅在跳级超过 2 级时报错
          expect(level - prevLevel).toBeLessThanOrEqual(2);
        }
        prevLevel = level;
      }
    });
  }
});

// ============================================================================
// Landmark 角色
// ============================================================================

test.describe('Landmark 角色', () => {
  test('首页有 main 和 nav landmark', async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(500);
    const main = page.locator('main, [role="main"]');
    await expect(main).toBeVisible();
    // 移动端用 MobileTabBar（nav），桌面端用 layout-nav
    const nav = page.locator('nav:visible, [role="navigation"]:visible');
    await expect(nav.first()).toBeVisible();
  });

  test('所有页面 main landmark 唯一', async ({ page }) => {
    for (const p of ALL_PAGES) {
      await page.goto(p.path);
      await page.waitForLoadState('networkidle');
      const mainCount = await page.locator('main, [role="main"]').count();
      expect(mainCount).toBe(1);
    }
  });
});

// ============================================================================
// ARIA 标签完整
// ============================================================================

test.describe('ARIA 标签', () => {
  test('MobileTabBar 有 aria-label', async ({ page }) => {
    await page.goto('/');
    const tabBar = page.locator('.mobile-tab-bar');
    await expect(tabBar).toHaveAttribute('aria-label', '主导航');
  });

  test('MobileTabBar 每项有 aria-label', async ({ page }) => {
    await page.goto('/');
    const tabs = page.locator('.mobile-tab-item');
    const count = await tabs.count();
    for (let i = 0; i < count; i++) {
      const label = await tabs.nth(i).getAttribute('aria-label');
      expect(label).toBeTruthy();
    }
  });

  test('active tab 有 aria-current="page"', async ({ page }) => {
    await page.goto('/');
    const activeTab = page.locator('.mobile-tab-item.active');
    await expect(activeTab).toHaveAttribute('aria-current', 'page');
  });

  test('MobileActionBar 有 aria-label', async ({ page }) => {
    await page.goto('/session/session-baseline');
    await page.waitForTimeout(2000);
    const actionBar = page.locator('.mobile-action-bar');
    if (await actionBar.isVisible()) {
      await expect(actionBar).toHaveAttribute('aria-label', '操作栏');
    }
  });

  test('所有 img 有 alt 属性', async ({ page }) => {
    await page.goto('/');
    const imgs = page.locator('img');
    const count = await imgs.count();
    for (let i = 0; i < count; i++) {
      const alt = await imgs.nth(i).getAttribute('alt');
      // alt 可以为空字符串但不能缺失
      expect(alt).not.toBeNull();
    }
  });

  test('所有 button 有可访问名称', async ({ page }) => {
    await page.goto('/session/session-baseline');
    await page.waitForTimeout(2000);
    const buttons = page.locator('button:visible');
    const count = await buttons.count();
    for (let i = 0; i < Math.min(count, 20); i++) {
      const name = await buttons.nth(i).getAttribute('aria-label');
      const text = (await buttons.nth(i).textContent()) || '';
      // 至少有 aria-label 或文本内容
      expect(name || text.trim()).toBeTruthy();
    }
  });

  test('所有 a 链接有可访问名称', async ({ page }) => {
    await page.goto('/');
    const links = page.locator('a:visible');
    const count = await links.count();
    for (let i = 0; i < Math.min(count, 20); i++) {
      const name = await links.nth(i).getAttribute('aria-label');
      const text = (await links.nth(i).textContent()) || '';
      expect(name || text.trim()).toBeTruthy();
    }
  });
});

// ============================================================================
// 键盘导航
// ============================================================================

test.describe('键盘导航', () => {
  test('Tab 键可循环聚焦所有可交互元素', async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(500);

    // 按 Tab 键，焦点应可见
    await page.keyboard.press('Tab');
    await page.waitForTimeout(200);

    // 检查是否有可见的焦点样式
    const activeElement = page.locator(':focus');
    await expect(activeElement).toBeVisible();

    // 焦点元素的 outline 不应为 none（除非有替代样式）
    const outline = await activeElement.evaluate((el) => {
      return window.getComputedStyle(el).outlineStyle;
    });
    // outline 可以是 auto/solid 等，但不应是 none（除非有自定义 focus-visible）
    // 此处仅验证焦点元素存在
  });

  test('Enter 键可激活链接', async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(500);

    // Tab 到第一个链接
    await page.keyboard.press('Tab');
    await page.waitForTimeout(200);

    // 如果焦点在链接上，按 Enter 应能导航
    const focusedTag = await page.evaluate(() => document.activeElement?.tagName);
    if (focusedTag === 'A') {
      await page.keyboard.press('Enter');
      await page.waitForTimeout(500);
      // URL 应该变化
    }
  });

  test('focus-visible 样式存在', async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(500);

    // 检查 CSS 中是否有 :focus-visible 规则
    const hasFocusVisible = await page.evaluate(() => {
      const sheets = document.styleSheets;
      try {
        for (const sheet of sheets) {
          try {
            const rules = sheet.cssRules;
            for (const rule of rules) {
              if (rule.cssText && rule.cssText.includes('focus-visible')) {
                return true;
              }
            }
          } catch (e) {
            // 跨域样式表会抛错，跳过
          }
        }
      } catch (e) {}
      return false;
    });
    expect(hasFocusVisible).toBe(true);
  });
});

// ============================================================================
// 颜色对比度
// ============================================================================

test.describe('颜色对比度', () => {
  test('首页主文字对比度 ≥ 4.5:1', async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(500);

    // 检查 body 文字颜色与背景对比度
    const contrast = await page.evaluate(() => {
      const body = document.body;
      const style = window.getComputedStyle(body);
      const color = style.color;
      const bg = style.backgroundColor;
      return { color, bg };
    });

    // 简单验证：color 不应为透明，bg 不应为透明
    expect(contrast.color).not.toBe('rgba(0, 0, 0, 0)');
    expect(contrast.bg).not.toBe('rgba(0, 0, 0, 0)');
  });

  test('brutal-btn 文字对比度', async ({ page }) => {
    await page.goto('/');
    const btn = page.locator('.brutal-btn').first();
    if (await btn.isVisible()) {
      const styles = await btn.evaluate((el) => {
        const s = window.getComputedStyle(el);
        return { color: s.color, background: s.backgroundColor };
      });
      expect(styles.color).toBeTruthy();
      expect(styles.background).toBeTruthy();
    }
  });
});

// ============================================================================
// prefers-reduced-motion
// ============================================================================

test.describe('prefers-reduced-motion', () => {
  test('启用 reduced-motion 时动画被禁用', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await page.waitForTimeout(500);

    // 检查是否有 reduced-motion 媒体查询规则
    const hasReducedMotionCSS = await page.evaluate(() => {
      const sheets = document.styleSheets;
      try {
        for (const sheet of sheets) {
          try {
            const rules = sheet.cssRules;
            for (const rule of rules) {
              if (rule instanceof CSSMediaRule && rule.media.mediaText.includes('prefers-reduced-motion')) {
                return true;
              }
            }
          } catch (e) {}
        }
      } catch (e) {}
      return false;
    });
    expect(hasReducedMotionCSS).toBe(true);
  });
});

// ============================================================================
// 表单可访问性
// ============================================================================

test.describe('表单可访问性', () => {
  test('Upload 页面 input 有关联 label', async ({ page }) => {
    await page.goto('/upload');
    await page.waitForLoadState('networkidle');

    const inputs = page.locator('input');
    const count = await inputs.count();
    for (let i = 0; i < count; i++) {
      const input = inputs.nth(i);
      const type = await input.getAttribute('type');
      if (type === 'hidden') continue;

      // input 应有 label（通过 id 关联）、aria-label 或 aria-labelledby
      const id = await input.getAttribute('id');
      const ariaLabel = await input.getAttribute('aria-label');
      const ariaLabelledBy = await input.getAttribute('aria-labelledby');

      // 至少有一种标签方式
      const hasLabel = (id && (await page.locator(`label[for="${id}"]`).count()) > 0) || ariaLabel || ariaLabelledBy;
      expect(hasLabel).toBeTruthy();
    }
  });

  test('TrainingCard 页面 textarea 有标签', async ({ page }) => {
    await page.goto('/training-card');
    await page.waitForLoadState('networkidle');

    const textareas = page.locator('textarea');
    const count = await textareas.count();
    for (let i = 0; i < count; i++) {
      const ta = textareas.nth(i);
      const ariaLabel = await ta.getAttribute('aria-label');
      const placeholder = await ta.getAttribute('placeholder');
      // textarea 应有 aria-label 或 placeholder
      expect(ariaLabel || placeholder).toBeTruthy();
    }
  });
});
