# Plays the island tutorial from a fresh save, tapping only where Lin's finger points.
# Fails on: ✕ loops, steps with nothing to tap, page errors. Run: python3 tools/tutorial_sim.py
import asyncio,json,sys
from playwright.async_api import async_playwright
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch()
    pg=await (await b.new_context(viewport={'width':390,'height':800},locale='th-TH')).new_page()
    errs=[];pg.on('pageerror',lambda e:errs.append(e.stack[:300]))
    await pg.route('**/raw.githubusercontent.com/**',lambda r:r.abort())
    await pg.goto('file://'+__import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__),'..','app','src','main','assets','index.html'))+'')
    await pg.wait_for_timeout(2500)
    await pg.evaluate("()=>{try{localStorage.clear()}catch(e){}}")
    await pg.reload(); await pg.wait_for_timeout(2500)
    last=[];xs=0;stuck=0;prevkey=None
    for step in range(260):
      st=await pg.evaluate("""()=>{const h=document.getElementById('tutHand'),c=document.getElementById('tutCoach');
        const modal=document.getElementById('modal').style.display==='flex';
        let tgt=null;if(h.style.display==='block'){const x=parseFloat(h.style.left),y=parseFloat(h.style.top)-12;const e=document.elementFromPoint(x,y);tgt=e?(e.closest('button')?.textContent||e.className||e.tagName).toString().trim().slice(0,30):null;}
        return {hand:h.style.display==='block'?[parseFloat(h.style.left),parseFloat(h.style.top)-12]:null,tgt,say:c.style.display==='flex'?c.querySelector('.say').textContent.slice(0,90):'',modal,tut:S.tut,home:!!S.home,work:S.work?S.work.kind:null,sheet:typeof sheetOn==='function'&&sheetOn()?curSheet:null,hires:Object.keys(S.hires||{}).length,lv:S.lv,firstBtn:document.querySelector('#modal .btn')?.textContent}}""")
      key=(st['tut'],st['say'][:40],st['sheet'])
      line=f"{step} tut={st['tut']} lv={st['lv']} sheet={st['sheet']} work={st['work']} tgt={st['tgt']} | {st['say']}"
      print(line)
      if st['hires']>0 and st['tut']>=7: print('DONE: hired, tutorial finished'); break
      if await pg.evaluate("()=>typeof showcaseOpen==='function'&&showcaseOpen()"):
        await pg.click('#scNext'); await pg.wait_for_timeout(400); continue
      if st['modal']:
        await pg.evaluate("()=>{const b=[...document.querySelectorAll('#modal .btn')];(b.find(x=>/ไปสร้าง|ตกลง|เยี่ยม|รับ/.test(x.textContent))||b[b.length-1])?.click()}")
        await pg.wait_for_timeout(500);continue
      if st['tgt']=='✕': xs+=1
      else: xs=0
      if xs>=3: print('!!! LOOP: keeps pointing at ✕'); break
      if st['hand']:
        await pg.mouse.click(*st['hand']); await pg.wait_for_timeout(700)
      else:
        # nothing to tap: fast-forward time (work, crops, construction)
        await pg.evaluate("""()=>{if(S.work){S.work.arrive=now()-1;S.work.end=now()-1;}
          for(const b of Object.values(S.grid)){if(b.job)b.job.s-=99999e3;if(b.site&&b.site.s)b.site.s-=99999e3;if(b.site&&b.site.end)b.site.end=now()-1;}
          for(const h of Object.values(S.hires||{}))h.until=Math.max(h.until,now()+9e5);}""")
        await pg.wait_for_timeout(1500)
      if key==prevkey and not st['hand']: stuck+=1
      else: stuck=0
      prevkey=key
      if stuck>6: print('!!! STUCK with no pointer'); break
    print('errors',errs)
    await b.close()
asyncio.run(main())
