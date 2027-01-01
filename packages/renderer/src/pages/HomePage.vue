<template>
  <div class="home-page">
    <div class="home-grid">
      <div class="home-column">
        <HomeCardWelcome />
        <HomeCardRole />
      </div>
      <div class="home-column home-tools">
        <HomeCardAccount />
        <HomeCardDocs />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted } from 'vue';
import { useHomeStore } from '../stores/home';
import HomeCardWelcome from '../components/home/HomeCardWelcome.vue';
import HomeCardAccount from '../components/home/HomeCardAccount.vue';
import HomeCardRole from '../components/home/HomeCardRole.vue';
import HomeCardDocs from '../components/home/HomeCardDocs.vue';

const home = useHomeStore();

onMounted(async () => {
  await home.initialize();
});
</script>

<style scoped>
.home-page {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  height: 100%;
  overflow-y: auto;
  min-height: 0;
  container-type: inline-size;
}

.home-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-items:start;
  gap: 12px;
  min-height: 0;
}
.home-column { display:grid;align-content:start;gap:14px;min-width:0 }
.home-tools {gap:14px}
.home-page{background:var(--td-bg-color-page)}
.home-column :deep(.grid-cell .t-card){border:1px solid var(--td-border-level-1-color);border-radius:12px}
.home-grid :deep(.grid-cell .profile-header){margin-bottom:14px}
.home-grid :deep(.grid-cell .user-profile){padding:6px 0 0}
.home-grid :deep(.grid-cell .account-body){padding:0}
.home-grid :deep(.grid-cell .login-section){padding:13px 0 12px}
.home-grid :deep(.grid-cell .profile-info){min-width:0}
.home-grid :deep(.grid-cell .user-nickname){overflow:hidden;text-overflow:ellipsis;white-space:nowrap}

/* 使网格中的每个卡片在子组件内也保持等高 */
.home-grid :deep(.grid-cell) {
  min-width: 0;
}

.home-grid :deep(.grid-cell .t-card) {
  height: 100%;
  display: flex;
  flex-direction: column;
}

.home-grid :deep(.grid-cell .t-card .t-card__body) {
  flex: 1;
  display: flex;
  flex-direction: column;
}

/* 响应式设计 - 1024x768优化 */
@media (max-width: 1024px) {
  .home-page {
    padding: 12px;
    gap: 12px;
  }
  .home-grid {
    gap: 8px;
  }
}
.home-grid :deep(.t-card__body){padding:12px 18px 16px}
.home-grid :deep(.t-card__header){padding:14px 18px 0}
.home-grid :deep(.t-card__footer){padding:0 18px 12px}
@container(max-width:690px){
 .home-grid{grid-template-columns:minmax(0,1fr);grid-template-rows:auto}
}
</style>
