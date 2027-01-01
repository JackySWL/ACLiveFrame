<!-- eslint-disable vue/no-v-model-argument -->
<template>
  <div class="live-create-page">
    <!-- 权限验证状态 -->
    <div v-if="permissionLoading" class="permission-check">
      <t-loading />
      <span>正在检测开播权限...</span>
    </div>

    <!-- 无权限提示 -->
    <div v-else-if="!hasPermission" class="permission-denied">
      <t-icon name="error-circle" size="48px" />
      <h3>无开播权限</h3>
      <p>您当前没有开播权限，请联系管理员或完成相关认证</p>
      <t-button theme="primary" @click="goBack">返回</t-button>
    </div>

    <!-- 主要内容区域 -->
    <div v-else class="create-content">
      <div class="page-header">
        <h2>创建直播</h2>
        <div class="flow-tabs"><button v-for="x in choices" :key="x.id" :aria-pressed="x.id===pilot.flow" :disabled="quickBusy||waitingForObs||startLiveLoading" @click="pilot.flow=x.id">{{x.title}}</button></div>
      </div>

      <!-- 单页布局：左侧基本信息，右侧推流设置 -->
      <div class="single-page-layout">
        <!-- 左侧：基本信息 -->
        <div class="left-panel">
          <t-card title="基本信息" class="basic-info-card">
            <t-form ref="basicFormRef" :data="basicForm" :rules="basicRules" layout="vertical" label-width="0">
              <!-- 直播标题 -->
              <div class="form-section">
                <h4 class="section-title">直播标题</h4>
                <t-form-item name="title">
                  <t-input
                    v-model="basicForm.title"
                    placeholder="请输入直播标题"
                    :maxlength="50"
                    show-limit-number
                    aria-label="直播标题输入框"
                  />
                </t-form-item>
              </div>

              <!-- 直播分类 -->
              <div class="form-section">
                <h4 class="section-title">直播分类</h4>
                <t-form-item name="category">
                  <t-cascader
                    v-model:value="basicForm.category"
                    :options="cascaderOptions"
                    value-type="full"
                    placeholder="请选择直播分类"
                    :loading="categoriesLoading"
                    filterable
                    clearable
                    aria-label="直播分类选择器"

                  />
                </t-form-item>
              </div>

              <!-- 封面图片 -->
              <div class="form-section">
                <h4 class="section-title">封面图片</h4>
                <t-form-item name="cover">
                  <div class="cover-upload-section">
<CoverCropper v-model="basicForm.cover" />
                </div>
              </t-form-item>
            </div>

              <!-- 直播模式 -->
              <div class="form-section">
                <h4 class="section-title">直播模式</h4>
                <t-form-item name="mode">
                  <t-radio-group v-model="basicForm.mode" aria-label="直播模式选择">
                    <t-radio :value="'portrait'">竖屏</t-radio>
                    <t-radio :value="'landscape'">横屏</t-radio>
                  </t-radio-group>
                </t-form-item>
              </div>
            </t-form>
          </t-card>
        </div>

        <!-- 右侧：推流设置 -->
        <div class="right-panel">
          <t-card title="推流地址" class="stream-card">
            <div v-if="streamLoading" class="stream-loading">
              <t-loading />
              <span>正在获取推流地址...</span>
            </div>

            <div v-else-if="streamInfo" class="stream-info">
              <div class="stream-fields">
                <div>服务器地址（RTMP）</div>
                <div class="stream-row">
                  <t-input :value="streamInfo.rtmpUrl" readonly aria-label="服务器地址" />
                  <t-button variant="outline" aria-label="复制服务器地址" @click="copyStreamUrl">复制</t-button>
                  <t-button variant="outline" aria-label="刷新推流信息" @click="refreshStreamInfo" :disabled="streamLoading || quickBusy || waitingForObs || startLiveLoading">刷新</t-button>
                </div>
                <div>串流密钥</div>
                <div class="stream-row">
                  <t-input :value="streamInfo.streamKey || '创建直播后生成'" readonly :type="streamInfo.streamKey ? 'password' : 'text'" aria-label="串流密钥" />
                  <t-button variant="outline" aria-label="复制串流密钥" @click="copyStreamKey" :disabled="!streamInfo.streamKey">复制</t-button>
                  <t-button variant="outline" aria-label="刷新串流密钥" @click="refreshStreamInfo" :disabled="streamLoading || quickBusy || waitingForObs || startLiveLoading">刷新</t-button>
                </div>
              </div>

              <div class="quick-caption">手动推流不需要连接 OBS，也不用填服务器密码。</div>
              <details v-if="pilot.flow!=='manual'" class="obs-guide" data-auto-obs>
               <summary>高级功能 · 自动配置与一键开播（选填）</summary>
               <StudioEndpoint compact :disabled="quickBusy||waitingForObs||startLiveLoading" v-slot="{changed}">
                <StudioObs :stream="streamInfo" :address-changed="changed" :disabled="quickBusy||waitingForObs||startLiveLoading" @synced="beginObsSync" v-slot="{blocked}">
                 <div class="quick-controls">
                  <t-button variant="outline" :loading="quickBusy&&!startingObs" :disabled="blocked" @click="quick(false)">自动配置 OBS</t-button>
                  <t-button theme="success" :loading="quickBusy&&startingObs" :disabled="blocked" @click="quick(true)">一键开播</t-button>
                 </div>
                 <div class="quick-caption" role="status" aria-live="polite">
                  {{quickStage||'自动配置只核对并写入推流信息。一键开播会在确认后推流并公开直播。'}}
                 </div>
                 <t-button v-if="quickBusy" size="small" variant="outline" @click="stopQuick">取消后续操作</t-button>
                </StudioObs>
               </StudioEndpoint>
              </details>
              <details class="obs-guide" :open="pilot.flow==='manual'">
                <summary>手动推流 · 无需 WebSocket</summary>
                <ul>
                  <li>设置 → 推流 → 服务选择“自定义”</li>
                  <li>把上方地址和串流密钥分别粘贴到 OBS，检查画面和声音后再开始推流。</li>
                  <li>等 A 站收到推流，确认要公开后再点本页下方的开始直播。</li>
                </ul>
              </details>
            </div>

            <div v-else-if="streamError" class="stream-error">
              <t-alert :theme="streamError.type" :message="streamError.message" />
              <t-button theme="primary" @click="retryGetStreamInfo">重新获取</t-button>
            </div>
          </t-card>


        </div>
      </div>

      <!-- 底部操作按钮 -->
      <div class="bottom-actions">
        <div v-if="startLiveStatus?.type==='error'" class="start-error" role="alert">
          <strong>{{ startLiveStatus.message }}</strong>
          <t-button size="small" variant="text" theme="primary" data-live-help @click="openPilot('help','live')">故障自救</t-button>
          <div>OBS 可能仍在推流。如不想继续传送画面，请先在 OBS 停止直播，再核对 A 站房间状态。</div>
        </div>
        <div v-else-if="streamInfo && !liveId" role="status" class="signal-state">
          <template v-if="startLiveLoading">已提交开播请求，正在等待 A 站确认</template>
          <template v-else-if="canStartLive">推流正常 · {{ currentResolution }} · {{ waitingForObs ? '正在自动开播' : '尚未提交开播' }}</template>
          <template v-else-if="streamStatus==='error'">A 站信号未确认，请检查登录和网络，再点推流地址旁的「刷新」</template>
          <template v-else-if="transcodeInfo.length">已收到转码信息，等待平台返回有效分辨率</template>
          <template v-else>等待 A 站收到 OBS 画面</template>
        </div>
        <t-button v-if="waitingForObs" variant="outline" @click="stopQuick">取消自动开播</t-button>
        <t-button 
          size="large"
          :theme="startLiveStatus?.type === 'error' ? 'warning' : streamStatus === 'streaming' ? 'success' : 'primary'"
          :loading="startLiveLoading || streamStatus === 'connecting'"
          :disabled="quickBusy || waitingForObs || !canStartLive || startLiveLoading"
          @click="requestManualStart"
          :aria-label="startLiveStatus?.type === 'error' && streamStatus === 'streaming' ? '核对后重试' : '开始直播'"
          class="start-live-btn"
        >
          <template v-if="!(startLiveLoading || streamStatus === 'connecting')">
            <t-icon :name="getStreamStatusIcon(streamStatus)" />
          </template>
          {{ startLiveStatus?.type === 'error' && streamStatus === 'streaming' ? '核对后重试' : getStreamStatusText(streamStatus) }}
        </t-button>
      </div>
    </div>

    

  </div>
</template>

<script setup lang="ts">
import {streamTarget, signalResolution} from '../utils/streamAddress'
import {remember,noteLiveFailure} from '../stores/health'
import {pilot,choices,preferences,openPilot} from '../stores/pilot'
import {act,ask,state as studioState,obsStarted,obsPassword} from '../stores/studio'
import StudioEndpoint from '../components/StudioEndpoint.vue'
import StudioObs from "../components/StudioObs.vue"
/* eslint-disable vue/no-v-model-argument */
import { ref, reactive, computed, onMounted, nextTick, watch, onActivated, onDeactivated, onUnmounted } from 'vue';
import { useRoute } from 'vue-router'
import { useRouter } from 'vue-router';
import { MessagePlugin } from 'tdesign-vue-next';
import { useAccountStore } from '../stores/account';
import { useStreamStore } from '../stores/stream';
import { useLiveStore } from '../stores/live';
import { useRoomStore } from '../stores/room';
import { getApiBase } from '../utils/hosting';
import CoverCropper from '../components/CoverCropper.vue';

// 接口类型定义
interface Category {
  categoryID: number;
  categoryName: string;
  subCategoryID: number;
  subCategoryName: string;
}

interface CascaderOption {
  value: number;
  label: string;
  children?: CascaderOption[];
}

interface StreamInfo {
  rtmpUrl: string;
  streamKey: string;
  expiresAt: number;
}

interface TranscodeInfo {
  streamURL: {
    url: string;
    bitrate: number;
    qualityType: string;
    qualityName: string;
  };
  resolution: string;
  frameRate: number;
  template: string;
}

// 路由和状态
const router = useRouter();
const route = useRoute();
const accountStore = useAccountStore();

// 权限验证状态
const permissionLoading = ref(true);
const hasPermission = ref(false);

// 单页布局控制
const nextStepLoading = ref(false);

// 基本信息表单
const basicFormRef = ref();
const basicForm = reactive({
  title: '',
  category: [] as (string | number)[],
  cover: '',
  mode: 'landscape' as 'portrait' | 'landscape'
});

onActivated(() => {if (transcodeStreamName.value) void startStreamStatusCheck()})
onDeactivated(()=>{stopQuick();flushDraft();cancelStreamCheck()})

const DRAFT_KEY = 'LIVE_CREATE_BASIC_FORM_V2:'+String(accountStore.userInfo?.userID||'guest');
let draftTimer:ReturnType<typeof setTimeout>|undefined;
let draftExtra:Record<string,unknown>={};
const isRestoringDraft = ref(true);

function loadDraft() {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);

    if (!raw) return;
    const data = JSON.parse(raw);

    if (data && typeof data === 'object'&&!Array.isArray(data)) {
      const {title,cover,mode,category,...other}=data;
      draftExtra=other;
      if (typeof data.title === 'string') basicForm.title = data.title;
      if (Array.isArray(data.category)) {
        basicForm.category = [...data.category] as (string | number)[];
      } else if (typeof data.category === 'string' || typeof data.category === 'number') {
        basicForm.category = [data.category];
      } else {
        basicForm.category = [];
      }
      if (typeof data.cover === 'string') basicForm.cover = data.cover;
      if (data.mode === 'portrait' || data.mode === 'landscape') basicForm.mode = data.mode;
    }

  } catch (e) {
    console.warn('[LiveCreateDraft] loadDraft error:', e);
  }
}

function flushDraft(){
  if(!draftTimer)return;
  clearTimeout(draftTimer);
  draftTimer=undefined;
  try{
    const {title,cover,category,mode}=basicForm;
    const list=Array.isArray(category)?category:(category==null?[]:[category]);
    localStorage.setItem(DRAFT_KEY,JSON.stringify({...draftExtra,title,cover,category:list,mode}));
  }catch{MessagePlugin.warning('本地存储空间不足或不可用，直播草稿未保存')}
}
function saveDraft(){
  if(isRestoringDraft.value)return;
  clearTimeout(draftTimer);
  draftTimer=setTimeout(flushDraft,300);
}

function normalizeCategoryDraft() {
  
  // 如果当前没有分类且存在可用选项，才设置默认值
  if (!Array.isArray(basicForm.category) || basicForm.category.length === 0) {
    if (cascaderOptions.value.length > 0) {
      const first = cascaderOptions.value[0];
      if (first.children && first.children.length > 0) {
        basicForm.category = [first.value, first.children[0].value as number];
      } else {
        basicForm.category = [first.value];
      }
    }
    return;
  }
  
  if (cascaderOptions.value.length === 0) return;
  
  const [cat, sub] = basicForm.category as (string | number)[];
  const category = cascaderOptions.value.find(c => c.value === cat);
  if (!category) {
    const first = cascaderOptions.value[0];
    if (first.children && first.children.length > 0) {
      basicForm.category = [first.value, first.children[0].value as number];
    } else {
      basicForm.category = [first.value];
    }
    return;
  }
  if (sub && category.children && category.children.length > 0) {
    const subOk = category.children.some(s => s.value === sub);
    if (!subOk) {
      basicForm.category = [category.value, category.children[0].value as number];
    }
  }
}

const basicRules = {
  title: [
    { required: true, message: '请输入直播标题' },
    { min: 2, max: 50, message: '标题长度应在 2-50 个字符之间' }
  ],
  category: [
    { required: true, message: '请选择直播分类' }
  ],
  cover: [
    { required: true, message: '请上传封面图片' }
  ]
};

// 分类数据
const categoriesLoading = ref(false);
const categories = ref<Category[]>([]);
const cascaderOptions = ref<CascaderOption[]>([]);

// 封面上传由 CoverCropper 组件实现

 

watch(()=>accountStore.userInfo?.userID,()=>{
  if(draftTimer)clearTimeout(draftTimer)
  draftTimer=undefined;isRestoringDraft.value=true
  basicForm.title='';basicForm.category=[];basicForm.cover='';hasPermission.value=false
},{flush:'sync'})

// 推流信息
const streamLoading = ref(false);
const streamInfo = ref<StreamInfo | null>(null);
const streamError = ref<{ type: string; message: string } | null>(null);

// 推流状态监测
const streamStatus = ref<'waiting' | 'connecting' | 'streaming' | 'error'>('waiting');
const transcodeInfo = ref<TranscodeInfo[]>([]);
const streamCheckTimer = ref<NodeJS.Timeout | null>(null);
const transcodeStreamName = ref<string>('');

// 开始直播
const startLiveLoading = ref(false);
const startLiveStatus = ref<{ type: 'success' | 'error'; message: string } | null>(null);
const liveId = ref<string>('');

// 计算属性：是否可以开始直播
const currentResolution = computed(() => signalResolution(transcodeInfo.value))
const canStartLive = computed(() => !studioState.value?.rehearsal && streamStatus.value === 'streaming' && !!currentResolution.value)

// 图片裁剪（已按 16:9 弹窗裁剪实现）

// 生命周期
onMounted(async () => {
  const active = () => !disposed && route.path === '/live/create'
  loadDraft();
  isRestoringDraft.value=false;
  const streamStore = useStreamStore()
  await checkLivePermission();
  if (!active()) return
  try {
    const liveStore = useLiveStore();
    const base1 = getApiBase();
    if (!liveStore.isLive) {
      const res1 = await fetch(new URL('/api/acfun/live/stream-status', base1).toString(), {method:'GET',signal:AbortSignal.timeout(15000)});
      const statusRes = await res1.json();
      if (!active()) return
      if (statusRes && statusRes.success && statusRes.data && (statusRes.data.liveID||statusRes.data.liveId)) {
        router.replace(`/live/manage/${statusRes.data.liveID||statusRes.data.liveId}`);
        return;
      }
    }
  } catch {}
  if (active() && hasPermission.value) {
    await loadCategories();
    if (!active()) return
    normalizeCategoryDraft();
    if(pilot.flow!=='manual')basicForm.mode=pilot.flow==='portrait'?'portrait':'landscape'
    await loadStreamInfo();
    if (!active() || !streamInfo.value) {isRestoringDraft.value=false;return}
    try {
      await (streamStore as any).setStreamInfo({ rtmpUrl: streamInfo.value?.rtmpUrl, streamKey: streamInfo.value?.streamKey, expiresAt: streamInfo.value?.expiresAt })
      await (streamStore as any).syncReadonlyStore()
    } catch {}
  }
  isRestoringDraft.value = false;
});

watch(basicForm,saveDraft,{deep:true,flush:'sync'});

// 权限检测
async function checkLivePermission() {
  try {
    permissionLoading.value = true;
    
    const base = getApiBase();
    const res = await fetch(new URL('/api/acfun/live/permission', base).toString(), {method:'GET',signal:AbortSignal.timeout(15000)});
    const result = await res.json();
    hasPermission.value = result.success && result.data?.liveAuth;
    
    if (!hasPermission.value && result.data?.message) {
      await MessagePlugin.warning(result.data.message);
    }
  } catch (error) {
    console.error('权限检测失败:', error);
    hasPermission.value = false;
    await MessagePlugin.error('权限检测失败，请检查网络连接或稍后重试');
  } finally {
    permissionLoading.value = false;
  }
}

// 加载分类
async function loadCategories() {
  try {
    categoriesLoading.value = true;
    
    const base = getApiBase();
    const res = await fetch(new URL('/api/acfun/live/categories', base).toString(), { method: 'GET' });
    const result = await res.json();
    if (result.success && result.data) {
      categories.value = result.data;
      
      // 转换为级联选择器格式
      const categoryMap = new Map<number, CascaderOption>();
      
      result.data.forEach((item: Category) => {
        if (!categoryMap.has(item.categoryID)) {
          categoryMap.set(item.categoryID, {
            value: item.categoryID,
            label: item.categoryName,
            children: []
          });
        }
        
        const category = categoryMap.get(item.categoryID)!;
        if (item.subCategoryID && item.subCategoryName) {
          category.children!.push({
            value: item.subCategoryID,
            label: item.subCategoryName
          });
        }
      });
      
      cascaderOptions.value = Array.from(categoryMap.values());
    } else {
      throw new Error(result.error || '获取分类失败');
    }
  } catch (error) {
    console.error('加载分类失败:', error);
    await MessagePlugin.error('加载分类失败，请检查网络连接或稍后重试');
  } finally {
    categoriesLoading.value = false;
  }
}

// 获取分类名称（从级联选择器值）
function getCategoryNames() {
  if (!basicForm.category || !Array.isArray(basicForm.category) || basicForm.category.length === 0) {
    return { categoryName: '', subCategoryName: '' };
  }
  
  const [categoryId, subCategoryId] = basicForm.category;
  const category = cascaderOptions.value.find(c => c.value === categoryId);
  
  if (!category) {
    return { categoryName: '', subCategoryName: '' };
  }
  
  const categoryName = category.label;
  let subCategoryName = '';
  
  if (subCategoryId && category.children) {
    const subCategory = category.children.find(s => s.value === subCategoryId);
    subCategoryName = subCategory ? subCategory.label : '';
  }
  
  return { categoryName, subCategoryName };
}

// 类型与大小校验由 t-upload 的 accept 与前端提示承担

// 已清理旧的封面上传处理函数（成功/失败/移除/变化），改为裁剪确认后写入

// openCropFromFile 已实现于裁剪流程

// 获取推流信息（仅获取服务器地址与当前状态，不创建直播）
let disposed = false
let pollRevision = 0
let streamRevision = 0
function cancelStreamCheck() {
  ++pollRevision
  ++streamRevision
  cancelAutoStart()
  streamLoading.value=false
  streamStatus.value='waiting'
  transcodeInfo.value=[]
  if (streamCheckTimer.value) clearInterval(streamCheckTimer.value)
  streamCheckTimer.value=null
}
watch(()=>accountStore.userInfo?.userID,()=>{
  cancelStreamCheck()
  streamInfo.value=null
  transcodeStreamName.value=''
  startLiveStatus.value=null
  liveId.value=''
},{flush:'sync'})
async function getStreamInfo() {
  cancelStreamCheck()
  const ticket=streamRevision
  streamInfo.value=null
  transcodeStreamName.value=''
  try {
    streamLoading.value = true;
    streamError.value = null;
    
    const resSettings = await fetch(new URL('/api/acfun/live/stream-settings', getApiBase()).toString(), {method:'GET',signal:AbortSignal.timeout(15000)});
    const settingsResult = await resSettings.json();
    if (ticket !== streamRevision) return
    if (!settingsResult.success || !settingsResult.data) {
      throw new Error(settingsResult.error || '获取推流设置失败');
    }
    
    let target = streamTarget(settingsResult.data)
    // A second config call can rotate the OBS key. Only use a complete fallback
    // if this reply contained no usable server/key pair, never mix two replies.
    if (!target && accountStore.userInfo?.userID) {
      const infoUrl = new URL('/api/acfun/live/user-info', getApiBase())
      infoUrl.searchParams.set('userID', String(accountStore.userInfo.userID))
      const info = await fetch(infoUrl.toString(), {signal:AbortSignal.timeout(15000)}).then(r => r.json())
      if (ticket !== streamRevision) return
      const current = info?.data?.liveID || info?.data?.liveId
      if (info?.success && current) {
        const url = new URL('/api/acfun/live/stream-url', getApiBase())
        url.searchParams.set('liveId', String(current))
        const reply = await fetch(url.toString(), {signal:AbortSignal.timeout(15000)}).then(r => r.json())
        if (ticket !== streamRevision) return
        if (reply?.success) target = streamTarget(reply.data)
      }
    }
    if (!target) throw new Error('未获取到完整的推流地址和密钥，请重新获取')
    transcodeStreamName.value = target.streamName
    streamInfo.value = {
      rtmpUrl: formatRtmpServer(target.server),
      streamKey: target.key,
      expiresAt: Date.now() + 3600000
    }
    startStreamStatusCheck();
  } catch (error) {
    if (ticket !== streamRevision) return
    streamError.value = {
      type: 'error',
      message: error instanceof Error ? error.message : '获取推流地址失败，请检查网络连接或稍后重试'
    };
  } finally {
    if (ticket === streamRevision) streamLoading.value = false;
  }
}

// A failed platform probe says nothing about the local OBS output.
function platformCheckFailed(){
  const pending = waitingForObs.value || automatic
  cancelAutoStart()
  automatic = false
  streamStatus.value = 'error'
  if(pending)quickStage.value='A 站信号未确认，已取消自动开播。OBS 可能仍在推流，请到 OBS 核对。'
}

// 推流状态检测
async function startStreamStatusCheck() {
  const ticket = ++pollRevision
  const name = transcodeStreamName.value
  const current = () => !disposed && route.path==='/live/create' && ticket === pollRevision && name === transcodeStreamName.value
  if (streamCheckTimer.value) clearInterval(streamCheckTimer.value)
  streamCheckTimer.value = null
  streamStatus.value = 'waiting'
  transcodeInfo.value = []
  if (!name) return
  try {
    const response = await fetch(new URL('/api/acfun/auth/status', getApiBase()).toString(),{signal:AbortSignal.timeout(9000)})
    const auth = await response.json()
    if (!current()) return
    if (!auth.success || !auth.data?.authenticated) {
      platformCheckFailed()
      return
    }
  } catch {
    if (current()) platformCheckFailed()
    return
  }
  let pending = false
  streamCheckTimer.value = setInterval(async () => {
    if (!current() || pending || startLiveLoading.value) return
    pending = true
    try {
      const url = new URL('/api/acfun/live/transcode-info', getApiBase())
      url.searchParams.set('streamName', name)
      const res = await fetch(url.toString(), {signal:AbortSignal.timeout(9000)})
      const result = await res.json()
      if (!current() || startLiveLoading.value) return
      const list = result.success && Array.isArray(result.data) ? result.data : []
      transcodeInfo.value = list
      streamStatus.value = signalResolution(list) ? 'streaming' : 'connecting'
      if (!result.success && /token|认证|登录|cookies/i.test(String(result.error))) {
        platformCheckFailed()
        ++pollRevision
        if (streamCheckTimer.value) clearInterval(streamCheckTimer.value)
        streamCheckTimer.value = null
      }
    } catch {
      if (current() && !startLiveLoading.value) {
        transcodeInfo.value = []
        streamStatus.value = 'connecting'
      }
    } finally {pending = false}
  }, 5000)
}

async function loadStreamInfo() {
  try {
    nextStepLoading.value = true;
    await getStreamInfo();
  } catch (error) {
    console.error('获取推流信息失败:', error);
  } finally {
    nextStepLoading.value = false;
  }
}

 

 

function goBack() {
  router.back();
}

 

// 复制推流地址
async function copyField(value:string|undefined,label:string){
  if(!value){MessagePlugin.warning('请先刷新推流信息');return}
  try{
    await navigator.clipboard.writeText(value);
    MessagePlugin.success(label+'已复制');
  }catch{MessagePlugin.error('复制失败，请检查剪贴板权限')}
}
function copyStreamUrl(){return copyField(streamInfo.value?.rtmpUrl,'服务器地址')}
function copyStreamKey(){return copyField(streamInfo.value?.streamKey,'串流密钥')}

// 格式化过期时间
function formatExpiry(timestamp: number) {
  const date = new Date(timestamp);
  const now = new Date();
  const diff = date.getTime() - now.getTime();
  
  if (diff <= 0) return '已过期';
  
  const hours = Math.floor(diff / (1000 * 60 * 60));
  const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
  
  return `${hours}小时${minutes}分钟后过期`;
}

// 获取推流状态图标
function getStreamStatusIcon(status: string) {
  switch (status) {
    case 'waiting': return 'time';
    case 'connecting': return 'loading';
    case 'streaming': return 'check-circle';
    case 'error': return 'error-circle';
    default: return 'info-circle';
  }
}

// 获取推流状态颜色
function getStreamStatusColor(status: string) {
  switch (status) {
    case 'waiting': return '#999';
    case 'connecting': return '#ff9800';
    case 'streaming': return '#4caf50';
    case 'error': return '#f44336';
    default: return '#999';
  }
}

// 获取推流状态文本（按钮显示）
function getStreamStatusText(status: string) {
  switch (status) {
    case 'waiting': return '等待推流';
    case 'connecting': return '检测推流中...';
    case 'streaming': return '开始直播';
    case 'error': return '信号未确认';
    default: return '未知状态';
  }
}

// 获取推流状态描述
function getStreamStatusDesc(status: string) {
  switch (status) {
    case 'waiting': return '请在 OBS 中开始推流';
    case 'connecting': return '正在检测推流状态...';
    case 'streaming': return '推流正常，可以开始直播';
    case 'error': return '暂时无法确认 A 站信号，请检查登录和网络';
    default: return '';
  }
}

// 重试获取推流信息
function retryGetStreamInfo() {
  streamError.value = null;
  getStreamInfo();
}

const waitingForObs=ref(false)
let syncExpires=0
let syncTimer:ReturnType<typeof setTimeout>|undefined
function cancelAutoStart(){
  clearTimeout(syncTimer)
  syncTimer=undefined
  waitingForObs.value=false
  syncExpires=0
}
const quickBusy=ref(false),startingObs=ref(false)
const quickStage=ref('')
let quickSerial=0
let quickId=''
let automatic=false
function stopQuick(){
 quickSerial++
 if(quickId)void act('cancelQuick',{id:quickId})
 quickId=''
 if(!quickBusy.value&&!automatic&&!waitingForObs.value)quickStage.value=''
 if(quickBusy.value||automatic||waitingForObs.value)quickStage.value=quickBusy.value&&!startingObs.value?'已取消后续配置，请在 OBS 核对当前设置。未启动推流。':'自动开播已取消。请检查 OBS，已开始的推流不会自动停止。'
 automatic=false
 cancelAutoStart()
}
watch(()=>pilot.flow,(flow)=>{
 stopQuick()
 if(flow!=='manual')basicForm.mode=flow==='portrait'?'portrait':'landscape'
},{flush:'sync'})
// Studio polling replaces the snapshot. Compare actual inputs, not a new array on every poll.
watch([()=>basicForm.title,()=>basicForm.cover,()=>basicForm.mode,()=>JSON.stringify(basicForm.category),
 ()=>streamInfo.value,()=>streamInfo.value?.rtmpUrl,()=>streamInfo.value?.streamKey,()=>streamInfo.value?.expiresAt,
 ()=>studioState.value?.epoch,()=>studioState.value?.version,()=>studioState.value?.owner,
 ()=>studioState.value?.config?.obsUrl,obsPassword],stopQuick,{flush:'sync'})
function quickError(start:boolean){
 const s=streamInfo.value
 if(!accountStore.userInfo?.userID||String(accountStore.userInfo.userID)!==String(studioState.value?.owner)||!hasPermission.value)return '请先确认主播账号和开播权限'
 if(!s?.streamKey||!s.rtmpUrl||!transcodeStreamName.value||!s.expiresAt||s.expiresAt<=Date.now()+95000)return '请刷新推流信息'
 if(liveId.value||startLiveLoading.value||streamLoading.value||waitingForObs.value||streamStatus.value==='streaming')return '请先确认平台和已有推流状态'
 if(streamStatus.value==='error')return '请先确认 A 站登录和网络，再刷新推流信息'
 if(!start)return ''
 if(!basicForm.title.trim())return '请先填写标题'
 if(!/^data:image\/jpeg/i.test(basicForm.cover))return '请先选择 JPG 封面'
 const [cat,sub]=basicForm.category
 const found=cascaderOptions.value.find(x=>String(x.value)===String(cat))
 if(!cat||!found||(found.children?.length&&!found.children.some(x=>String(x.value)===String(sub))))return '请重新选择有效分类'
 return ''
}
function quick(start:boolean){
 if(studioState.value?.rehearsal){MessagePlugin.warning('请先结束模拟，再控制 OBS');return}
 if(quickBusy.value||pilot.flow==='manual')return
 const error=quickError(start)
 if(error){MessagePlugin.warning(error);return}
 const s=streamInfo.value!
 const ticket=++quickSerial
 const current=()=>ticket===quickSerial&&!disposed&&route.path==='/live/create'&&streamInfo.value===s
 const prompt=start?'以账号 '+studioState.value.owner+' 公开直播「'+basicForm.title.trim()+'」？将核对 OBS 推流设置，不一致时更新。随后开始推流，检测到新信号后自动开播。请先确认画面和声音。':'核对本机 OBS，配置不同时会替换推流服务器和密钥并回读。不会启动推流或开播。'
 ask(prompt,async()=>{
   if(!current()||quickBusy.value)return
   const e=quickError(start)
   if(e){MessagePlugin.warning(e);return}
   startingObs.value=start
   quickBusy.value=true
   quickId=crypto.randomUUID()
   const password=obsPassword.value
   quickStage.value='正在检查本机 OBS…'
   try{
     const check=await act('obs',{cmd:'check',password,detail:true,report:true})
     if(!current())return
     if(check?.active===true||check==='OBS 正在推流'){quickStage.value='OBS 已在推流或重连，原设置未改动。';return}
     if(check!=='连接成功，OBS 空闲'&&!(check?.ok===true&&check.active===false)){
       quickStage.value=check?.detail||'无法确认本机 OBS 是否空闲，请先测试连接。'
       return
     }
     if(quickError(start)){quickStage.value='开播条件已变化，请重新核对。';return}
     quickStage.value='正在核对 OBS 设置，仅在不一致时写入…'
     const result=await act('obs',{cmd:start?'start':'setup',password,url:s.rtmpUrl,key:s.streamKey,automatic:true,report:true,id:quickId,expires:s.expiresAt})
     if(!current())return
     if(result?.ok===false){quickStage.value=result.detail||'操作未确认，请先核对 OBS。';return}
     if(start?result!=='OBS 已开始推流':result?.ok!==true){quickStage.value='操作未确认，请先检查 OBS 实际状态，避免重复启动。';return}
     if(!start){
       quickStage.value=(result.unchanged?'OBS 已与本场一致，跳过重复写入。':'已写入 OBS，服务器与密钥均已核对。')+'尚未推流。请先确认画面和麦克风，再到 OBS 手动开始推流。'
       return
     }
     obsStarted.value=true
     automatic=true
     quickStage.value='已开始推流，等待平台确认新信号，最长 90 秒。'
     // Discard old platform probes, including an in-flight reply from before StartStream.
     void startStreamStatusCheck()
     beginObsSync()
   }finally{quickBusy.value=false;quickId=''}
 })
}

function beginObsSync(){
  if (route.path!=='/live/create'||streamLoading.value||startLiveLoading.value||!transcodeStreamName.value) return
  if(streamStatus.value==='streaming'){void startLive();return}
  cancelAutoStart()
  syncExpires=Date.now()+90000
  waitingForObs.value=true
  const deadline=syncExpires
  syncTimer=setTimeout(()=>{if(waitingForObs.value&&syncExpires===deadline){stopQuick();remember('live','timeout','warn');MessagePlugin.warning('等待超时，已取消公开开播。请检查 OBS 是否仍在推流。')}},90000)
  MessagePlugin.info('等待推流就绪，将在 90 秒内自动开播')
}
watch(streamStatus,(value)=>{
  if(value!=='streaming'||!waitingForObs.value)return
  waitingForObs.value=false
  if(Date.now()<syncExpires&&!startLiveLoading.value&&route.path==='/live/create')void startLive()
})
function requestManualStart() {
  if (quickBusy.value || waitingForObs.value || startLiveLoading.value || streamLoading.value ||
      streamStatus.value !== 'streaming' || !signalResolution(transcodeInfo.value)) return
  if (startLiveStatus.value?.type !== 'error') return startLive()
  const ticket = streamRevision, serial = quickSerial, failure = startLiveStatus.value
  ask('请先在 A 站核对自己的直播间。如果已经开播，请取消并前往房间管理。确认尚未开播，且要再次公开直播吗？', () => {
    if (ticket !== streamRevision || serial !== quickSerial || failure !== startLiveStatus.value ||
        waitingForObs.value || quickBusy.value || liveId.value) return
    return startLive()
  })
}
// 开始直播
async function startLive() {
  if(studioState.value?.rehearsal){MessagePlugin.warning('请先结束模拟，再开始直播');return}
  if(automatic){quickStage.value='平台已检测到推流，正在提交开播请求。';automatic=false}
  cancelAutoStart()
  if(disposed||route.path!=='/live/create'||!accountStore.userInfo?.userID||!hasPermission.value)return
  if (liveId.value || startLiveLoading.value || streamStatus.value !== 'streaming' || !signalResolution(transcodeInfo.value) || streamLoading.value || !transcodeStreamName.value) return
  const ticket=streamRevision
  try {
    // 验证表单
    if (!basicForm.title.trim()) {
      MessagePlugin.error('请输入直播标题');
      return;
    }
    if (!basicForm.category || basicForm.category.length === 0) {
      MessagePlugin.error('请选择直播分类');
      return;
    }
    if (!basicForm.cover) {
      MessagePlugin.error('请上传封面图片');
      return;
    }

    startLiveLoading.value = true;
    startLiveStatus.value = null;
    
    let categoryID = basicForm.category?.[0] || 0;
    let subCategoryID = basicForm.category?.[1] || 0;
    const category=cascaderOptions.value.find(x=>String(x.value)===String(categoryID));
    if(!categoryID||(cascaderOptions.value.length&&!category)||
       (category?.children?.length&&!category.children.some(x=>String(x.value)===String(subCategoryID)))){
      MessagePlugin.error('直播分类已变化，请重新选择分类');
      return;
    }
    const submittedTitle=basicForm.title.trim();
    const coverToSend = basicForm.cover || '';
    if (coverToSend && !/^data:image\/jpeg/i.test(coverToSend)) {
      MessagePlugin.error('封面仅支持 JPG 格式')
      startLiveLoading.value = false
      return
    }
    const streamName = transcodeStreamName.value;

    
    const result = await fetch(`${getApiBase()}/api/acfun/live/start`, {
      method: 'POST',
      signal: AbortSignal.timeout(27000),
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        title: submittedTitle,
        coverFile: coverToSend,
        streamName,
        portrait: basicForm.mode === 'portrait',
        categoryID,
        subCategoryID
      })
    }).then(res => res.json()).catch(() => {
      throw new Error('开播请求未收到有效回执，请先核对平台直播状态')
    });
    

    
    if (ticket !== streamRevision) return
    if (result.success && result.data) {
      if(!String(result.data.liveID||result.data.liveId||'').trim()){
        cancelAutoStart();
        streamStatus.value='error';
        ++pollRevision;
        if(streamCheckTimer.value)clearInterval(streamCheckTimer.value);
        streamCheckTimer.value=null;
        throw Error('未返回直播场次，请先核对开播状态，避免重复提交');
      }
      ++pollRevision;
      if(streamCheckTimer.value)clearInterval(streamCheckTimer.value);
      streamCheckTimer.value=null;
      streamStatus.value='waiting';
      try {
        const liveStore = useLiveStore();
        const startedId = result.data.liveID || result.data.liveId;
        if (startedId) {
          liveStore.setLiveStarted(String(startedId), result.data.recovered ? undefined : { title: submittedTitle, cover: coverToSend });
        }
      } catch {}
      liveId.value = result.data.liveID || result.data.liveId;
      remember('live','ok')
      quickStage.value=result.data.recovered ? '已核对本场直播正在进行，无需再次开播' : '直播已创建'
      void act('recovery',{op:'mark',ui:preferences()})
      startLiveStatus.value = { type: 'success', message: quickStage.value };
      // The confirmed session is already using this key. Do not request a
      // second OBS configuration while moving to the management page.
      if (liveId.value) {
        try {
          const roomStore = useRoomStore();
          const uid = accountStore?.userInfo?.userID;
          if (uid) {
            const roomUrl = `https://live.acfun.cn/live/${uid}`;
            const existed = roomStore.getRoomById(String(uid));
            if (!existed) {
              await roomStore.addRoom(roomUrl,true);
            }
            if(ticket!==streamRevision)return;
            await roomStore.collectStartedRoom(String(uid),String(liveId.value));
            if(ticket!==streamRevision)return;
            try { await roomStore.setPriority(String(uid), 0); } catch {}
          }
        } catch {}
        if(ticket===streamRevision&&route.path==='/live/create')router.replace('/live/manage/'+liveId.value);
      }
    } else {
      throw new Error(result.error || '创建直播失败');
    }
    
  } catch (error) {
    if(ticket!==streamRevision)return;
    quickStage.value=''
    noteLiveFailure(error)
    startLiveStatus.value = {
      type: 'error',
      message: error instanceof Error ? error.message : '创建直播失败，请检查网络连接或稍后重试'
    };
  } finally {
    startLiveLoading.value = false;
  }
}

// 已清理旧的裁剪逻辑

// 进入直播间管理
function goToLiveRoom() {
  if (liveId.value) {
    router.push(`/live/manage/${liveId.value}`);
  }
}

// 辅助函数
function getCoverUrl(cover: string) {
  return cover;
}

function formatRtmpServer(addr: string) {
  if (!addr) return '';
  let url = addr.trim();
  if (!/^rtmps?:\/\//i.test(url)) {
    url = `rtmp://${url}`;
  }
  // Remove trailing slash
  url = url.replace(/\/$/, '');
  // Ensure path exists; if only host, append default app path
  const hasPath = /rtmps?:\/\/[^\s/]+\/.+/.test(url);
  if (!hasPath) {
    url = `${url}/live`;
  }
  return url;
}

function getModeText(mode: string) {
  switch (mode) {
    case 'portrait': return '竖屏直播';
    case 'landscape': return '横屏直播';
    default: return '未知模式';
  }
}

// 清理定时器
onUnmounted(()=>{stopQuick();disposed=true;flushDraft();cancelStreamCheck()})
// 刷新推流信息
async function refreshStreamInfo() {
  if (streamLoading.value || startLiveLoading.value || quickBusy.value) return
  await getStreamInfo()
  if (streamInfo.value) {
    const store=useStreamStore()
    await store.setStreamInfo({...streamInfo.value})
    await store.syncReadonlyStore()
  }
}
</script>

<style scoped>
.live-create-page {
  height: 100%;
  display: flex;
  flex-direction: column;
  background-color: var(--td-bg-color-container);
}

.permission-check,
.permission-denied {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100%;
  gap: 16px;
  padding: 32px;
}

.permission-denied h3 {
  margin: 0;
  color: var(--td-text-color-primary);
}
.permission-denied p {
  color: var(--td-text-color-secondary);
  text-align: center;
  max-width: 400px;
}

.create-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.quick-controls,.flow-tabs,.page-header{display:flex;align-items:center;gap:8px}
.quick-controls{flex-wrap:wrap;margin:4px 0}
.quick-caption{font-size:13px;line-height:1.65;color:var(--td-text-color-secondary)}
.obs-guide summary{cursor:pointer;color:var(--td-brand-color)}
.stream-card :deep(.obs-endpoint){margin-top:14px;padding-top:12px;border-top:1px solid var(--td-border-level-1-color)}
.flow-tabs button{cursor:pointer;background:var(--td-bg-color-container);border:1px solid var(--td-border-level-1-color);border-radius:5px;padding:6px 10px;color:var(--td-text-color-primary)}
.flow-tabs button[aria-pressed=true]{color:var(--td-brand-color);background:var(--td-brand-color-light);border-color:var(--td-brand-color)}
.page-header {justify-content:space-between;
  padding: 12px 18px;
  border-bottom: 1px solid var(--td-border-level-1-color);
  flex-shrink: 0;
}
.page-header h2 {
  margin: 0 0 8px 0;
  color: var(--td-text-color-primary);
}
.page-header .subtitle {
  margin: 0;
  color: var(--td-text-color-secondary);
  font-size: 14px;
}

/* 单页布局 - 固定左右分栏 */
.single-page-layout {
  flex: 1;
  display: flex;
  gap: 16px;
  padding: 16px;
  overflow: hidden;
  min-height: 0;
}

.left-panel {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.right-panel {
  width: 400px;
  min-height: 0;
  overflow-y: auto;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.basic-info-card {
  flex: 1;
  overflow-y: auto;
  min-height: 0;
}

.basic-info-card :deep(.t-card__body) {
  padding: 12px;
}

.bottom-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  justify-content: center;
  padding: 16px 24px;
  border-top: 1px solid var(--td-border-level-1-color);
  flex-shrink: 0;
  background-color: var(--td-bg-color-container);
}

.signal-state {
  font-size: 14px;
  line-height: 1.6;
  color: var(--td-text-color-secondary);
  overflow-wrap: anywhere;
}
.start-error {
  flex: 1 1 360px;
  max-width: 760px;
  min-width: 0;
  padding: 10px 14px;
  line-height: 1.6;
  overflow-wrap: anywhere;
  color: var(--td-error-color-active);
  background: var(--td-error-color-1);
  border-radius: 6px;
}

.start-live-btn {
  min-width: 200px;
  height: 48px;
  font-size: 16px;
  font-weight: 500;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  line-height: 1;
}

.start-live-btn :deep(.t-icon) {
  margin-right: 6px;
}

.start-live-btn :deep(.t-loading) {
  margin-right: 6px;
}

.custom-file-list {
  display: flex;
}
.custom-file-item {
  position: relative;
}
.custom-file-item img {
  width: 140px;
  height: 80px;
  border-radius: 4px;
  object-fit: cover;
}
.custom-file-item .item-actions {
  position: absolute;
  right: 4px;
  top: 4px;
  display: flex;
  gap: 4px;
}

.cover-upload-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.basic-info-card :deep(.t-form-item) {
  margin-bottom: 8px;
}

.basic-info-card :deep(.t-form-item__label) {
  padding-bottom: 4px;
  font-size: 12px;
}

/* 旧自定义上传触发样式已移除，采用 TDesign 默认卡片布局 */

.cover-preview .preview-container img {
  max-width: 140px;
  max-height: 80px;
  border-radius: 4px;
  object-fit: cover;
}
.cover-preview .preview-actions {
  position: absolute;
  top: 4px;
  right: 4px;
  display: flex;
  gap: 4px;
}

.stream-card { flex-shrink: 0; }

.stream-card,
 .status-card,
 .preview-card {
   margin-bottom: 0;
   min-width: 0;
 }

.stream-card :deep(.t-card__body),
.status-card :deep(.t-card__body),
.preview-card :deep(.t-card__body) {
  padding: 12px;
}

.stream-loading,
.stream-error {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding: 16px;
}

.stream-fields {
  display: grid;
  gap: 6px;
  margin-bottom: 14px;
}
.stream-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto;
  gap: 6px;
}
.stream-row :deep(.t-input__wrap) { min-width: 0; }
.obs-guide {
   margin-top: 8px;
   padding: 6px;
   background-color: var(--td-bg-color-secondarycontainer);
   border-radius: 4px;
   max-height: 160px;
   overflow-y: auto;
 }
.obs-guide h4 {
  margin: 0 0 4px 0;
  color: var(--td-text-color-primary);
  font-size: 14px;
}
.obs-guide p {
  margin: 0;
  color: var(--td-text-color-secondary);
  font-size: 11px;
  line-height: 1.4;
}
.obs-guide li {
  margin: 1px 0;
}

.status-monitor .status-indicator {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 8px;
}
.status-monitor .status-indicator .status-text h4 {
  margin: 0 0 2px 0;
  color: var(--td-text-color-primary);
  font-size: 13px;
}
.status-monitor .status-indicator .status-text p {
  margin: 0;
  color: var(--td-text-color-secondary);
  font-size: 12px;
}

.transcode-info h4 {
  margin: 0 0 8px 0;
  color: var(--td-text-color-primary);
  font-size: 14px;
}

.transcode-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.transcode-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 6px 10px;
  background-color: var(--td-bg-color-secondarycontainer);
  border-radius: 4px;
  font-size: 12px;
}
.transcode-item .quality {
  font-weight: 500;
  color: var(--td-text-color-primary);
}
.transcode-item .resolution {
  color: var(--td-text-color-secondary);
}
.transcode-item .bitrate {
  color: var(--td-text-color-placeholder);
  font-size: 11px;
}

.no-transcode {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 12px;
  color: var(--td-text-color-secondary);
  font-size: 12px;
}

.preview-info {
  display: flex;
  gap: 8px;
}
.preview-info .preview-cover img {
  width: 50px;
  height: 28px;
  border-radius: 3px;
  object-fit: cover;
}
.preview-info .preview-details {
  flex: 1;
  min-width: 0;
}
.preview-info .preview-details h3 {
  margin: 0 0 3px 0;
  color: var(--td-text-color-primary);
  font-size: 12px;
  word-break: break-all;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.preview-info .preview-details p {
  margin: 1px 0;
  color: var(--td-text-color-secondary);
  font-size: 10px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.start-status {
  margin-top: 8px;
}

 

/* 新增样式 */
.form-section {
  margin-bottom: 16px;
}

.section-title {
  margin: 0 0 8px 0;
  color: var(--td-text-color-primary);
  font-size: 14px;
  font-weight: 500;
}

/* 固定布局，无响应式 */

 
</style>
