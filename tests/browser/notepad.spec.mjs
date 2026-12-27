import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';

test('notepad PDF preserves previous quantity totals while showing only item and cost',async({page})=>{
  await page.goto('http://127.0.0.1:4174/');
  const download=page.waitForEvent('download');
  await page.evaluate(async()=>{
    const {notepad}=await import('/src/documents.ts');
    notepad({event:{id:'fixture',name:'Fixture event',event_date:'2026-12-27'},
      palace:{id:'venue',name:'Fixture venue'},items:[
        {id:'one',name:'Fuel',quantity:2,rate:12500},
        {id:'two',name:'Transport',quantity:1,rate:50000},
        {id:'three',name:'No cost yet',quantity:1,rate:0}
      ]});
  });
  const file=await download;
  const content=await readFile(await file.path(),'latin1');
  expect(content).toContain('Fuel');
  expect(content).toContain('Transport');
  expect(content).toContain('750');
  expect(content).not.toMatch(/\b(?:Quantity|Rate|GST|Tax)\b/);
});
