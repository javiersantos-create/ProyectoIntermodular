import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

test('la instalación ofrece instrucciones y usa el diálogo nativo cuando está disponible', async () => {
  const handlers: Record<string, (event?: any) => any> = {};
  const windowHandlers: Record<string, (event?: any) => any> = {};
  const button = {hidden:false, addEventListener:(name:string, fn:(event?:any)=>any)=>{handlers[name]=fn;}};
  const dialog = {open:false, showModal(){this.open=true;}, close(){this.open=false;}};
  const close = {addEventListener:(_name:string, fn:(event?:any)=>any)=>{handlers.close=fn;}};
  const elements: Record<string, unknown> = {'#install-open':button,'#install-dialog':dialog,'#install-close':close};
  const window = {matchMedia:()=>({matches:false}), addEventListener:(name:string,fn:(event?:any)=>any)=>{windowHandlers[name]=fn;}};
  runInNewContext(readFileSync('public/install.js','utf8'), {window,navigator:{},document:{querySelector:(key:string)=>elements[key]}});
  await handlers.click(); assert.equal(dialog.open,true); handlers.close(); assert.equal(dialog.open,false);
  let prevented=false, prompted=false;
  windowHandlers.beforeinstallprompt({preventDefault(){prevented=true;}, async prompt(){prompted=true;}});
  assert.equal(prevented,true); await handlers.click(); assert.equal(prompted,true); assert.equal(dialog.open,false);
  windowHandlers.appinstalled(); assert.equal(button.hidden,true);
});
