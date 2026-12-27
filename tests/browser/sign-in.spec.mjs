import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';

test('The production sign-in fits all target widths and guards business routes',async({page},testInfo)=>{
  await page.goto('/#/payments');
  await expect(page.getByRole('heading',{name:'Sign In',exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'Sign in',exact:true})).toBeEnabled();
  for(const width of [320,360,375,390,393,414,430,768,1024,1440]){
    await page.setViewportSize({width,height:844});
    await expect(page.getByRole('heading',{name:'Sign In',exact:true})).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if(width===390) await page.screenshot({path:testInfo.outputPath('darbar-mobile.png')});
  }
  await page.getByRole('button',{name:'Show password'}).click();
  await expect(page.getByLabel('Password',{exact:true})).toHaveAttribute('type','text');
  await page.getByRole('link',{name:'Forgot Password',exact:true}).click();
  await expect(page.getByLabel('Recovery email')).toBeVisible();
  await page.getByRole('link',{name:'Create Account',exact:true}).click();
  await expect(page.getByLabel('Username',{exact:true})).toBeVisible();
  await expect(page.getByLabel('Mobile number (+91)',{exact:true})).toBeVisible();
});

test('The public landing works from 320 to 1920 pixels and uses an isolated example budget',async({page},info)=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/');
  await expect(page.locator('#hero-title')).toBeVisible();
  await expect(page.getByText('EXAMPLE EVENT')).toBeVisible();
  for(const width of [320,375,390,430,768,1024,1366,1440,1920]){
    await page.setViewportSize({width,height:900});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if(width===390||width===1440) await page.screenshot({path:info.outputPath(`landing-${width}.png`)});
  }
  await expect(page.locator('.hero-art img')).toHaveJSProperty('complete',true);
  expect(await page.locator('.hero-art img').evaluate(img=>img.naturalWidth)).toBeGreaterThan(0);
  await page.getByRole('slider').fill('750');
  await expect(page.locator('.event-preview strong')).toHaveText('₹3,000');
  await page.getByRole('link',{name:'Supabase connection'}).click();
  await expect(page.getByRole('heading',{name:'Connect Supabase'})).toBeVisible();
});

test('A saved bill downloads as a multi-page PDF with a grid and sanitized labels',async({page})=>{
  await page.goto('http://127.0.0.1:4174/');
  const download=page.waitForEvent('download');
  await page.evaluate(async path=>{
    const {bill}=await import(path);
    await bill({id:'fixture',number:1,kind:'Temporary Bill',snapshot:{
      business:'Fixture Catering',phone:'',signature:'',event:'Fixture event',venue:'Fixture venue',
      date:'2026-12-27',notes:'Test GST note',charges:[{label:'Full Day',count:2,base:200000,overtime:0,adjustments:0}],
      wages:200000,misc:50000,
      items:Array.from({length:50},(_,i)=>({name:'Fixture item '+(i+1),quantity:1,unit:'',rate:1000,amount:1000}))
    }},'download');
  },'/src/documents.ts');
  const file=await download;
  const content=await readFile(await file.path(),'latin1');
  expect(file.suggestedFilename()).toBe('DARBAR-1.pdf');
  expect(content.startsWith('%PDF-')).toBe(true);
  expect((content.match(/\/Type \/Page\b/g)??[]).length).toBeGreaterThan(1);
  expect(content).toContain('Miscellaneous item');
  expect(content).toContain('Grand total');
  expect(content).toContain('2,500');
  expect(content).not.toMatch(/\b(?:GST|tax)\b/i);
});
