<template>
  <div
    id="app"
    :class="{ 'studio-eco':pilot.pace==='eco', 'theme-light': uiStore.theme === 'light', 'theme-dark': uiStore.theme === 'dark' }"
  >
    <LayoutShell />
  </div>
</template>

<script setup lang="ts">
import {pilot} from './stores/pilot'
import LayoutShell from './layouts/LayoutShell.vue';
import { useUiStore } from './stores/ui';

import { useStudio } from './stores/studio'
const uiStore = useUiStore();
useStudio()
// 保持空脚本，仅负责布局与主题
</script>

<style>
.studio-eco *:not(.t-loading__gradient-conic) { transition-duration:0s !important; scroll-behavior:auto !important; backdrop-filter:none !important }
.studio-eco .studio-preview *, .studio-eco .room-icon {animation:none!important}
/* 全局样式重置 */
* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

html, body {
  height: 100%;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
  overflow: hidden;
}

#app {
  height: 100vh;
  width: 100vw;
  overflow: hidden;
}

/* 滚动条样式 */
::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}

::-webkit-scrollbar-track {
  background: var(--td-bg-color-component);
}

::-webkit-scrollbar-thumb {
  background: var(--td-bg-color-component-hover);
  border-radius: 3px;
}

::-webkit-scrollbar-thumb:hover {
  background: var(--td-bg-color-component-active);
}

/* 确保 TDesign 主题变量可用 - 浅色主题（默认） */
:root,
.theme-light {
  --td-brand-color: #0052d9;
  --td-brand-color-1: #f2f6ff;
  --td-brand-color-3: #b3d1ff;
  --td-success-color: #00a870;
  --td-success-color-1: #e8f8f2;
  --td-success-color-3: #7fd9b8;
  --td-warning-color: #ed7b2f;
  --td-warning-color-1: #fef0e6;
  --td-warning-color-3: #f6c397;
  --td-error-color: #d54941;
  --td-error-color-1: #ffeee6;
  --td-error-color-3: #f0a9a4;
  --td-text-color-primary: #000000;
  --td-text-color-secondary: #666666;
  --td-text-color-placeholder: #bbbbbb;
  --td-bg-color-page: #f5f5f5;
  --td-bg-color-container: #ffffff;
  --td-bg-color-container-hover: #f8f8f8;
  --td-bg-color-component: #f0f0f0;
  --td-bg-color-component-hover: #e6e6e6;
  --td-bg-color-component-active: #d9d9d9;
  --td-border-color: #e6e6e6;
  --td-border-level-1-color: #e6e6e6;
  --td-shadow-3: 0 6px 30px 5px rgba(0, 0, 0, 0.12);
}

/* 暗色主题 */
.theme-dark {
  --td-brand-color: #4582e6;
  --td-brand-color-1: #1a2332;
  --td-brand-color-3: #2d4a7a;
  --td-success-color: #00a870;
  --td-success-color-1: #0d2818;
  --td-success-color-3: #1f5438;
  --td-warning-color: #ed7b2f;
  --td-warning-color-1: #2e1f0d;
  --td-warning-color-3: #5c3e1f;
  --td-error-color: #d54941;
  --td-error-color-1: #2a1616;
  --td-error-color-3: #542c2c;
  --td-text-color-primary: #ffffff;
  --td-text-color-secondary: #cccccc;
  --td-text-color-placeholder: #888888;
  --td-bg-color-page: #1a1a1a;
  --td-bg-color-container: #2d2d2d;
  --td-bg-color-container-hover: #3a3a3a;
  --td-bg-color-component: #404040;
  --td-bg-color-component-hover: #4d4d4d;
  --td-bg-color-component-active: #5a5a5a;
  --td-border-color: #404040;
  --td-border-level-1-color: #404040;
  --td-shadow-3: 0 6px 30px 5px rgba(0, 0, 0, 0.3);
}

/* Help content and teleported assistant dialogs share readable dark shortcuts. */
html[data-theme="dark"] :is(.home-page,.pilot-entry,.pilot,.rescue,.api-docs,.license-panel){
  --td-brand-color:#9fc4ff;
  --td-brand-color-light:#20385e;
  --td-brand-color-active:#c5deff;
  --td-brand-color-focus:#628cd1;
  --td-success-color-7:#68e5b1;
  --td-warning-color-7:#ffbf78;
  --td-bg-color-secondarycontainer:#454956;
  --td-bg-color-specialcomponent:#313540;
  --td-border-level-2-color:#6b7280;
}
html[data-theme="dark"] :is(.home-page,.pilot,.rescue,.api-docs) .t-button--variant-base.t-button--theme-primary{
  --td-brand-color:#2c5fcf;
  --td-brand-color-hover:#356bd5;
  --td-brand-color-active:#214da8;
  --td-brand-color-disabled:#3b506f;
  color:#fff;
}
html[data-theme="dark"] :is(.home-page,.pilot,.rescue,.api-docs) .t-button--variant-outline:not(.t-is-disabled){
  background:var(--td-bg-color-container);
  color:var(--td-text-color-primary);
}
html[data-theme="dark"] :is(.home-page,.pilot,.rescue,.api-docs) .t-button--variant-outline:not(.t-is-disabled):hover{
  background:var(--td-bg-color-container-hover);
}
html[data-theme="dark"] .pilot .t-switch.t-is-checked{background:#3062c9}
html[data-theme="dark"] .rescue .badge.idle{color:#e6e9ef}
/* 全局t-card无边框样式 */
.t-card {
  border: none !important;
}

/* 确保t-card的头部和内容区域样式正确 */
.t-card .t-card__header {
  border-bottom: 1px solid var(--td-border-color);
}

.t-card .t-card__body {
  padding: 16px;
}
</style>
