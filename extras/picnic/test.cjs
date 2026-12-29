const fs=require('node:fs'),path=require('node:path')
const checkPicnic=()=>{
 const code=fs.readFileSync(path.join(__dirname,'Wondertrail-Picnic.html'),'utf8').split("<script>")[1].split("</script>")[0]
 const check=(a,m)=>{if(!a)throw Error(m)}
 let seed=781
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
 class Node{
   children=[];hidden=false;style={};textContent='';className=''
   append(...x){this.children.push(...x)} setAttribute(){} focus(){} replaceChildren(...x){this.children=x} get lastChild(){return this.children.at(-1)}
 }
 const card=new Node(),reset=new Node()
 const doc={getElementById:id=>id==="card"?card:reset,createElement:()=>new Node(),querySelector:()=>new Node()}
 const t=Function('document','window',code+';return {home,begin,play,results,deal,earn,records,questions:()=>questions}')(doc,{scrollTo(){}})
 let solved=0
 for(let i=0;i<6;i++)for(let level=0;level<3;level++)for(let r=0;r<1000;r++){
  const x=t.deal(i,level,r%5,random)
  check(!!x.q&&!!x.hint&&!!x.art&&x.choices.includes(x.answer)&&new Set(x.choices).size===x.choices.length,'choice check')
  let expected
  const nums=x.art.match(/\d+/g)?.map(Number)||[]
  const ask=x.q.match(/\d+/g)?.map(Number)||[]
  const [a,b,c,d]=nums
  if(i===0)expected=(x.art.match(/\p{Extended_Pictographic}/gu)||[]).length-(x.art.includes('−')?1:0)
  else if(x.art.includes(':')){const tm=60*a+b+c;expected=(Math.floor(tm/60)%12||12)+':'+('0'+tm%60).slice(-2)}
  else if(x.art.includes('%'))expected=ask[0]*(100-a)/100
  else if(x.art.includes('/'))expected=ask[0]*a/b
  else if(x.art.includes('× ?'))expected=(c-b)/a
  else if(x.art.includes('('))expected=a-b*c
  else if(x.art.includes('?'))expected=2*c-b
  else if(x.art.includes('+'))expected=a+b
  else if(x.art.includes('−'))expected=a-b
  else if(x.art.includes('×'))expected=a*b
  else if(x.art.includes('÷'))expected=a/b
  check(String(expected)===x.answer,JSON.stringify(x))
  solved++
 }
 for(let i=0;i<6;i++){
  t.home();card.children[2].children[i].onclick()
  check(card.lastChild.children[1].disabled,'lock')
  for(let l=0;l<3;l++){
   for(const score of [0,5]){
    t.begin(l)
    for(let j=0;j<5;j++){
     const ans=card.children[4],correct=t.questions()[j].answer
     if(!score)ans.children.find(b=>b.textContent!==correct).onclick()
     ans.children.find(b=>b.textContent===correct).onclick()
     check(!card.lastChild.hidden,'next available')
     card.lastChild.onclick()
    }
    check(t.records[i].open===l+(score?1:0),'progress')
   }
  }
  t.begin(0);check(t.records[i].open===3,'no regression')
 }
 console.log([solved,'answers checked, 36 complete rounds across six age bands'])
}
checkPicnic()
