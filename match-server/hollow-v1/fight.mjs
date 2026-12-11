import {getModifier} from './modules/enhancements.mjs'
const copies={mark:'copy-giltwing',guard:'copy-vaultback',strike:'copy-cinderlance'}
export const slotForMove = action => copies[action]
export const startFight=()=>({boss:20,hp:11,turn:1,used:[],charged:false,mark:0,shield:0,played:[],message:'Choose up to two cards. End turn resolves the forecast attack.'})
export const forecast=s=>[5,7,4][(s.turn-1)%3]
export function apply(s,a,loadout={mode:'casual'},partyCopies={}) {
 if(!s.hp||!s.boss)return s
 if(a==='end'){
  const damage=Math.max(0,forecast(s)-s.shield),hp=Math.max(0,s.hp-damage)
  return {...s,hp,turn:s.turn+(hp?1:0),shield:0,used:[],message:'Boss attack dealt '+damage+' damage.'}
 }
 if(!Object.hasOwn(copies,a)||s.used.includes(a)||s.used.length>=2||(a==='mark'&&s.mark))return s
 const next={...s,used:[...s.used,a],played:[...s.played,partyCopies[a] ?? copies[a]]}
 const bonus=s.charged?{damage:0,shield:0}:getModifier({...loadout,actionKind:a==='guard'?'intercept':a==='strike'&&s.mark?'setup-hit':'none'})
 next.charged=s.charged||Boolean(bonus.damage||bonus.shield)
 if(a==='mark')return {...next,mark:1,message:'Dust Trace marked the boss.'}
 if(a==='guard')return {...next,shield:s.shield+5+bonus.shield,message:'Shell Fold granted '+(5+bonus.shield)+' shield.'}
 const damage=3+(s.mark?4:0)+bonus.damage
 return {...next,boss:Math.max(0,s.boss-damage),mark:0,message:'Wick Pierce dealt '+damage+' damage.'}
}
export function replay(actions,loadout,partyCopies={}){
 let s=startFight()
 for(const a of actions){const n=apply(s,a,loadout,partyCopies);if(n===s)throw Error('Illegal action in replay');s=n}
 return s
}
