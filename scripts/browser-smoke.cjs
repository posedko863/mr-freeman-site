const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const assert = require('node:assert/strict');
(async () => {
  const server = spawn('python3', ['-m','http.server','8765','--bind','127.0.0.1'], {stdio:'ignore'});
  let browser;
  try {
    for(let i=0;i<30;i++){
      try { if((await fetch('http://127.0.0.1:8765/index.html')).ok) break; } catch {}
      await new Promise(r=>setTimeout(r,200));
    }
    browser = await chromium.launch({headless:true});
    for(const width of [320,375,430,1280]){
      const page = await browser.newPage({viewport:{width,height:800},isMobile:width<500,hasTouch:width<500});
      await page.route('**/*', route => new URL(route.request().url()).hostname==='127.0.0.1' ? route.continue() : route.abort());
      for(const file of ['index.html','chat.html','team.html']){
        const response = await page.goto('http://127.0.0.1:8765/'+file,{waitUntil:'domcontentloaded'});
        assert(response && response.ok(),file);
        assert(await page.locator('body').count()===1,file+' body');
        assert(await page.locator('meta[name=viewport]').count()===1,file+' viewport');
        console.log('PASS',width,file);
      }
      await page.close();
    }
  } finally { if(browser) await browser.close(); server.kill(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
