<template>
  <main class="workspace pc-workspace">
    <ClubEditor v-if="state?.config?.club && cfg && state.club" :key="state.version+'-'+state.epoch"/>
    <t-alert v-else theme="info" message="正在读取当前二代账号的桃友会设置" />
  </main>
</template>
<script setup lang="ts">
import './studio.css'
import {state,cfg} from '../stores/studio'
import ClubEditor from '../components/ClubEditor.vue'
</script>
