$ErrorActionPreference='Stop'
$ProgressPreference='SilentlyContinue'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$managerType=[Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager,Windows.Media.Control,ContentType=WindowsRuntime]
$asTask=[System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetGenericArguments().Count -eq 1 -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
function Wait-AclMediaOperation($operation,[type]$resultType){
 $task=$asTask.MakeGenericMethod($resultType).Invoke($null,@($operation))
 if(!$task.Wait(3500)){throw 'timeout'}
 return $task.Result
}
$manager=Wait-AclMediaOperation ($managerType::RequestAsync()) $managerType
$matchesByPlayer=@{netease=@();qq=@()}
foreach($session in $manager.GetSessions()){
 $identity=[string]$session.SourceAppUserModelId
 if($identity -match '^(cloudmusic(\.exe)?|Netease\.CloudMusic(\.Music)?|[a-z0-9]+\.NetEaseMusic_[a-z0-9]+!App)$'){$matchesByPlayer.netease+=@($session)}
 elseif($identity -match '^(qqmusic(\.exe)?|Tencent\.QQMusic(\.QQMusic)?|[a-z0-9]+\.QQMusic_[a-z0-9]+!App)$'){$matchesByPlayer.qq+=@($session)}
}
$client=$env:ACL_MUSIC_TARGET
$action=$env:ACL_MUSIC_ACTION
$result=@{}
$accepted=$false
foreach($key in @('qq','netease')){
 $group=$matchesByPlayer[$key]
 if($group.Count -ne 1){continue}
 $s=$group[0]
 $info=$s.GetPlaybackInfo()
 $c=$info.Controls
 $cap=@{playing=([int]$info.PlaybackStatus -eq 4);play=[bool]$c.IsPlayEnabled;pause=[bool]$c.IsPauseEnabled;next=[bool]$c.IsNextEnabled;previous=[bool]$c.IsPreviousEnabled}
 if($key -eq $client -and $cap[$action]){
  $operation=switch($action){
   'play' {$s.TryPlayAsync()}
   'pause' {$s.TryPauseAsync()}
   'previous' {$s.TrySkipPreviousAsync()}
   'next' {$s.TrySkipNextAsync()}
  }
  if($operation){
   $accepted=Wait-AclMediaOperation $operation ([bool])
   if($accepted){
    Start-Sleep -Milliseconds 120
    $again=$s.GetPlaybackInfo()
    $cap.playing=([int]$again.PlaybackStatus -eq 4)
    $cap.play=[bool]$again.Controls.IsPlayEnabled
    $cap.pause=[bool]$again.Controls.IsPauseEnabled
   }
  }
 }
 $result[$key]=$cap
}
@{players=$result;accepted=$accepted}|ConvertTo-Json -Compress -Depth 4
