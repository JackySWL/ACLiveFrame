<template>
 <main class="rescue-page">
  <RescueCenter/>
 </main>
</template>
<script setup lang="ts">
import RescueCenter from '../components/RescueCenter.vue'
</script>
<style scoped>
.rescue-page{height:100%;min-width:0;padding:20px;overflow:auto;container-type:inline-size;background:var(--td-bg-color-page)}
.rescue-page>:deep(.rescue){max-width:1200px;margin:0 auto}
</style>
