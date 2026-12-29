"""Apply to verified Duck Village browser artifact only. Default output stays disabled."""
import argparse
from pathlib import Path
p=argparse.ArgumentParser()
p.add_argument('source',type=Path);p.add_argument('output',type=Path)
p.add_argument('--mode',choices=['disabled','sdk-test','live'],default='disabled')
p.add_argument('--publisher')
p.add_argument('--approved',action='store_true',help='Only after actual H5 and domain approval plus consent configuration')
p.add_argument('--consent-ready',action='store_true')
a=p.parse_args()
import re
if a.mode=='live' and not (a.approved and a.consent_ready):p.error('Live mode requires verified H5/domain approval and consent configuration')
if a.mode!='disabled' and not re.fullmatch('ca-pub-[0-9]{16}',a.publisher or ''):p.error('Verified publisher required')
s=a.source.read_text()
assert 'meta name="browser-release"' in s
def change(old,new):
 global s
 assert s.count(old)==1,old
 s=s.replace(old,new,1)
adapter=Path(__file__).with_name('h5-rewarded.js').read_text()
change('let prices={},watching=null;', 'let prices={},watching=null;\n'+adapter+'\nconst h5Enabled='+str(a.mode!='disabled').lower()+'; let h5Paused=false; const h5Ads=createH5Rewarded({pause:()=>{h5Paused=true;if(AC)AC.suspend().catch(()=>{})},resume:()=>{h5Paused=false;if(AC&&!S.mute&&!document.hidden)AC.resume().catch(()=>{})}});')
change("if(webPublic){if(fail)fail();toast(L('เว็บยังไม่มีโฆษณา เล่นต่อได้โดยไม่ต้องดู','Ads are not available on the web. You can keep playing without them.'),3000);return}", "if(webPublic){if(watching)return;if(!h5Enabled){if(fail)fail();toast(L('โฆษณาเว็บยังไม่พร้อม','Web ads are not available yet.'),3000);return}watching=done;adFail=fail||null;toast(L('กำลังโหลดวิดีโอ…','Loading video…'),6000);h5Ads.request(window.onAdResult);return}")
change("show=!webPublic&&S.q>=8", "show=(!webPublic||h5Enabled)&&S.q>=8")
change("function snd(k){if(S.mute)return", "function snd(k){if(S.mute||(webPublic&&h5Paused))return")
change("last=t;acc+=dt;", "last=t;if(webPublic&&h5Paused)return;acc+=dt;")
change("รุ่นเว็บ: ไม่มีการซื้อเงินจริงหรือโฆษณา รับเพชรจากภารกิจได้ตามปกติ','Web edition: no real-money purchases or ads. Earn gems from quests as usual.", "รุ่นเว็บ: ไม่มีการซื้อเงินจริง รับเพชรจากภารกิจได้ตามปกติ','Web edition: no real-money purchases. Earn gems from quests as usual.")
if a.mode!='disabled':
 test=' data-adbreak-test="on"' if a.mode=='sdk-test' else ''
 tag=f'<script>window.adsbygoogle=window.adsbygoogle||[];window.adBreak=window.adConfig=function(o){{window.adsbygoogle.push(o)}};window.adConfig({{preloadAdBreaks:"on"}});</script><script async{test} crossorigin="anonymous" data-ad-client="{a.publisher}" src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client={a.publisher}"></script>'
 change('</head>',tag+'</head>')
a.output.write_text(s)
