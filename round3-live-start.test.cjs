'use strict'
// No external requests. Fixtures use the same service and Axios interceptors as the Windows package.
const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path')
const dir=path.join(process.env.PHASE4_APP||__dirname,'node_modules/acfunlive-http-api/dist')
const {LiveService}=require(path.join(dir,'services/LiveService.js'))
const {HttpClient}=require(path.join(dir,'core/HttpClient.js'))
const {startError,liveIdFrom}=require(path.join(dir,'services/LiveStartResult.js'))
const {buildCookieString}=require(path.join(dir,'core/ApiUtils.js'))
const off={result:380023,error_msg:'未开播'}
const active={result:1,data:{liveId:'room-321',streamName:'s+pid&r'}}
function scenario(start,status=off) {
 const http=new HttpClient({retryCount:2}),calls=[]
 const account={userID:11,deviceID:'dev?ice',serviceToken:'tmp+/=test#',cookies:['user=foo==; SameSite=Lax']}
 http.getValidatedTokenInfo=()=>({tokenInfo:{...account}})
 http.client.defaults.adapter=async config=>{
  const url=new URL(config.url),op=url.pathname.split('/').pop()
  calls.push({op,url,config})
  if(!['startPush','status'].includes(op))throw Error('Unexpected API')
  const reply=op==='startPush'?start:status
  if(typeof reply==='function')return reply(config,account)
  return {status:200,data:reply,config,headers:{}}
 }
 const svc=new LiveService(http)
 const run=()=>svc.startLiveStream('直播彈幕工具箱開發測試','data:image/jpeg;base64,/9j/2Q==','s+pid&r',false,false,2,203)
 return {run,calls,account,svc,ops:()=>calls.map(c=>c.op)}
}
test('开播 · 平台只有 error_msg 时保留原因和平台码，确认状态时不重发',async()=>{
 const s=scenario({result:7004,error_msg:'请更换封面'})
 const r=await s.run()
 assert.equal(r.success,false);assert.match(r.error,/7004.+请更换封面/);assert.doesNotMatch(r.error,/未知错误/)
 assert.deepEqual(s.ops(),['startPush','status'])
})
test('开播 · 兼容不同错误字段、空回包及纯错误码',()=>{
 for(const field of ['error_msg','msg','error','message','errorMsg','errorMessage']){
  assert.match(startError({data:{[field]:'请先完成认证'}},[]),/请先完成认证/)
 }
 assert.match(startError({result:0},[]),/平台码 0/)
 assert.match(startError({result:412},[]),/412/)
 assert.match(startError(undefined,[]),/未收到有效/)
 assert.match(startError(null,[],429),/HTTP 429/)
})
test('开播 · 回包中含敏感信息、HTML、嵌套对象及请求异常时不回显',async()=>{
 for(const msg of ['rtmp://example.invalid/a','cookie=hidden','Bearer test-secret','<b>hidden</b>','url?key=secret','s+pid&r','foo==','abc123abc123abc123abc123abc123','\nAuthorization: hidden', {api:'bad'}]){
  const f=scenario({result:2,error_msg:msg})
  const r=await f.run();assert.equal(r.success,false);assert.match(r.error,/未提供可显示的原因/)
 }
})
test('开播 · 勿将缺失、空白、布尔、对象或无效场次识别为直播',async()=>{
 for(const bad of [null,false,true,['ab'],{},'','0',' ',0,-2,'..','/other','undefined','null']){
   assert.equal(liveIdFrom({liveID:bad}),'')
 }
 const s=scenario({result:1,data:{}});const r=await s.run()
 assert(!r.success);assert.match(r.error,/缺少有效直播场次/);assert.deepEqual(s.ops(),['startPush','status'])
})
test('开播 · 实际 JPG 请求体、特殊字符、分类与 Cookie 填充均保留',async()=>{
 const s=scenario({result:'1',data:{liveID:'now'}})
 const got=await s.run()
 assert.deepEqual(got,{success:true,data:{liveID:'now'}})
 assert.deepEqual(s.ops(),['startPush'])
 const {url,config}=s.calls[0],q=url.searchParams
 assert.equal(q.get('streamName'),'s+pid&r');assert.equal(q.get('caption'),'直播彈幕工具箱開發測試')
 assert.equal(q.get('did'),s.account.deviceID);assert.equal(q.get('acfun.midground.api_st'),s.account.serviceToken)
 assert.deepEqual(JSON.parse(q.get('bizCustomData')),{typeId:203,type:[2,203]})
 assert(config.headers.Cookie.includes('user=foo==;'))
 assert.equal(buildCookieString(['abc=x=y=z; Path=/','next=Z=='],'A'),'abc=x=y=z; next=Z==; _did=A')
 assert.match(config.headers.getContentType(),/multipart\/form-data; boundary=/)
 assert(Buffer.isBuffer(config.data));assert(config.data.includes(Buffer.from([255,216,255,217])))
 assert.equal(config.maxRedirects,0)
})
test('开播 · 超时、限流、HTTP 5xx 及重定向只提交一次，最多只读核验一次',async()=>{
 for(const code of [0,429,500,502,307]){
  const failure=async config=>{throw Object.assign(Error('private request information'),{config,code:'ECONNRESET',response:code?{status:code,data:{error_msg:'请求受限'}}:undefined})}
  const s=scenario(failure,failure)
  const r=await s.run()
  assert(!r.success);assert.doesNotMatch(r.error,/private/);assert.deepEqual(s.ops(),['startPush','status'])
  if(code===429)assert.match(r.error,/429.+请求受限/)
 }
})
test('开播 · 回执丢失后只认同一账号与同一条流，已直播时不要求重试',async()=>{
 const s=scenario(null,active)
 assert.deepEqual(await s.run(),{success:true,data:{liveID:'room-321',recovered:true}})
 assert.deepEqual(s.ops(),['startPush','status'])
 const other=scenario(null,{result:1,data:{...active.data,streamName:'different'}})
 const r=await other.run();assert(!r.success);assert.match(r.error,/勿重复开播/)
})
test('开播 · 写入或核对时账号切换会作废回包',async()=>{
 const swap=async(config,account)=>{account.userID=22;return {status:200,data:active,config,headers:{}}}
 const first=scenario(swap);assert(!(await first.run()).success);assert.deepEqual(first.ops(),['startPush'])
 const second=scenario(null,swap);assert(!(await second.run()).success);assert.deepEqual(second.ops(),['startPush','status'])
})

test('推流 · 获取配置和转码时保留特殊字符，过滤空行，兼容分开返回的密钥',async()=>{
 const http=new HttpClient({retryCount:0}), account={userID:7,deviceID:'d&?x',serviceToken:'st+/#=',cookies:['id=mock']},ops=[]
 http.getValidatedTokenInfo=()=>({tokenInfo:account})
 http.client.defaults.adapter=async config=>{
  const u=new URL(config.url)
  assert.equal(u.searchParams.get('acfun.midground.api_st'),account.serviceToken)
  assert.equal(u.searchParams.get('did'),account.deviceID)
  const op=u.pathname.split('/').pop()
  ops.push(op)
  if(op==='transcodeInfo')assert.equal(new URLSearchParams(config.data).get('streamName'),'a+b&d')
  const data=op==='config'?{rtmpServer:'rtmps://test.invalid/live',streamKey:'key?abc=xyz',streamName:'a+b&d'}:{transcodeInfoList:[null,{resolution:'1280x720'}]}
  return {config,status:200,data:{result:1,data},headers:{}}
 }
 const api=new LiveService(http),s=await api.getStreamSettings()
 assert(s.success);assert.equal(s.data.streamKey,'key?abc=xyz');assert.equal(s.data.rtmpServer,'rtmps://test.invalid/live')
 const rows=await api.getTranscodeInfo(s.data.streamName)
 assert(rows.success);assert.equal(rows.data.length,1);assert.equal(rows.data[0].resolution,'1280x720')
 assert.deepEqual(ops,['config','transcodeInfo'])
})
test('推流 · 备用请求能解析分开的地址以及带斜杠的签名',async()=>{
 const http=new HttpClient({retryCount:0}),api=new LiveService(http)
 http.getValidatedTokenInfo=()=>({tokenInfo:{userID:7,deviceID:'d',serviceToken:'fake',cookies:['id=mock']}})
 for(const data of [{streamName:'live',rtmpServer:'rtmps://test.invalid/live',streamKey:'live?sign=ab/cd=='},{streamPushAddress:['rtmps://test.invalid/live/live?sign=ab/cd==']}]){
  http.client.defaults.adapter=async config=>({config,status:200,headers:{},data:{result:1,data}})
  const result=await api.getStreamUrl('fixture')
  assert(result.success);assert.equal(result.data.streamName,'live');assert.equal(result.data.rtmpUrl,'rtmps://test.invalid/live');assert.equal(result.data.streamKey,'live?sign=ab/cd==')
 }
})
