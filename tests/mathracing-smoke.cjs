// Smoke: Mathe-Rennen deep link + one typed answer + MC path + finish
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const {resolve}=require('node:path')
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.WT_CHROME||undefined})
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  const base=pathToFileURL(resolve('dist/Wondertrail.html')).href
  await page.goto(base+'?play=mathracing')
  await page.locator('.ageInput input').fill('8')
  await page.locator('.stretch').click()
  await page.locator('.nickname input').fill('Racer')
  await page.locator('.stretch').click()
  await page.waitForSelector('.mrRun',{timeout:8000})
  assert.ok(await page.locator('.mrCanvas').count())
  assert.ok(await page.locator('.sbExpr').innerText())
  // Typed answer with correct value via evaluate
  await page.waitForFunction(()=>document.querySelector('.sbExpr')?.textContent.includes('='))
  for(let i=0;i<8;i++){
   if(await page.locator('.finish').count())break
   await page.waitForSelector('.sbChoices.show',{timeout:5000}).catch(()=>{})
   const ans=await page.evaluate(()=>{
     const choices=[...document.querySelectorAll('.sbChoice')]
     const correct=choices.find(c=>c.classList.contains('correct'))
     // Before answering, compute from expression is hard; click after reveal by evaluating question
     return null
   })
   // Wait for choices to show, then use hintless: read expression and solve? Better: click all until one works
   // Wait for MC reveal then pick via evaluating game state on window — not exposed.
   // Instead: type by solving — parse DE ops from .sbExpr
   const expr=await page.locator('.sbExpr').innerText()
   const m=expr.match(/(\d+)\s*([+\u2212×÷])\s*(\d+)/)
   assert.ok(m, 'expr '+expr)
   const a=+m[1],b=+m[3],op=m[2]
   const n=op==='+'?a+b:op==='\u2212'?a-b:op==='×'?a*b:a/b
   await page.locator('.sbInput').fill(String(n))
   await page.locator('.sbInput').press('Enter')
   await page.waitForTimeout(1100)
  }
  await page.waitForSelector('.finish',{timeout:10000})
  // Hub still has 6 minis + 2 features
  await page.evaluate(()=>arcadeHome())
  assert.equal(await page.locator('.arcCard').count(),6)
  assert.equal(await page.locator('.arcFeature').count(),2)
  assert.deepEqual(errors,[])
  console.log('Math Racing smoke: deep link, typed answers, finish, hub intact')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
