import spring from '../../../../native/assets/imgs/club/spring.svg?inline'
import valor from '../../../../native/assets/imgs/club/valor.svg?inline'
import cloud from '../../../../native/assets/imgs/club/cloud.svg?inline'
import moon from '../../../../native/assets/imgs/club/moon.svg?inline'
import {iconPath} from '../../../../native/model/club'
export {moon}
const symbols:Record<string,string>={spring,valor,cloud}
export function markSource(id:string,base=''){
 const url=iconPath(id)||id
 const match=/^\/imgs\/club\/(spring|valor|cloud)\.svg$/.exec(url)
 return match?symbols[match[1]!]:/^\/assets\/[a-f0-9-]{36}\.png$/.test(url)&&base?base+url:''
}
