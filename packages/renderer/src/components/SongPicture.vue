<template>
 <svg viewBox="0 0 88 76" aria-hidden="true" class="song-picture">
  <g v-if="kind==='mic'">
   <circle cx="43" cy="38" r="33" fill="#ede5ff"/>
   <path d="M16 49 11 54m2-27h8M62 9l-3 6m12 23 6 3" stroke="#a287ea" stroke-width="3" stroke-linecap="round"/>
   <rect x="31" y="10" width="24" height="38" rx="12" fill="#7953d3"/>
   <g stroke="#e6d7ff" stroke-linecap="round" stroke-width="3"><path d="M31 23h7m-7 7h7m10-7h7m-7 7h7"/></g>
   <path d="M24 36a19 19 0 0 0 38 0M43 56v9M33 65h20" fill="none" stroke="#462581" stroke-width="4.5" stroke-linecap="round"/>
   <path d="M64 22q6 0 7-8 0 7 7 8-6 0-7 8-1-8-7-8" fill="#fa987c"/>
  </g>
  <g v-else-if="kind==='disc'">
   <circle cx="43" cy="38" r="33" fill="#dceeff"/>
   <circle cx="41" cy="38" r="26" fill="#234990"/>
   <g fill="none" stroke="#75a8ff" stroke-width="2.5" stroke-linecap="round"><path d="M20 38a21 21 0 0 1 21-21M26 38a15 15 0 0 1 15-15m15 15a15 15 0 0 1-15 15m21-15a21 21 0 0 1-21 21"/></g>
   <circle cx="41" cy="38" r="10" fill="#62e0c6"/><circle cx="41" cy="38" r="3" fill="white"/>
   <g transform="rotate(-10 69 20)" fill="#4279ed"><ellipse cx="66" cy="25" rx="6.5" ry="5"/><path d="M69 25V9l12-3v7l-9 2v10z"/></g>
   <path d="M6 50q6 0 7-8 1 8 7 8-6 0-7 8-1-8-7-8" fill="#ffab54"/>
  </g>
  <g v-else-if="kind==='folder'">
   <circle cx="43" cy="38" r="34" fill="#dff6f4"/>
   <path d="M10 24q0-6 6-6h16l8 7h29q5 0 5 5v28H10Z" fill="#156b82"/>
   <rect x="21" y="17" width="44" height="29" rx="4" fill="#85d8d4" transform="rotate(-12 43 31)"/>
   <rect x="27" y="18" width="42" height="30" rx="4" fill="white" transform="rotate(6 48 33)"/>
   <path d="M11 59 16 35q1-4 6-4h51q6 0 5 5l-6 25q-1 4-6 4H16q-6 0-5-6" fill="#119a94"/>
   <path d="M39 53V41l15-3v12M39 45l15-3" fill="none" stroke="white" stroke-width="3" stroke-linejoin="round"/>
   <g fill="white"><ellipse cx="36" cy="54" rx="4.5" ry="3.5"/><ellipse cx="51" cy="51" rx="4.5" ry="3.5"/></g>
   <path d="M67 13q6 0 7-8 1 8 7 8-6 0-7 8-1-8-7-8" fill="#e79b35"/>
  </g>
  <g v-else>
   <circle cx="44" cy="38" r="33" fill="#e6efff"/>
   <path d="M23 13h42q9 0 9 9v24q0 9-9 9H43L27 66V55h-4q-9 0-9-9V22q0-9 9-9" fill="#4279ed"/>
   <path d="M27 34v2m9-10v18m8-22v26m8-20v14m9-10v6" stroke="white" stroke-width="4" stroke-linecap="round"/>
   <circle cx="69" cy="53" r="12" fill="#05a786"/><path d="m63 53 4 4 8-8" fill="none" stroke="white" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
 </svg>
</template>
<script setup lang="ts">
defineProps<{kind:'mic'|'disc'|'folder'|'chat'}>()
</script>
<style scoped>
.song-picture{width:70px;height:auto;flex:none;display:block}
</style>
