import type {Topic} from '../../stores/health'
export type Picture='trial'|'obs'|'chat'|'skin'|'live'|'migrate'|'log'|'repair'|'performance'|'gift'|'move'|'display'
export type HelpTopic={
 id:Topic|'skin'|'gift'|'move'|'display'
 title:string; picture:Picture; path:string; label:string
 tips:readonly string[]
}
export const reasons:HelpTopic[]=[
 {id:'obs',title:'OBS 连不上怎么办？',picture:'obs',path:'/live/room?tab=obs',label:'去测试连接',
  tips:['手动推流和浏览器挂件不需要连接。只在自动控制时，才去 OBS 打开 WebSocket 服务器设置。','启用服务，保留身份认证。核对端口，在本机填服务器密码。','点「测试连接」。只加浏览器挂件或手动推流可跳过。']},
 {id:'live',title:'显示「开播未确认」？',picture:'live',path:'/live/room',label:'核对房间',
  tips:['先看 OBS 是否还在推流。不想继续传画面，先在 OBS 停止直播。','再核对 A 站房间状态，避免重复开播。','若提示 380008，平台暂不允许开播。记下时间和平台码再反馈。']},
 {id:'chat',title:'为什么看不到弹幕？',picture:'chat',path:'/live/danmu?tab=feed',label:'看实时弹幕',
  tips:['未开播时没有场次很正常。已开播请检查房间号和连接状态。','在「显示的消息」选对观众端或主播端，勾选类型并保存。','需要排练时先停止推流，以免测试消息上屏。']},
 {id:'overlay',title:'挂件一片空白？',picture:'display',path:'/live/room?tab=obs',label:'查看挂件链接',
  tips:['保持工具箱打开，检查 OBS 里浏览器来源前的小眼睛。','复制对应挂件的固定地址。投票和抽奖用同一条，工具要另加一条。旧版临时模拟链接需换掉。','核对观众端开关和过滤规则。挂件不需要 OBS 密码。']},
 {id:'settings',title:'不小心改乱了设置？',picture:'repair',path:'/system/rescue?issue=settings',label:'查看恢复点',
  tips:['先保存正在编辑的内容，确认已下播。','在「故障自救」里核对备份时间，再恢复。','没有恢复点时无法回到过去。调好设置后点「记住当前」。']},
 {id:'migrate',title:'没找到一代设置？',picture:'migrate',path:'/system/settings?tab=migrate',label:'去查找一代',
  tips:['先登录要使用的账号，点「一代迁移」。','还没找到？在一代点「配置备份」，把 backup.zip 放在桌面或下载目录。','回来点「重新查找」，预览后再确认。只导入可信的小程序。']},
 {id:'slow',title:'电脑卡顿或闪退？',picture:'performance',path:'pilot:mode',label:'打开性能模式',
  tips:['选「省资源」，减少工具箱的界面刷新。','如果 OBS 仍在丢帧，打开 OBS 的「统计」查看网络或编码提示。','闪退后重新打开，导出日志前勾选「附上上次运行的异常分类」。']},
 {id:'gift',title:'礼物没触发超级聊？',picture:'gift',path:'/live/danmu?tab=sc',label:'设置超级聊',
  tips:['开启超级聊和礼物触发，核对最低档。免费礼物选「按件数」。','多次凑满可选「一段时间内凑满也能置顶」。','需要上屏，勾选「在 OBS 显示」并保存。']},
 {id:'skin',title:'改了颜色没有生效？',picture:'skin',path:'/live/danmu?tab=skin',label:'检查皮肤',
  tips:['预览效果只给你看。点「应用皮肤」后再看挂件。','核对观众画面与主播桌面。旧模板可检查「编辑分类样式」。']},
 {id:'move',title:'桌面挂件不能拖动？',picture:'move',path:'/live/room?tab=obs',label:'管理桌面挂件',
  tips:['回到打开挂件的地方，点「允许拖动」。','拖住挂件顶部移动，摆好后再开启鼠标穿透。']},
 {id:'general',title:'还是没解决，怎么反馈？',picture:'log',path:'/system/rescue',label:'去导出日志',
  tips:['在「系统 → 故障自救」选择遇到的问题，点「导出故障日志」。','把生成的 ZIP、出错时间和操作步骤发给开发者。','无需发送密码、串流密钥或整份备份。']}
]
export const quick=[
 {picture:'trial',title:'先模拟一场',body:'请先停止推流。模拟会显示在已有挂件上，结束后自动恢复。',label:'去模拟',path:'/live/room?tab=simulation'},
 {picture:'skin',title:'选一个喜欢的皮肤',body:'试试字体和颜色，满意后点「应用皮肤」。',label:'挑皮肤',path:'/live/danmu?tab=skin'},
 {picture:'display',title:'让弹幕上屏',body:'复制弹幕流链接，在 OBS「来源」点 ＋，添加「浏览器」。',label:'找挂件链接',path:'/live/room?tab=obs'},
 {picture:'live',title:'检查画面和声音',body:'扫码登录，再核对画面、麦克风、标题和封面。',label:'打开开播助手',path:'pilot:guide'}
] as const
