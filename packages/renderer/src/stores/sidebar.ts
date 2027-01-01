import { defineStore } from 'pinia';
import { ref, computed, watch } from 'vue';
import { reportReadonlyUpdate } from '../utils/readonlyReporter';

export const useSidebarStore = defineStore('sidebar', () => {
  const collapsed = ref(false)
  const width = ref(208)
  const collapsedWidth = ref(64)
  const currentWidth = computed(() => collapsed.value ? 0 : width.value)
  const isCollapsed = computed(() => collapsed.value)
  function toggleCollapse() { setCollapsed(!collapsed.value) }
  function setCollapsed(value: boolean) {
    collapsed.value = value
    saveToStorage()
  }

  function setWidth(value: number) {
    width.value = Math.max(200, Math.min(400, value)); // 限制宽度范围
    saveToStorage();
  }

  function setCollapsedWidth(value: number) {
    collapsedWidth.value = Math.max(48, Math.min(80, value)); // 保留但不使用
    saveToStorage();
  }

  function saveToStorage() {
    try {
      const sidebarState = {
        collapsed: collapsed.value,
        width: width.value,
        collapsedWidth: collapsedWidth.value,
      };
      localStorage.setItem('sidebarState', JSON.stringify(sidebarState));
    } catch (err) {
      console.error('Failed to save sidebar state:', err);
    }
  }

  function loadFromStorage() {
    try {
      const saved = localStorage.getItem('sidebarState');
      if (saved) {
        const state = JSON.parse(saved);
        collapsed.value = state.collapsed === true
        width.value = 208
        collapsedWidth.value = state.collapsedWidth ?? 64;
      }
    } catch (err) {
      console.error('Failed to load sidebar state:', err);
    }
  }

  // 响应式调整（针对小屏幕） - 移除自动折叠逻辑
  function handleResize() {
    const screenWidth = window.innerWidth;
    
    // 移除自动折叠逻辑，保持展开状态
    // 可以根据需要调整宽度，但不折叠
    if (screenWidth <= 1024 && width.value > 200) {
      // 可以适当减小宽度，但不折叠
      setWidth(Math.max(200, Math.min(width.value, 220)));
    }
  }

  // 初始化
  loadFromStorage();
  
  // 监听窗口大小变化
  if (typeof window !== 'undefined') {
    window.addEventListener('resize', handleResize);
    handleResize(); // 初始检查
  }

  // 变更订阅：侧边栏宽度变化时统一上报
  watch(currentWidth, () => {
    try {
      reportReadonlyUpdate({ sidebar: { collapsed: collapsed.value, width: currentWidth.value } });
    } catch {}
  });

  return {
    // 状态
    collapsed,
    width,
    collapsedWidth,
    
    // 计算属性
    currentWidth,
    isCollapsed,
    
    // 动作
    toggleCollapse,
    setCollapsed,
    setWidth,
    setCollapsedWidth,
    handleResize,
  };
});
