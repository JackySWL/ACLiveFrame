<template>
  <div class="grid-cell">
    <t-card hover-shadow title="文档">
      <div v-if="home.loading.D"><t-skeleton :row-col="[[{ width: '100%' }],[{ width: '100%' }],[{ width: '100%' }]]" /></div>
      <div v-else-if="home.error.D">
        <t-alert theme="error" :message="home.error.D" closeBtn @close="home.retryCard('D')"></t-alert>
        <div class="empty-state">
          暂无内容
          <t-button size="small" variant="outline" @click="home.retryCard('D')">重试</t-button>
        </div>
      </div>
      <div v-else>
        <div v-if="home.docs.length === 0" class="empty-state">
          暂无文档项
          <t-link theme="primary" @click.prevent="router.push('/system/develop')">查看文档</t-link>
        </div>
        <div v-else class="docs-list">
          <button type="button" v-for="d in home.docs" :key="d.link" class="docs-item" :data-doc-link="d.link.split('=')[1]" @click="router.push(d.link)">
            <span class="docs-art" aria-hidden="true">
              <HelpPicture v-if="!d.link.endsWith('interfaces')" :kind="d.link.endsWith('start')?'trial':'repair'"/>
              <t-icon v-else name="code" size="21px"/>
            </span>
            <span class="docs-text"><span class="docs-title">{{ d.title }}</span>
            <span class="docs-desc">{{ d.desc }}</span></span>
            <t-icon name="chevron-right" size="17px"/>
          </button>
        </div>
      </div>
      <template #footer>
        <button type="button" class="help-cta" data-home-rescue @click="router.push('/system/rescue')">
          <HelpPicture kind="log"/>
          <span><strong>故障自救</strong><small>检查连接，导出故障日志</small></span>
          <t-icon name="chevron-right" size="17px"/>
        </button>
      </template>
    </t-card>
  </div>
</template>

<script setup lang="ts">
import HelpPicture from '../help/HelpPicture.vue'
import { useHomeStore } from '../../stores/home';
import { useRouter } from 'vue-router';

const home = useHomeStore();

const router = useRouter();
</script>

<style scoped>
.docs-list { display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px }
.docs-item { background:transparent;color:inherit;font:inherit;display:flex;flex-direction:column;gap:5px;position:relative;align-items:stretch;text-align:left;min-width:0;cursor:pointer;border:1px solid var(--td-border-level-1-color);border-radius:10px;padding:9px }
.docs-item>.t-icon{position:absolute;right:10px;bottom:11px;color:var(--td-brand-color)}
.docs-item .docs-art{display:grid;place-items:center;min-height:35px;border-radius:8px;color:var(--td-brand-color);background:var(--td-brand-color-light)}
.docs-item .picture{border-radius:7px}
.docs-item .docs-text{display:grid;gap:1px;margin:2px}
.docs-item[data-doc-link="interfaces"]{grid-column:1/-1;display:grid;align-items:center;grid-template-columns:40px 1fr;gap:9px}
.docs-item[data-doc-link="interfaces"]>.t-icon{bottom:auto;top:calc(50% - 8px)}
.docs-item:focus-visible{outline:2px solid var(--td-brand-color)}
.docs-item:hover{background:var(--td-bg-color-container-hover);border-color:var(--td-brand-color-focus)}
.docs-title{font-weight:600;color:var(--td-text-color-primary)}
.docs-desc{font-size:12px;color:var(--td-text-color-secondary);padding-right:13px;line-height:1.5}
.help-cta{display:grid;gap:10px;grid-template-columns:30% 1fr 18px;text-align:left;align-items:center;background:var(--td-bg-color-page);border:1px solid transparent;font:inherit;color:var(--td-text-color-primary);width:100%;padding:9px;border-radius:10px;cursor:pointer}
.help-cta .picture{max-width:105px}
.help-cta small{display:block;color:var(--td-text-color-secondary);font-size:12px;line-height:1.55}
.help-cta:hover,.help-cta:focus-visible{border-color:var(--td-brand-color-focus);background:var(--td-brand-color-light)}
.help-cta .t-icon{color:var(--td-brand-color)}
.empty-state { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 12px; color: var(--td-text-color-secondary); }
</style>
