// No internet required. Playwright serves the built web bundle over loopback.
const {chromium}=require('playwright')
const fs=require('node:fs'),http=require('node:http'),assert=require('node:assert/strict')
const files=new Map(fs.readdirSync('web').map(f=>[f,fs.readFileSync('web/'+f)]))
const types={js:'text/javascript',webmanifest:'application/manifest+json',html:'text/html',png:'image/png'}
const httpd=http.createServer((req,res)=>{
 const file=req.url.slice(1)||'index.html'
 if(!files.has(file)){res.writeHead(404);res.end();return}
 res.setHeader('Content-Type',types[file.split('.').pop()])
 res.end(files.get(file))
})
;(async()=>{
 await new Promise(yes=>httpd.listen(0,'127.0.0.1',yes))
 const browser=await chromium.launch({executablePath:process.env.WT_CHROME||undefined})
 try{
    const ctx=await browser.newContext({viewport:{width:360,height:800},isMobile:true,hasTouch:true})
    const url='http://127.0.0.1:'+httpd.address().port+'/'
    const errors=[]
    ctx.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(url))errors.push(r.url())})
    ctx.on('page',page=>page.on('pageerror',e=>errors.push(e.message)))
    const p=await ctx.newPage()
    await p.goto(url)
    await p.waitForFunction(()=>navigator.serviceWorker.controller!=null,undefined,{timeout:12000})
    await p.locator('.ageInput input').fill('8')
    await p.locator('.stretch').click()
    await p.locator('.nickname input').fill('Rae')
    await p.locator('.stretch').click()
    await p.locator('.arcLink').tap()
    await p.waitForFunction(()=>document.querySelector('.dbState')?.textContent.includes('ready'))
    await p.close()
    await ctx.setOffline(true)
    await new Promise(done=>httpd.close(done))
    const offline=await ctx.newPage()
    await offline.goto(url+'index.html')
    assert.equal(await offline.evaluate(()=>player().nick),'Rae')
    await offline.locator('.arcLink').tap()
    await offline.locator('.arcCard').first().tap()
    assert.equal(await offline.locator('.raceGate').count(),3)
    assert.deepEqual(errors,[])
    console.log('Web app offline cold start, player and three racing lanes verified with the local server stopped.')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>httpd.close())
