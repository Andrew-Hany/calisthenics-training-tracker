const $=selector=>document.querySelector(selector);
const main=$('#main');
const chartTooltip=document.createElement('div');
chartTooltip.className='chart-tooltip';
document.body.appendChild(chartTooltip);
function showChartTip(target,x,y){chartTooltip.textContent=target.dataset.chartTip;chartTooltip.classList.add('visible');const width=chartTooltip.offsetWidth;chartTooltip.style.left=`${Math.max(8,Math.min(x+14,window.innerWidth-width-8))}px`;chartTooltip.style.top=`${Math.max(8,y-48)}px`}
main.addEventListener('pointermove',event=>{const target=event.target.closest?.('[data-chart-tip]');if(target)showChartTip(target,event.clientX,event.clientY);else chartTooltip.classList.remove('visible')});
main.addEventListener('pointerleave',()=>chartTooltip.classList.remove('visible'));
main.addEventListener('focusin',event=>{const target=event.target.closest?.('[data-chart-tip]');if(target){const box=target.getBoundingClientRect();showChartTip(target,box.left+box.width/2,box.top)}});
main.addEventListener('focusout',()=>chartTooltip.classList.remove('visible'));
let vo2Selection=[];
function vo2GapLabel(a,b){
  const [start,end]=[a,b].sort();
  const from=new Date(`${start}T00:00:00Z`),to=new Date(`${end}T00:00:00Z`);
  const days=Math.round((to-from)/86400000);
  let months=(to.getUTCFullYear()-from.getUTCFullYear())*12+to.getUTCMonth()-from.getUTCMonth();
  if(to.getUTCDate()<from.getUTCDate())months--;
  if(months<1){const weeks=Math.max(1,Math.round(days/7));return `${weeks} ${weeks===1?'week':'weeks'} apart`}
  if(months<12)return `${months} ${months===1?'month':'months'} apart`;
  const years=Math.floor(months/12),remainder=months%12;
  return `${years} ${years===1?'year':'years'}${remainder?` ${remainder} ${remainder===1?'month':'months'}`:''} apart`;
}
function selectVo2Point(target){
  const point=target.closest?.('[data-vo2-point]');
  if(!point)return;
  const existing=vo2Selection.findIndex(selected=>selected.dataset.vo2Point===point.dataset.vo2Point);
  if(existing>=0)vo2Selection.splice(existing,1);
  else{if(vo2Selection.length===2)vo2Selection=[];vo2Selection.push(point)}
  main.querySelectorAll('[data-vo2-point]').forEach(dot=>dot.classList.toggle('selected',vo2Selection.includes(dot)));
  const output=main.querySelector('#vo2-comparison');
  if(!output)return;
  output.hidden=vo2Selection.length===0;
  if(!vo2Selection.length)return;
  const fromValue=output.querySelector('.vo2-from-value'),toValue=output.querySelector('.vo2-to-value'),delta=output.querySelector('.vo2-delta'),gap=output.querySelector('.vo2-gap');
  if(vo2Selection.length===1){fromValue.textContent=Number(vo2Selection[0].dataset.vo2Value).toFixed(1);toValue.textContent='—';delta.textContent='';gap.textContent='Select another dot';return}
  const [first,second]=vo2Selection;
  const from=Number(first.dataset.vo2Value),to=Number(second.dataset.vo2Value),change=to-from;
  fromValue.textContent=from.toFixed(1);
  toValue.textContent=to.toFixed(1);
  delta.textContent=`${change>=0?'+':''}${change.toFixed(1)} mL/kg/min`;
  gap.textContent=vo2GapLabel(first.dataset.vo2Date,second.dataset.vo2Date);
}
main.addEventListener('click',event=>selectVo2Point(event.target));
main.addEventListener('keydown',event=>{if((event.key==='Enter'||event.key===' ')&&event.target.closest?.('[data-vo2-point]')){event.preventDefault();selectVo2Point(event.target)}});
let paceSelection=[];
function selectPacePoint(target){
  const point=target.closest?.('[data-pace-point]');
  if(!point)return;
  const existing=paceSelection.findIndex(selected=>selected.dataset.pacePoint===point.dataset.pacePoint);
  if(existing>=0)paceSelection.splice(existing,1);
  else{if(paceSelection.length===2)paceSelection=[];paceSelection.push(point)}
  main.querySelectorAll('[data-pace-point]').forEach(dot=>dot.classList.toggle('selected',paceSelection.includes(dot)));
  const output=main.querySelector('#pace-comparison');
  if(!output)return;
  output.hidden=paceSelection.length===0;
  if(!paceSelection.length)return;
  const fromValue=output.querySelector('.vo2-from-value'),toValue=output.querySelector('.vo2-to-value'),delta=output.querySelector('.vo2-delta'),gap=output.querySelector('.vo2-gap');
  const [first,second]=paceSelection;
  const speed=progressFilter==='cycling';
  const rounded=dot=>Number(Number(dot.dataset.paceValue).toFixed(speed?1:0));
  const from=rounded(first);
  fromValue.textContent=speed?from.toFixed(1):paceLabel(from);
  if(!second){toValue.textContent='—';delta.textContent='';gap.textContent='Select another dot';return}
  const to=rounded(second);
  toValue.textContent=speed?to.toFixed(1):paceLabel(to);
  const change=to-from;
  delta.textContent=`${change>=0?'+':''}${speed?change.toFixed(1):change} ${speed?'km/h':'sec/km'}`;
  gap.textContent=vo2GapLabel(first.dataset.paceDate,second.dataset.paceDate);
}
main.addEventListener('click',event=>selectPacePoint(event.target));
main.addEventListener('keydown',event=>{if((event.key==='Enter'||event.key===' ')&&event.target.closest?.('[data-pace-point]')){event.preventDefault();selectPacePoint(event.target)}});
let state={program:[],baselines:[],activities:[],runs:[],rides:[],vo2Readings:[]};
let view='home',selectedActivityDate=null,activitiesTab='activities';
let stateLoaded=false,pendingProgramDay=null;
const savedYear=Number(localStorage.getItem('trainingYear'));
let selectedYear=[2026,2027,2028].includes(savedYear)?savedYear:Math.max(2026,Math.min(2028,new Date().getFullYear()));
$('#year-filter').value=String(selectedYear);
const inSelectedYear=entry=>String(entry.date||'').startsWith(`${selectedYear}-`);
const yearAnchor=()=>selectedYear===new Date().getFullYear()?todayISO():`${selectedYear}-12-31`;
let workoutDay=null;
let workoutDate=null;
let workoutOriginDate=null;
let workoutOpenGroup=null;
let workoutPistolLevel=null;
let workoutPistolDrafts={};
let enduranceEdit=null;
let runningFormOpen=false;
let cyclingFormOpen=false;
let trainingMetric=['running','cycling','calisthenics'].includes(localStorage.getItem('trainingMetric'))?localStorage.getItem('trainingMetric'):'running';
let trainingPeriod=['week','month'].includes(localStorage.getItem('trainingPeriod'))?localStorage.getItem('trainingPeriod'):'month';
const RUN_PLAN=[
  {name:'Easy long run',short:'Build endurance at a conversational effort',target:'Around your current 8 km range',cue:'Keep this genuinely easy. Extend distance only when the current distance feels comfortable.'},
  {name:'Intervals',short:'Practice faster repeats with easy recoveries',target:'10% faster than last week’s best 5 km pace',cue:'Use the fastest 5 km pace from last week as the reference. The interval goal is 10% less time per kilometre.'},
  {name:'Steady pace run',short:'Run at your normal sustainable pace',target:'Match or improve your recent 5 km pace',cue:'Use your best 5 km pace from the last two weeks as the reference. Match it or improve a little.'}
];
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const localISO=date=>`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
const todayISO=()=>localISO(new Date());
const pretty=date=>new Date(`${date}T12:00:00`).toLocaleDateString(undefined,{weekday:'short',day:'numeric',month:'short',year:'numeric'});
const pistolLevels=()=>state.program.flatMap(day=>day.exercises).find(ex=>ex.id==='d4e1')?.levels||[];
const chosenPistolLevel=()=>pistolLevels().find(x=>x.id===localStorage.getItem('pistolLevel'))?.id||pistolLevels()[0]?.id;
const exerciseAtLevel=(ex,levelId)=>{const level=ex.levels?.find(x=>x.id===levelId);return level?{...ex,...level,id:ex.id,levelId:level.id}:ex};
const dayForActivity=activity=>{const day=state.program[activity.day-1];if(activity.planVersion==='abc-2026')return day;if(activity.planVersion==='abc-floor-2026'){const floor=day.legacy.legacyExercises.find(ex=>ex.id==='d2e4');return {...day,exercises:day.exercises.map(ex=>ex.id==='d2e4'?floor:ex)}}const old=day.legacy;return activity.day===2&&activity.planVersion==='floor-only-2026'?{...old,goal:old.legacyGoal,equipment:old.legacyEquipment,trainingInstructions:old.legacyTrainingInstructions,note:old.legacyNote,exercises:old.legacyExercises,planVersion:activity.planVersion}:old};
const editableDayForActivity=activity=>{const current=state.program[activity.day-1];if(activity.day===2&&['floor-only-2026','abc-floor-2026'].includes(activity.planVersion)){const floor=current.legacy.legacyExercises.find(ex=>ex.id==='d2e4');return {...current,planVersion:'abc-floor-2026',exercises:current.exercises.map(ex=>ex.id==='d2e4'?floor:ex)}}return [1,2,4].includes(activity.day)||activity.planVersion==='abc-2026'?current:dayForActivity(activity)};
const activityExercises=activity=>dayForActivity(activity).exercises.filter(ex=>!activity.groupId||exerciseGroupId(ex.id)===activity.groupId).map(ex=>exerciseAtLevel(ex,activity.progressionLevel||'assisted-pistol'));
const allExercises=()=>state.program.flatMap(d=>d.exercises.flatMap(ex=>ex.levels?ex.levels.map(level=>exerciseAtLevel(ex,level.id)):[ex]));
const activityFor=(date,day)=>state.activities.find(a=>a.date===date&&a.day===day);
const exerciseGroupId=id=>state.program.flatMap(day=>day.sections||[]).find(section=>(section.exerciseIds||[]).includes(id))?.id||({d1:'chest',d2:'back',d3:'core',d4:'legs',d5:'skills'})[String(id).slice(0,2)]||'other';
const exerciseGroupTitle=id=>state.program.flatMap(day=>day.sections||[]).find(section=>section.id===id)?.title||'Other exercises';
const groupActivities=()=>state.activities.flatMap(activity=>{
  const grouped=new Map();
  for(const [id,sets] of Object.entries(activity.sets||{})){
    const performed=sets.some(value=>typeof value==='number'?value>0:Number(value?.left||0)>0||Number(value?.right||0)>0);
    if(!performed)continue;
    const groupId=exerciseGroupId(id);
    if(!grouped.has(groupId))grouped.set(groupId,{});
    grouped.get(groupId)[id]=sets;
  }
  return [...grouped].map(([groupId,sets])=>({...activity,groupId,groupTitle:exerciseGroupTitle(groupId),sets,type:'calisthenics'}));
});
const groupsForDay=(date,day)=>groupActivities().filter(activity=>activity.date===date&&activity.day===day);
const groupsThisWeek=day=>{const start=localISO(weekStart(todayISO())),endDate=new Date(weekStart(todayISO()));endDate.setDate(endDate.getDate()+7);const end=localISO(endDate);return groupActivities().filter(a=>a.day===day&&a.date>=start&&a.date<end)};
const nextProgramDay=()=>state.program.find(d=>groupsThisWeek(d.day).length<(d.sections?.length||1))||null;
const allEntries=()=>[...groupActivities(),...state.runs.map(a=>({...a,type:'running'})),...state.rides.map(a=>({...a,type:'cycling'}))];
const durationText=seconds=>{const h=Math.floor(seconds/3600),m=Math.floor(seconds%3600/60),s=Math.round(seconds%60);return `${h?`${h}h `:''}${m}m ${s}s`};
const paceText=entry=>{const seconds=Math.round(entry.durationSeconds/entry.distanceKm),m=Math.floor(seconds/60),s=seconds%60;return `${m}:${String(s).padStart(2,'0')} /km`};

function bestOf(activity,exercise){
  if(exercise.levelId&&(activity?.progressionLevel||'assisted-pistol')!==exercise.levelId)return null;
  const sets=activity?.sets?.[exercise.id]||[];
  const values=sets.map(s=>exercise.unilateral?(typeof s?.left==='number'&&typeof s?.right==='number'?Math.min(s.left,s.right):null):s).filter(v=>typeof v==='number');
  return values.length?Math.max(...values):null;
}
function rankFor(activity,exercise){const value=bestOf(activity,exercise);if(value===null)return '';
  const scores=state.activities.map(a=>bestOf(a,exercise)).filter(v=>v!==null);
  const baseline=state.baselines.find(b=>b.name===exercise.name)?.value;
  if(typeof baseline==='number')scores.push(baseline);
  const rank=1+scores.filter(v=>v>value).length;const tied=scores.filter(v=>v===value).length>1;
  return `${tied?'Tied ':''}${rank===1?'1st best':rank===2?'2nd best':rank===3?'3rd best':`#${rank}`}`;
}
function bestKnown(name){const ex=allExercises().find(e=>e.name===name);const logged=ex?state.activities.map(a=>bestOf(a,ex)).filter(v=>v!==null):[];const baseline=state.baselines.find(b=>b.name===name)?.value;return Math.max(...logged,...(typeof baseline==='number'?[baseline]:[]),0)}
function setCount(activity){let n=0;for(const ex of activityExercises(activity)){for(const entry of activity.sets?.[ex.id]||[])n+=ex.unilateral?Number(Number(entry?.left)>0)+Number(Number(entry?.right)>0):Number(Number(entry)>0)}return n}
function weekStart(date){const d=new Date(`${date}T12:00:00`);d.setDate(d.getDate()-((d.getDay()+6)%7));d.setHours(12,0,0,0);return d}
function weekBars(){const start=weekStart(todayISO());const bars=[];for(let i=11;i>=0;i--){const d=new Date(start);d.setDate(d.getDate()-i*7);const end=new Date(d);end.setDate(end.getDate()+7);const count=allEntries().filter(a=>{const x=new Date(`${a.date}T12:00:00`);return x>=d&&x<end}).length;bars.push({label:`${d.getDate()}/${d.getMonth()+1}`,count,current:i===0})}return bars}
function setPass(activity,id,target,needed,unilateral=false){const entries=activity.sets?.[id]||[];return entries.filter(v=>unilateral?(typeof v?.left==='number'&&typeof v?.right==='number'&&v.left>=target&&v.right>=target):(typeof v==='number'&&v>=target)).length>=needed}
function skills(){const defs=[
  {goal:'Full planche',step:'Advanced tuck',rule:'Tuck planche 3 × 12 sec',day:5,check:a=>setPass(a,'d5e1',12,3)},
  {goal:'V-sit',step:'High L-sit',rule:'L-sit 3 × 15 sec + compression lifts 3 × 12',day:5,check:a=>setPass(a,'d5e6',15,3)&&setPass(a,'d5e7',12,3)},
  {goal:'One-arm push-up',step:'Assisted one-arm',rule:'Archer push-ups 3 × 8 each side',day:1,check:a=>setPass(a,'d1e1',8,3,true)},
  {goal:'Pistol squat',step:'Pistol negatives',rule:'Assisted pistols 3 × 8 each leg',day:4,check:a=>a.progressionLevel==='assisted-pistol'&&setPass(a,'d4e1',8,3,true)}
];return defs.map(d=>({...d,met:new Set(state.activities.filter(a=>a.form==='Good'&&a.discomfort==='None'&&d.check(a)).map(a=>a.date)).size}))}
function toast(message,bad=false){const el=$('#toast');el.textContent=message;el.classList.add('show');el.classList.toggle('error',bad);clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove('show'),3800)}
function nav(next){view=next;if(next==='activities')history.replaceState(null,'','#/'+(activitiesTab==='labs'?'labtest':'activities'));document.querySelectorAll('[data-view]').forEach(el=>{
  const selected=el.dataset.view===(next==='workout'?'calisthenics':next);
  el.classList.toggle('active',selected);
  if(selected)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current');
});$('#crumb').textContent=(next==='workout'?`WORKOUT / DAY ${workoutDay}`:`${next.toUpperCase()} / ${selectedYear}`);render();window.scrollTo({top:0,behavior:'smooth'})}
function openWorkout(day,date=todayISO(),groupId=null){workoutDay=day;workoutDate=date;workoutOriginDate=activityFor(date,day)?date:null;workoutOpenGroup=groupId;workoutPistolLevel=chosenPistolLevel();workoutPistolDrafts={};nav('workout')}

const weekDate=day=>{const d=weekStart(todayISO());d.setDate(d.getDate()+day-1);return localISO(d)};
function renderWeekDots(){document.querySelectorAll('#week-dots button').forEach(button=>{const day=Number(button.dataset.day),completed=groupsThisWeek(day).length,total=state.program[day-1]?.sections?.length||1;button.classList.toggle('done',completed>=total);button.classList.toggle('today',nextProgramDay()?.day===day);button.title=`Day ${day} · ${completed} of ${total} groups logged this week`;button.setAttribute('aria-label',`Day ${day} ${completed} of ${total} groups logged this week`)})}
function weeklyData(){const first=weekStart(`${selectedYear}-01-01`),last=weekStart(`${selectedYear}-12-31`),out=[];let previousMonth=-1;for(let d=new Date(first);d<=last;d.setDate(d.getDate()+7)){const end=new Date(d);end.setDate(end.getDate()+7);const inWeek=x=>{const v=new Date(`${x.date}T12:00:00`);return inSelectedYear(x)&&v>=d&&v<end};const cal=groupActivities().filter(inWeek),runs=state.runs.filter(inWeek),rides=state.rides.filter(inWeek),month=out.length===0?0:d.getMonth(),axisLabel=month!==previousMonth?new Date(selectedYear,month,1).toLocaleDateString('en-GB',{month:'short'}):'';previousMonth=month;out.push({label:d.toLocaleDateString('en-GB',{day:'numeric',month:'short'}),weekYear:d.getFullYear(),axisLabel,cal:cal.length,runKm:runs.reduce((n,x)=>n+x.distanceKm,0),rideKm:rides.reduce((n,x)=>n+x.distanceKm,0)})}return out}
function monthlyData(){const year=selectedYear;return Array.from({length:12},(_,i)=>{const month=String(i+1).padStart(2,'0'),prefix=`${year}-${month}`;return {year,label:new Date(year,i,1).toLocaleDateString(undefined,{month:'short'}),cal:groupActivities().filter(a=>a.date.startsWith(prefix)).length,runKm:state.runs.filter(r=>r.date.startsWith(prefix)).reduce((n,r)=>n+r.distanceKm,0),rideKm:state.rides.filter(r=>r.date.startsWith(prefix)).reduce((n,r)=>n+r.distanceKm,0)}})}
let progressFilter='5k';
const progressEvents=[
  {id:'5k',label:'5 km',km:5,seconds:'best5kSeconds',split:'5km'},
  {id:'10k',label:'10 km',km:10,seconds:'best10kSeconds',split:'10km'},
  {id:'half',label:'Half marathon',km:21.0975},
  {id:'full',label:'Marathon',km:42.195},
  {id:'cycling',label:'Cycling'}
];
const progressValue=value=>progressFilter==='cycling'?Number(value).toFixed(1)+' km/h':paceLabel(value)+'/km';
function progressPanel(){
  const series=progressEvents.map(event=>{
    const cycling=event.id==='cycling';
    const activities=(cycling?state.rides:state.runs).filter(inSelectedYear);
    const measured=cycling && activities.some(ride=>ride.maxSpeedKmh>0);
    const weeks=new Map();
    let entries=0;
    for(const activity of activities){
      let value;
      if(cycling){
        value=measured?activity.maxSpeedKmh:3600*activity.distanceKm/activity.durationSeconds;
      }else if(activity[event.seconds]>0){
        value=activity[event.seconds]/event.km;
      }else{
        value=paceSeconds(activity.bestPaces?.[event.split]);
        if(!value && Math.abs(activity.distanceKm-event.km)<=event.km*.015)
          value=activity.durationSeconds/activity.distanceKm;
      }
      if(!Number.isFinite(value)||value<=0)continue;
      entries++;
      const date=localISO(weekStart(activity.date));
      const prior=weeks.get(date);
      if(!prior||(cycling?value>prior.value:value<prior.value))weeks.set(date,{date,value});
    }
    const title=cycling?(measured?'Cycling max speed':'Fastest ride average'):event.label+' pace';
    return {...event,title,entries,points:[...weeks.values()].sort((a,b)=>a.date.localeCompare(b.date))};
  }).filter(event=>!['half','full'].includes(event.id)||event.entries>=3);
  const selected=series.find(event=>event.id===progressFilter)||series[0];
  progressFilter=selected.id;
  const filters=series.map(event=>`<button type="button" class="training-metric-button" data-progress-filter="${event.id}" aria-pressed="${event.id===selected.id}">${event.label}</button>`).join('');
  return chartPanel(selected.title,`Weekly best · ${selectedYear}`,`<div class="progress-filters" role="group" aria-label="Progress chart">${filters}</div>${paceLineChart(selected.points,selected.title)}`,'pace-feature');
}
main.addEventListener('click',event=>{
  const button=event.target.closest('[data-progress-filter]');
  if(!button)return;
  progressFilter=button.dataset.progressFilter;
  paceSelection=[];
  button.closest('.pace-feature').outerHTML=progressPanel();
  main.querySelector('[data-progress-filter][aria-pressed="true"]').focus({preventScroll:true});
});
function comparisonHero(id){return `<div class="vo2-compare-hero" id="${id}" aria-live="polite" hidden><div class="vo2-side"><strong class="vo2-from-value">—</strong></div><div class="vo2-change"><strong class="vo2-delta"></strong><span class="vo2-arrow">⟶</span><span class="vo2-gap"></span></div><div class="vo2-side"><strong class="vo2-to-value">—</strong></div></div>`}
function paceLineChart(points,title){
  const speed=progressFilter==='cycling';
  if(!points.length)return `<div class="chart-empty"><span class="empty-graph">⌁</span><strong>No entries for ${title} yet</strong><small>Weekly bests appear here when an effort is logged.</small></div>`;
  const nums=points.map(p=>p.value),lo=Math.min(...nums),hi=Math.max(...nums),pad=Math.max((hi-lo)*.2,speed?1:12),min=Math.max(0,lo-pad),max=hi+pad,w=640,h=174,left=48,right=12,top=15,bottom=35;
  const coords=points.map((p,i)=>({x:points.length===1?(left+w-right)/2:left+(w-left-right)*i/(points.length-1),y:top+(h-top-bottom)*(speed?max-p.value:p.value-min)/(max-min)}));
  const poly=coords.map(p=>`${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '),last=points.at(-1);
  const monthTicks=[];points.forEach((point,i)=>{if(i===0||point.date.slice(0,7)!==points[i-1].date.slice(0,7))monthTicks.push({i,date:point.date})});
  const visibleTicks=monthTicks.length>8?monthTicks.filter((_,i)=>i%2===0||i===monthTicks.length-1):monthTicks;
  return `<div class="line-wrap pace-line-wrap">${comparisonHero('pace-comparison')}<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${title} trend"><line x1="${left}" y1="${top}" x2="${w-right}" y2="${top}" class="grid-line"/><line x1="${left}" y1="${h-bottom}" x2="${w-right}" y2="${h-bottom}" class="grid-line"/><text x="2" y="${top+4}" class="axis-label">${speed?max.toFixed(1):paceLabel(min)}</text><text x="2" y="${h-bottom+4}" class="axis-label">${speed?min.toFixed(1):paceLabel(max)}</text>${coords.length>1?`<polyline points="${poly}" fill="none" stroke="#e4a26d" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`:''}${coords.map((p,i)=>`<g class="pace-point" data-pace-point="${i}" data-pace-date="${esc(points[i].date)}" data-pace-value="${points[i].value}" data-chart-tip="Week of ${esc(points[i].date)} · ${progressValue(points[i].value)}"><line class="vo2-guide" x1="${p.x}" x2="${p.x}" y1="${top}" y2="${h-bottom}" pointer-events="none"/><circle cx="${p.x}" cy="${p.y}" r="12" fill="transparent" tabindex="0" role="button" aria-label="Select ${title} for week of ${esc(points[i].date)}: ${progressValue(points[i].value)}"/><circle class="vo2-marker" cx="${p.x}" cy="${p.y}" r="4" fill="#e4a26d" stroke="white" stroke-width="2" pointer-events="none"/></g>`).join('')}${visibleTicks.map((tick,j)=>`<text x="${coords[tick.i].x}" y="${h-6}" text-anchor="${j===0?'start':j===visibleTicks.length-1?'end':'middle'}" class="axis-label month-tick">${esc(new Date(`${tick.date}T00:00:00Z`).toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'}))}</text>`).join('')}</svg><div class="chart-caption vo2-chart-caption"><strong>Latest: ${progressValue(last.value)}</strong></div></div>`;
}
function lineChart(points,color,label,unit){const values=points.filter(p=>Number.isFinite(p.value)).sort((a,b)=>a.date.localeCompare(b.date));if(!values.length)return `<div class="chart-empty"><span class="empty-graph">⌁</span><strong>No readings yet</strong><small>${esc(label)} will appear here after you log it.</small></div>`;const nums=values.map(p=>p.value),rawMin=Math.min(...nums),rawMax=Math.max(...nums),pad=Math.max((rawMax-rawMin)*.2,rawMax*.04,1),min=Math.max(0,rawMin-pad),max=rawMax+pad,w=640,h=174,left=40,right=12,top=15,bottom=35;const coords=values.map((p,i)=>({x:values.length===1?(left+w-right)/2:left+(w-left-right)*i/(values.length-1),y:top+(h-top-bottom)*(1-(p.value-min)/(max-min))}));const poly=coords.map(p=>`${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');const last=values.at(-1);const monthTicks=[];values.forEach((point,i)=>{if(i===0||point.date.slice(0,7)!==values[i-1].date.slice(0,7))monthTicks.push({i,date:point.date})});const visibleTicks=monthTicks.length>8?monthTicks.filter((_,i)=>i%2===0||i===monthTicks.length-1):monthTicks;return `<div class="line-wrap">${comparisonHero('vo2-comparison')}<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)} trend"><line x1="${left}" y1="${top}" x2="${w-right}" y2="${top}" class="grid-line"/><line x1="${left}" y1="${h-bottom}" x2="${w-right}" y2="${h-bottom}" class="grid-line"/><text x="2" y="${top+4}" class="axis-label">${max.toFixed(0)}</text><text x="2" y="${h-bottom+4}" class="axis-label">${min.toFixed(0)}</text>${coords.length>1?`<polyline points="${poly}" fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`:''}${coords.map((p,i)=>`<g class="vo2-point" data-vo2-point="${i}" data-vo2-date="${esc(values[i].date)}" data-vo2-value="${values[i].value.toFixed(1)}" data-chart-tip="Week of ${esc(values[i].date)} · ${values[i].value.toFixed(1)} ${esc(unit)}"><line class="vo2-guide" x1="${p.x}" x2="${p.x}" y1="${top}" y2="${h-bottom}" pointer-events="none"/><circle cx="${p.x}" cy="${p.y}" r="12" fill="transparent" tabindex="0" role="button" aria-label="Select VO2 max for week of ${esc(values[i].date)}: ${values[i].value.toFixed(1)} ${esc(unit)}"/><circle class="vo2-marker" cx="${p.x}" cy="${p.y}" r="4" fill="${color}" stroke="white" stroke-width="2" pointer-events="none"/></g>`).join('')}${visibleTicks.map((tick,j)=>`<text x="${coords[tick.i].x}" y="${h-6}" text-anchor="${j===0?'start':j===visibleTicks.length-1?'end':'middle'}" class="axis-label month-tick">${esc(new Date(`${tick.date}T00:00:00Z`).toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'}))}</text>`).join('')}</svg><div class="chart-caption vo2-chart-caption"><strong>Latest: ${last.value.toFixed(1)} ${esc(unit)}</strong></div></div>`}
function distanceBars(months,key,color,label){
  const peak=Math.max(...months.map(m=>m[key]),0);
  const step=peak>40?20:10;
  const ceiling=Math.max(step,Math.ceil(peak/step)*step);
  return `<div class="distance-chart" role="img" aria-label="${esc(label)} distance by month, scale 0 to ${ceiling} kilometres"><div class="distance-y-axis"><span>${ceiling}</span><span>${ceiling/2}</span><span>0</span></div><div class="distance-bars"><i class="distance-gridline top"></i><i class="distance-gridline middle"></i><i class="distance-gridline bottom"></i>${months.map(m=>`<div class="distance-week" tabindex="0" data-chart-tip="${esc(m.label)} ${m.year} · ${m[key].toFixed(1)} km"><div class="distance-bar-track"><div class="distance-column" style="height:${m[key]>0?Math.max(2,m[key]/ceiling*100):0}%;background:${color}"></div></div><span>${m.label}</span></div>`).join('')}</div></div>`
}
function trainingChartPanel(){
  const choices=[['running','👟','Running'],['cycling','🚲','Cycling'],['calisthenics','🏋️','Calisthenics']];
  return `<section class="panel story-panel training-chart-panel" id="training-chart"><div class="training-chart-head"><div><div class="eyebrow">TRAINING VOLUME</div><h2 id="training-chart-title">Running distance</h2></div><div class="training-metric-controls" role="group" aria-label="Choose activity">${choices.map(([value,icon,label])=>`<button type="button" class="training-metric-button" data-training-metric="${value}" aria-label="Show ${label.toLowerCase()}" aria-pressed="${trainingMetric===value}"><span class="training-metric-icon" aria-hidden="true">${icon}</span><span>${label}</span></button>`).join('')}</div></div><div class="training-chart-subhead"><div><strong id="training-chart-total"></strong><span id="training-chart-context"></span></div><div class="training-period-controls" role="group" aria-label="Chart period"><button type="button" data-training-period="week" aria-pressed="${trainingPeriod==='week'}">Week</button><button type="button" data-training-period="month" aria-pressed="${trainingPeriod==='month'}">Month</button></div></div><div id="training-chart-plot"></div></section>`;
}
function updateTrainingChart(){
  const root=$('#training-chart');if(!root)return;
  const config={running:{title:'Running distance',key:'runKm',color:'#e4a26d',unit:'km'},cycling:{title:'Cycling distance',key:'rideKm',color:'#5b84bd',unit:'km'},calisthenics:{title:'Calisthenics workouts',key:'cal',color:'#167d7f',unit:'workouts'}}[trainingMetric];
  const periods=trainingPeriod==='week'?weeklyData():monthlyData(),values=periods.map(period=>period[config.key]||0),peak=Math.max(0,...values),step=config.unit==='workouts'?(peak<=5?1:peak<=20?5:10):(peak<=10?2:peak<=50?10:peak<=120?20:50),rawCeiling=Math.max(step*2,Math.ceil(peak/step)*step),ceiling=config.unit==='workouts'&&rawCeiling%2?rawCeiling+step:rawCeiling,total=values.reduce((sum,value)=>sum+value,0),activeCount=values.filter(value=>value>0).length,average=activeCount?total/activeCount:0,averageText=`${average.toFixed(1)} ${config.unit}/${trainingPeriod}`,averageY=220-average/ceiling*220;
  root.querySelector('#training-chart-title').textContent=config.title;
  root.querySelector('#training-chart-total').textContent=config.unit==='km'?`${total.toFixed(1)} km`:`${total} ${total===1?'workout':'workouts'}`;
  root.querySelector('#training-chart-context').textContent=`${selectedYear} · ${activeCount} active ${trainingPeriod}${activeCount===1?'':'s'} · ${activeCount?`Avg ${averageText}`:'No activity'}`;
  root.querySelectorAll('[data-training-metric]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.trainingMetric===trainingMetric)));
  root.querySelectorAll('[data-training-period]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.trainingPeriod===trainingPeriod)));
  const tick=value=>config.unit==='km'?value.toFixed(value%1===0?0:1):String(value);
  const plot=root.querySelector('#training-chart-plot');plot.classList.toggle('weekly',trainingPeriod==='week');
  plot.innerHTML=`<div class="training-plot" role="group" aria-label="${config.title} by ${trainingPeriod} in ${selectedYear}; average across ${activeCount} active ${trainingPeriod}${activeCount===1?'':'s'}: ${averageText}"><div class="training-y-axis" aria-hidden="true"><span>${tick(ceiling)}</span><span>${tick(ceiling/2)}</span><span>0</span></div><div class="training-bar-area ${trainingPeriod}" style="--bar-count:${periods.length}"><div class="training-gridline top"></div><div class="training-gridline middle"></div><div class="training-gridline bottom"></div>${periods.map((period,index)=>{const value=values[index],amount=config.unit==='km'?`${value.toFixed(1)} km`:`${value} ${value===1?'workout':'workouts'}`,label=trainingPeriod==='week'?`Week of ${period.label} ${period.weekYear}`:`${period.label} ${selectedYear}`;return `<div class="training-bar-item" tabindex="0" aria-label="${esc(label)}: ${amount}" data-chart-tip="${esc(label)} · ${amount}"><div class="training-bar-track"><div class="training-bar" style="height:${value?Math.max(1.5,value/ceiling*100):0}%;background:${config.color}"></div></div><span class="training-bar-label">${esc(period.axisLabel??period.label)}</span></div>`}).join('')}${activeCount?`<div class="training-average-line" style="top:${averageY.toFixed(1)}px"><span>AVG ${averageText}</span></div>`:''}</div></div>`;
  if(trainingPeriod==='week')requestAnimationFrame(()=>{if(plot.scrollWidth<=plot.clientWidth)return;const index=values.findLastIndex(value=>value>0),item=plot.querySelectorAll('.training-bar-item')[index<0?periods.length-1:index];if(item)plot.scrollLeft=item.getBoundingClientRect().left-plot.getBoundingClientRect().left+plot.scrollLeft-plot.clientWidth*.65});
}
function chartPanel(title,subtitle,content,extraClass=""){return `<section class="panel story-panel ${extraClass}"><div class="panel-head"><h2>${title}</h2><span class="panel-sub">${subtitle}</span></div>${content}</section>`}
function runningBests(runs=state.runs.filter(inSelectedYear)){
  const distances=[['1 km',1,'1km'],['5 km',5,'5km'],['10 km',10],['Half marathon',21.0975],['Marathon',42.195]];
  const paceSeconds=value=>{const m=String(value||'').match(/^(\d+):(\d{2})$/);return m?Number(m[1])*60+Number(m[2]):null};
  return distances.map(([name,km,key])=>{const efforts=[];for(const r of runs){const exact10=km===10&&Number.isFinite(r.best10kSeconds);if(exact10)efforts.push({seconds:r.best10kSeconds,pace:paceLabel(Math.round(r.best10kSeconds/10)),date:r.date,source:'best effort'});else if(Number.isFinite(r.distanceKm)&&Number.isFinite(r.durationSeconds)&&Math.abs(r.distanceKm-km)<=Math.max(.015,km*.015))efforts.push({seconds:r.durationSeconds,pace:r.avgPace||paceText(r).split(' ')[0],date:r.date,source:r.id?.startsWith('strava-run-')?'moving time':'run time'});const split=key?paceSeconds(r.bestPaces?.[key]):null;if(split!==null)efforts.push({seconds:key==='5km'&&Number.isFinite(r.best5kSeconds)?r.best5kSeconds:Math.round(split*km),pace:r.bestPaces[key],date:r.date,source:'best effort'})}const best=efforts.sort((a,b)=>a.seconds-b.seconds)[0];return `<div class="best-row"><span>${name}</span><strong>${best?`${durationText(best.seconds)}<small>${esc(best.source)} · ${esc(best.pace)}/km · ${esc(best.date)}</small>`:'—'}</strong></div>`}).join('');
}
function paceSeconds(value){const match=String(value||'').match(/^(\d+):(\d{2})$/);return match?Number(match[1])*60+Number(match[2]):null}
function paceLabel(seconds){return `${Math.floor(Math.round(seconds)/60)}:${String(Math.round(seconds)%60).padStart(2,'0')}`}
function weekly5kPace(weeks){const first=weekStart(yearAnchor());first.setDate(first.getDate()-77);return weeks.map((week,i)=>{const start=new Date(first);start.setDate(start.getDate()+i*7);const end=new Date(start);end.setDate(end.getDate()+7);const values=state.runs.filter(r=>{const d=new Date(`${r.date}T12:00:00`);return inSelectedYear(r)&&d>=start&&d<end}).map(r=>{const split=paceSeconds(r.bestPaces?.['5km']);return split??(Math.abs(r.distanceKm-5)<=.075?Math.round(r.durationSeconds/r.distanceKm):null)}).filter(Number.isFinite);return {...week,pace:values.length?Math.min(...values):null}})}
function weeklyLine(weeks,key,color,unit,lowerIsBetter=false){const values=weeks.map((week,i)=>({i,value:week[key]})).filter(p=>Number.isFinite(p.value));if(!values.length)return `<div class="chart-empty"><strong>No ${esc(unit)} logged yet</strong><small>This chart fills in as you save activities.</small></div>`;if(key==='cal'&&!values.some(p=>p.value>0))return `<div class="chart-empty"><strong>No calisthenics workouts yet</strong><small>Each saved workout will add a point to this weekly trend.</small></div>`;const numbers=values.map(p=>p.value),lo=Math.min(...numbers),hi=Math.max(...numbers),span=Math.max(hi-lo,lowerIsBetter?30:1),min=Math.max(0,lo-span*.15),max=hi+span*.15,w=640,h=210,left=42,right=16,top=20,bottom=38;const xy=p=>({x:left+(w-left-right)*p.i/11,y:top+(h-top-bottom)*(lowerIsBetter?(p.value-min)/(max-min):1-(p.value-min)/(max-min))});const coords=values.map(xy);const label=v=>lowerIsBetter?paceLabel(v):String(Math.round(v));const points=coords.map((p,i)=>`<circle cx="${p.x}" cy="${p.y}" r="4" fill="${color}" tabindex="0" data-chart-tip="Week of ${esc(weeks[values[i].i].label)} · ${label(values[i].value)}${lowerIsBetter?'/km':' workouts'}"/>`).join('');const lines=[];for(let i=1;i<values.length;i++){if(values[i].i===values[i-1].i+1){const a=coords[i-1],b=coords[i];lines.push(`<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${color}" stroke-width="3" stroke-linecap="round"/>`)}}return `<div class="weekly-line"><svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(unit)} by week"><line x1="${left}" y1="${top}" x2="${w-right}" y2="${top}" class="grid-line"/><line x1="${left}" y1="${h-bottom}" x2="${w-right}" y2="${h-bottom}" class="grid-line"/><text x="2" y="${top+4}" class="axis-label">${label(lowerIsBetter?min:max)}</text><text x="2" y="${h-bottom+4}" class="axis-label">${label(lowerIsBetter?max:min)}</text>${lines.join('')}${points}${weeks.map((week,i)=>`<text x="${left+(w-left-right)*i/11}" y="${h-7}" text-anchor="middle" class="axis-label">${week.label}</text>`).join('')}</svg></div>`}
// Main training regions, assisting regions, and stabilizers for the programmed movement.
const muscleRules = [
  [/planche/i, ['Shoulders'], ['Chest','Serratus'], ['Triceps','Abs']],
  [/pike push/i, ['Shoulders'], ['Triceps','Serratus'], ['Abs']],
  [/diamond push/i, ['Triceps','Chest'], ['Shoulders'], ['Abs']],
  [/scapular push/i, ['Serratus'], [], ['Shoulders','Triceps','Abs']],
  [/push-up/i, ['Chest'], ['Triceps','Shoulders'], ['Abs','Serratus']],
  [/expander rows/i, ['Lats','Upper back'], ['Biceps','Shoulders'], ['Abs']],
  [/pull-apart|snow angel|shoulder hurdles|prone w/i, ['Upper back','Shoulders'], [], []],
  [/wall angel/i, ['Serratus','Upper back'], ['Shoulders'], []],
  [/back extension/i, ['Lower back'], ['Upper back'], ['Glutes']],
  [/bicycle/i, ['Abs','Obliques'], ['Hip flexors'], []],
  [/side plank/i, ['Obliques'], ['Glutes'], ['Shoulders','Abs']],
  [/bird dog/i, ['Glutes','Lower back'], ['Shoulders'], ['Abs','Obliques']],
  [/lying leg raises/i, ['Hip flexors'], [], ['Abs','Obliques']],
  [/l-sit/i, ['Hip flexors','Abs'], ['Quads'], ['Triceps','Shoulders']],
  [/pike compression/i, ['Hip flexors'], ['Abs'], ['Quads']],
  [/reverse crunch/i, ['Abs'], ['Obliques'], []],
  [/hollow body/i, ['Abs'], ['Hip flexors'], ['Obliques','Quads']],
  [/dead bug/i, ['Abs','Obliques'], ['Hip flexors'], []],
  [/rkc plank/i, ['Abs','Obliques'], [], ['Shoulders','Serratus','Glutes','Quads']],
  [/squat|lunge/i, ['Quads','Glutes'], ['Inner thighs'], ['Abs']],
  [/glute bridge/i, ['Glutes'], ['Hamstrings'], ['Abs','Obliques']],
  [/walkout/i, ['Hamstrings'], ['Glutes'], ['Abs']],
  [/calf/i, ['Calves'], [], []],
  [/adductor/i, ['Inner thighs'], [], []],
  [/hip abduction/i, ['Glutes'], [], []]
];
function muscleRoles(name){
  const rule=muscleRules.find(([pattern])=>pattern.test(name));
  if(rule)return {main:rule[1],helpers:rule[2],stabilizers:rule[3]};
}
// Each path describes the left half of a paired muscle region in the same body coordinates.
const muscleShapes = {
  Shoulders:'M35 44 Q24 44 24 61 Q31 61 39 48Z',
  Chest:'M49 49 Q43 45 37 48 L31 60 Q38 69 49 63Z',
  Biceps:'M26 61 Q20 67 21 81 Q28 78 31 63Z',
  Serratus:'M32 64 L39 68 L38 77 L33 74Z',
  Abs:'M49 67 Q42 65 40 71 L41 89 Q44 97 49 99Z',
  Obliques:'M33 76 L39 79 L40 96 L34 91Z',
  'Hip flexors':'M33 93 L43 100 L45 110 Q37 106 33 100Z',
  Quads:'M32 104 Q38 105 42 114 L38 145 Q28 137 30 117Z',
  'Inner thighs':'M44 108 L49 113 Q45 137 40 142Z',
  'Upper back':'M44 38 L49 42 L49 70 Q40 64 34 52 L38 46Z',
  Lats:'M32 62 Q38 65 46 72 L40 87 Q34 82 32 68Z',
  'Lower back':'M46 74 L49 74 L49 97 L39 95Z',
  Triceps:'M26 61 Q31 62 29 69 L23 82 Q19 76 26 61Z',
  Glutes:'M35 96 Q43 93 49 99 L49 111 Q43 120 32 112Z',
  Hamstrings:'M32 115 Q38 119 45 115 L39 145 Q31 143 32 115Z',
  Calves:'M33 150 Q40 148 39 161 L33 180 Q28 169 33 150Z'
};
function bodyMuscleFigure(front,color,attributes){
  const half='M50 37 L44 36 Q44 42 34 44 Q26 43 23 54 L18 76 L11 96 Q6 105 9 109 Q12 113 15 104 L20 98 L27 82 L32 70 Q33 84 32 94 Q27 107 29 123 L32 146 Q28 157 30 171 L31 183 L27 189 Q25 194 36 192 L39 187 L39 179 L43 157 L44 147 L49 119 L50 116Z';
  const regions=front?['Shoulders','Chest','Biceps','Serratus','Abs','Obliques','Hip flexors','Quads','Inner thighs']:['Shoulders','Upper back','Lats','Lower back','Triceps','Glutes','Hamstrings','Calves'];
    const pair=path=>`<path d="${path}"/><path transform="translate(100 0) scale(-1 1)" d="${path}"/>`;
    return `<figure><svg viewBox="3 5 94 192" aria-label="${front?'Front':'Back'} muscle map"><g fill="#e1e6e3">${pair(half)}<ellipse cx="50" cy="24" rx="10" ry="14"/></g>${regions.map(name=>`<g ${attributes(name)} fill="${color(name)}" stroke="white" stroke-width=".65">${pair(muscleShapes[name])}</g>`).join('')}</svg><figcaption>${front?'Front':'Back'}</figcaption></figure>`;
  }
function exerciseAnatomy(ex,tag){
  const mapping=muscleRoles(ex.name);
  const title=esc(ex.name);
  if(!mapping)return {heading:`<${tag}>${title}</${tag}>`, panel:''};
  const id=`anatomy-${tag}-${esc(ex.id)}`;
  const {main,helpers,stabilizers}=mapping;
  const color=name=>main.includes(name)?'#12686a':helpers.includes(name)?'#e5a464':stabilizers.includes(name)?'#7989b3':'#e1e6e3';
  const figure=front=>bodyMuscleFigure(front,color,()=> '');
  const heading=`<${tag}><button type="button" class="anatomy-toggle" aria-controls="${id}" aria-expanded="false">
    ${title}<span>Muscle map</span></button></${tag}>`;
  const panel=`<div id="${id}" class="exercise-anatomy-body" hidden>
    <div class="muscle-figures">${figure(true)}${figure(false)}</div>
    <div class="anatomy-legend"><p><b>Main</b> ${main.join(', ')}${/planche/i.test(ex.name)?' (front delts)':''}</p>${helpers.length?`<p><b>Assisting</b> ${helpers.join(', ')}</p>`:''}${stabilizers.length?`<p class="stabilizer"><b>Stabilizing</b> ${stabilizers.join(', ')}</p>`:''}</div></div>`;
  return {heading,panel};
}
document.addEventListener('click',event=>{
  const toggle=event.target.closest('.anatomy-toggle');
  if(!toggle)return;
  const panel=document.getElementById(toggle.getAttribute('aria-controls'));
  if(window.matchMedia('(max-width:760px)').matches){
    const sheet=document.createElement('dialog');
    sheet.className='anatomy-sheet';
    sheet.setAttribute('aria-labelledby','anatomy-sheet-title');
    const title=toggle.firstChild.textContent.trim();
    sheet.innerHTML=`<header><h2 id="anatomy-sheet-title">${esc(title)}</h2><button type="button" aria-label="Close muscle map" autofocus>×</button></header>`;
    const figures=panel.cloneNode(true);
    figures.removeAttribute('id');
    figures.hidden=false;
    sheet.append(figures);
    document.body.append(sheet);
    sheet.querySelector('button').onclick=()=>sheet.close();
    sheet.addEventListener('keydown',e=>{if(e.key==='Escape')e.stopPropagation()});
    sheet.addEventListener('close',()=>{
      sheet.remove();
      toggle.setAttribute('aria-expanded','false');
      toggle.focus({preventScroll:true});
    },{once:true});
    toggle.setAttribute('aria-expanded','true');
    sheet.showModal();
    return;
  }
  panel.hidden=!panel.hidden;
  toggle.setAttribute('aria-expanded',String(!panel.hidden));
});
function openMuscleExercises(muscleName){
  const logs=groupActivities().filter(inSelectedYear).sort((a,b)=>a.date.localeCompare(b.date));
  const seen=new Map();
  for(const ex of allExercises()){
    const rule=muscleRoles(ex.name); if(!rule) continue;
    const role=rule.main.includes(muscleName)?'Main':(rule.helpers.includes(muscleName)||rule.stabilizers.includes(muscleName))?'Assisting':null;
    if(!role||seen.has(ex.name)) continue;
    const history=logs.map(a=>({date:a.date,value:bestOf(a,ex)})).filter(x=>x.value>0);
    seen.set(ex.name,{ex,role,history,best:history.length?Math.max(...history.map(x=>x.value)):0});
  }
  const items=[...seen.values()].sort((a,b)=>(a.role===b.role?b.best-a.best:a.role==='Main'?-1:1));
  const sheet=document.createElement('dialog'); sheet.className='muscle-sheet';
  const row=item=>`<button type="button" class="muscle-exercise" data-exercise="${esc(item.ex.name)}"><span class="best-exercise"><img src="assets/${esc(item.ex.image)}" alt=""><span><b>${esc(item.ex.name)}</b><small><span class="role-${item.role.toLowerCase()}">${item.role}</span> · ${esc(item.ex.cue)}</small></span></span><strong>${item.best||'—'}${item.best?`<small>${esc(item.ex.unit)}</small>`:''}</strong></button>`;
  sheet.innerHTML=`<header><h2>${esc(muscleName)}</h2><button type="button" class="sheet-close" aria-label="Close">×</button></header>
    <div class="muscle-exercise-list">${items.length?items.map(row).join(''):'<p>No exercises mapped to this muscle yet.</p>'}</div>
    <div class="muscle-chart" hidden></div>`;
  document.body.append(sheet);
  sheet.querySelector('.sheet-close').onclick=()=>sheet.close();
  sheet.addEventListener('close',()=>sheet.remove(),{once:true});
  sheet.querySelectorAll('.muscle-exercise').forEach(btn=>btn.onclick=()=>{
    const item=seen.get(btn.dataset.exercise), chart=sheet.querySelector('.muscle-chart');
    sheet.querySelectorAll('.muscle-exercise').forEach(b=>b.classList.toggle('selected',b===btn));
    if(!item.history.length){chart.hidden=false;chart.innerHTML=`<h3>${esc(item.ex.name)}</h3><p>No sets logged yet.</p>`;return;}
    const w=320,h=140,pad=28,vals=item.history.map(x=>x.value),max=Math.max(...vals),min=Math.min(...vals,0);
    const x=i=>item.history.length===1?w/2:pad+i*(w-2*pad)/(item.history.length-1);
    const y=v=>h-pad-(v-min)*(h-2*pad)/Math.max(max-min,1);
    const points=item.history.map((p,i)=>`${x(i)},${y(p.value)}`).join(' ');
    chart.hidden=false;
    chart.innerHTML=`<h3>${esc(item.ex.name)}</h3><p>Best set each session</p>
      <svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(item.ex.name)} progress">
      <line x1="${pad}" y1="${h-pad}" x2="${w-pad}" y2="${h-pad}" stroke="#d8ddd9"/>
      <polyline points="${points}" fill="none" stroke="#12686a" stroke-width="2.5" stroke-linejoin="round"/>
      ${item.history.map((p,i)=>`<circle cx="${x(i)}" cy="${y(p.value)}" r="3.5" fill="#12686a"><title>${p.date}: ${p.value}</title></circle><text x="${x(i)}" y="${y(p.value)-8}" text-anchor="middle" font-size="11" fill="#17313b">${p.value}</text>`).join('')}
      <text x="${pad}" y="${h-6}" font-size="10" fill="#6b7a7d">${item.history[0].date.slice(5)}</text>
      <text x="${w-pad}" y="${h-6}" text-anchor="end" font-size="10" fill="#6b7a7d">${item.history.at(-1).date.slice(5)}</text></svg>`;
    chart.scrollIntoView({behavior:'smooth',block:'nearest'});
  });
  sheet.showModal();
}

function renderMuscleMap(){
  const logs=groupActivities().filter(inSelectedYear);
  const anchor=yearAnchor();
  const end=weekStart(anchor);
  const weeks=Array.from({length:8},(_,i)=>{
    const date=new Date(end);
    date.setDate(date.getDate()+(i-7)*7);
    return localISO(date);
  });
  const muscles=Object.fromEntries(Object.keys(muscleShapes).map(name=>[name,{
    score:0, days:new Set(), loggedWeeks:new Set(), comparisons:new Map(), weeklySets:new Map()
  }]));
  for(const activity of logs){
    const week=localISO(weekStart(activity.date));
    for(const exercise of activityExercises(activity)){
      const sets=(activity.sets[exercise.id]||[]).filter(v=>typeof v==='number'?v>0:v?.left>0||v?.right>0).length;
      if(!sets)continue;
      const rule=muscleRoles(exercise.name);
      if(!rule)continue;
      [...rule.main,...rule.helpers,...rule.stabilizers].forEach(name=>{
        const muscle=muscles[name], credit=sets*(rule.main.includes(name)?1:0.5);
        muscle.score+=credit;
        muscle.days.add(activity.date);
        muscle.loggedWeeks.add(week);
        muscle.weeklySets.set(week,(muscle.weeklySets.get(week)||0)+sets);
        const unit=exercise.unit.startsWith('sec')?'seconds':'reps';
        (activity.sets[exercise.id]||[]).forEach((set,setIndex)=>{
          const springs=activity.springs?.[exercise.id]?.[setIndex];
          const sides=typeof set==='number'?[['both',set]]:Object.entries(set||{});
          for(const [side,value] of sides){
            if(!(value>0))continue;
            if(exercise.springLoad && !springs)continue;
            const key=JSON.stringify([exercise.name,unit,side,springs??null]);
            if(!muscle.comparisons.has(key))muscle.comparisons.set(key,new Map());
            const best=muscle.comparisons.get(key);
            best.set(week,Math.max(best.get(week)||0,value));
          }
        });
      });
    }
  }
  const ranked=Object.keys(muscles).sort((a,b)=>muscles[b].score-muscles[a].score);
  const peak=muscles[ranked[0]].score;
  const shades=['#e1e6e3','#b2d8ca','#70b8a4','#328e83','#105c60'];
  const color=name=>shades[peak?Math.ceil(4*muscles[name].score/peak):0];
  const figure=front=>bodyMuscleFigure(front,color,name=>`role="button" tabindex="0" data-muscle="${name}" aria-label="${name}, ${muscles[name].score} set credits"`);
  const panel=$('#muscle-panel');
  panel.innerHTML=`<div class="panel-head"><h2>Muscle load</h2><span class="panel-sub">Calisthenics · ${selectedYear}</span></div><div class="muscle-layout"><div><div class="muscle-figures">${figure(true)}${figure(false)}</div><p class="muscle-key">Fewer ${shades.map(c=>`<i style="background:${c}"></i>`).join('')} More sets</p></div><div><label>Muscle <select>${ranked.map(name=>`<option>${name}</option>`).join('')}</select></label><div class="muscle-info" aria-live="polite"></div></div></div>`;
  const select=panel.querySelector('select');
  function choose(name){
    select.value=name;
    panel.querySelectorAll('[data-muscle]').forEach(g=>g.setAttribute('aria-pressed',String(g.dataset.muscle===name)));
    const muscle=muscles[name];
    const short=date=>new Date(date+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short'});
    const counts=weeks.map(week=>muscle.weeklySets.get(week)||0);
    const max=Math.max(...counts,1);
    const bars=weeks.map((week,i)=>{
      const count=counts[i];
      return `<div tabindex="0" aria-label="${short(week)}: ${count} sets" title="${count} sets"><b>${count||'–'}</b><i style="height:${count?Math.max(6,Math.round(55*count/max)):0}px"></i><small>${short(week)}</small></div>`;
    }).join('');
    panel.querySelector('.muscle-info').innerHTML=`<p class="small-muted">Sets per week</p>
      <div class="muscle-weeks" aria-label="Eight weeks of sets for ${name}">${bars}</div>
      <button type="button" class="view-exercises">View exercises</button>`;
    panel.querySelector('.view-exercises').onclick=()=>openMuscleExercises(name);
  }
  select.onchange=()=>choose(select.value);
  panel.onclick=e=>{const target=e.target.closest('[data-muscle]');if(target)choose(target.dataset.muscle)};
  panel.onkeydown=e=>{if(e.target.dataset.muscle&&['Enter',' '].includes(e.key)){e.preventDefault();choose(e.target.dataset.muscle)}};
  choose(ranked[0]);
}


let nutritionMetric='calories';
const nutritionDays=()=>state.nutrition||[];
const nutritionTotals=d=>({calories:(d?.meals||[]).reduce((n,m)=>n+(m.calories||0),0),protein:(d?.meals||[]).reduce((n,m)=>n+(m.protein||0),0)});
function nutritionPanel(){
 const days=nutritionDays().filter(inSelectedYear).sort((x,y)=>x.date.localeCompare(y.date));
 const metric=nutritionMetric,cal=metric==='calories';
 const target=cal?[1700,1900]:[110,110],max=cal?2200:140,ticks=cal?[0,500,1000,1500,2000]:[0,35,70,105,140];
 const recent=days.slice(-30),values=recent.map(d=>nutritionTotals(d)[metric]);
 const W=640,H=300,L=58,R=18,T=28,B=42,pw=W-L-R,ph=H-T-B,y=v=>T+ph-(v/max)*ph;
 const slot=recent.length?pw/recent.length:pw,bw=Math.min(54,slot*.58);
 const grid=ticks.map(t=>`<line x1="${L}" x2="${W-R}" y1="${y(t)}" y2="${y(t)}" class="nutrition-grid"/><text x="${L-8}" y="${y(t)+4}" text-anchor="end" class="nutrition-tick">${t}</text>`).join('');
 const band=`<rect x="${L}" y="${y(target[1])}" width="${pw}" height="${Math.max(2,y(target[0])-y(target[1]))}" class="nutrition-band"/><text x="${W-R}" y="${y(target[1])-6}" text-anchor="end" class="nutrition-target-label">Target ${cal?'1,700–1,900 kcal':'110g'}</text>`;
 const bars=recent.map((d,i)=>{const v=values[i],x=L+slot*i+(slot-bw)/2;return `<g class="nutrition-day-bar" data-nutrition-date="${d.date}" tabindex="0" role="button" aria-label="${esc(pretty(d.date))} ${v} ${cal?'kcal':'g protein'}"><rect x="${x}" y="${y(v)}" width="${bw}" height="${Math.max(2,T+ph-y(v))}" rx="6" class="nutrition-rect ${d.complete?'':'partial'}"/><text x="${x+bw/2}" y="${y(v)-7}" text-anchor="middle" class="nutrition-bar-value">${v}</text><text x="${x+bw/2}" y="${H-16}" text-anchor="middle" class="nutrition-date">${d.date.slice(5)}</text></g>`}).join('');
 const avgPts=recent.map((d,i)=>{const s=values.slice(Math.max(0,i-6),i+1),avg=s.reduce((n,x)=>n+x,0)/s.length;return `${L+slot*i+slot/2},${y(avg)}`}).join(' ');
 const today=nutritionDays().find(d=>d.date===todayISO()),tot=nutritionTotals(today);
 return `<section class="panel nutrition-panel"><div class="panel-heading"><div><span class="eyebrow">FOOD</span><h2>Calories & protein</h2></div><div class="nutrition-toggle" role="group" aria-label="Nutrition metric"><button type="button" data-nutrition-metric="calories" class="${cal?'active':''}">Calories</button><button type="button" data-nutrition-metric="protein" class="${cal?'':'active'}">Protein</button></div></div><div class="nutrition-today"><strong>${tot.calories} kcal · ${tot.protein}g protein</strong><span>today so far</span></div><svg class="nutrition-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${cal?'Calories':'Protein'} per day">${band}${grid}<line x1="${L}" x2="${W-R}" y1="${T+ph}" y2="${T+ph}" class="nutrition-axis-line"/>${bars}${recent.length>1?`<polyline points="${avgPts}" class="nutrition-avg-line"/>`:''}</svg><div class="nutrition-legend"><span class="legend-band"></span>Target <span class="legend-line"></span>7-day average</div></section>`;
}
function bindNutritionPanel(){
 document.querySelectorAll('[data-nutrition-metric]').forEach(b=>b.onclick=()=>{nutritionMetric=b.dataset.nutritionMetric;renderHome()});
 document.querySelectorAll('[data-nutrition-date]').forEach(b=>b.onclick=()=>openDayView(b.dataset.nutritionDate));
}

function renderHome(){
  vo2Selection=[];
  paceSelection=[];
  const runs=state.runs.filter(inSelectedYear),rides=state.rides.filter(inSelectedYear),activities=groupActivities().filter(inSelectedYear),entries=[...activities,...runs,...rides],runKm=runs.reduce((n,x)=>n+x.distanceKm,0),rideKm=rides.reduce((n,x)=>n+x.distanceKm,0);
  const vo2Raw=[...(state.vo2Readings||[]).filter(inSelectedYear).map(x=>({date:x.date,value:x.value})),...[...runs,...rides].filter(x=>Number.isFinite(x.vo2max)).map(x=>({date:x.date,value:x.vo2max}))];
  const vo2Weeks=new Map();for(const reading of vo2Raw){const week=localISO(weekStart(reading.date));if(!vo2Weeks.has(week))vo2Weeks.set(week,[]);vo2Weeks.get(week).push(reading.value)}
  const vo2=[...vo2Weeks].sort((a,b)=>a[0].localeCompare(b[0])).map(([date,values])=>({date,value:values.reduce((sum,n)=>sum+n,0)/values.length,count:values.length}));

  const strengthNames=['Tuck planche holds','L-sit holds on low parallettes','Deep parallettes push-ups','Standard floor push-ups','Archer push-ups (assisted if needed)','Assisted pistol squats'];
  const strength=strengthNames.map(name=>{const ex=allExercises().find(e=>e.name===name);if(!ex)return '';const baseline=state.baselines.find(b=>b.name===name)?.value;const logged=activities.map(a=>bestOf(a,ex)).filter(v=>v!==null);const best=Math.max(...logged,...(selectedYear===2026&&typeof baseline==='number'?[baseline]:[]),-Infinity);return `<div class="best-row cal-best"><span class="best-exercise"><img src="assets/${esc(ex.image)}" alt="${esc(name)} illustration" loading="lazy"><span><b>${esc(name)}</b><small>${esc(ex.cue)}</small></span></span><strong>${Number.isFinite(best)?`${best} <small>${esc(ex.unit)}</small>`:'—'}</strong></div>`}).join('');
  const weekBeginning=weekStart(todayISO()),weekEnding=new Date(weekBeginning);weekEnding.setDate(weekEnding.getDate()+7);
  const thisWeekRuns=state.runs.filter(r=>{const date=new Date(`${r.date}T12:00:00`);return date>=weekBeginning&&date<weekEnding}).length;
  const nextRun=RUN_PLAN[thisWeekRuns]||null,targets=runningTargets();
  const runDetail=thisWeekRuns===0?'Around your current 8 km range · easy effort':thisWeekRuns===1?`Fast ${targets.target===null?'—':paceLabel(targets.target)+'/km'} · recovery ${targets.easy===null?'—':paceLabel(targets.easy)+'/km'}`:thisWeekRuns===2?`Recent 5 km benchmark ${targets.steady===null?'—':paceLabel(targets.steady)+'/km'}`:'';
  const todayDay=nextProgramDay();
  const todaysWorkouts=`<section class="home-today"><div class="home-today-heading"><span class="eyebrow">YOUR NEXT SESSIONS</span><span>${esc(pretty(todayISO()))}</span></div><div class="home-today-grid"><article class="home-session cardio-session"><div class="home-session-top"><span>CARDIO · THIS WEEK</span><strong>${Math.min(thisWeekRuns,3)} of 3 runs</strong></div><h2>${nextRun?esc(nextRun.name):'Running complete'}</h2><p>${nextRun?esc(runDetail):'All three runs logged this week.'}</p></article><article class="home-session cal-session"><div class="home-session-top"><span>CALISTHENICS · NEXT</span><strong>${todayDay?`DAY ${todayDay.day}`:'ALL DONE'}</strong></div><h2>${todayDay?esc(todayDay.focus):'Rest and reset'}</h2><p>${todayDay?`${todayDay.exercises.length} exercises in the plan`:'All five days logged this week.'}</p><button class="button dark home-program-button" id="home-cal-plan">${todayDay?'View program':'View program'}</button></article></div></section>`;
  main.innerHTML=`${todaysWorkouts}${nutritionPanel()}<div class="page-head"><div><div class="eyebrow">YOUR TRAINING, OVER TIME</div><h1>Training story</h1><p>Calisthenics, running, cycling and VO₂ max.</p></div></div>
    <section class="metrics"><div class="metric"><span class="metric-label">Activities</span><strong>${entries.length}</strong><small>All three sports</small></div><div class="metric"><span class="metric-label">Calisthenics</span><strong>${activities.length}</strong><small>Workouts logged</small></div><div class="metric"><span class="metric-label">Running</span><strong>${runKm.toFixed(1)}<small> km</small></strong><small>${runs.length} runs</small></div><div class="metric"><span class="metric-label">Cycling</span><strong>${rideKm.toFixed(1)}<small> km</small></strong><small>${rides.length} rides</small></div></section>
    <section class="story-grid">${trainingChartPanel()}${chartPanel('VO₂ max',`${vo2Raw.length} readings · weekly average · ${selectedYear}`,lineChart(vo2,'#be7950','VO₂ max','mL/kg/min'),'vo2-feature')}${progressPanel()}</section>
    <section id="muscle-panel" class="panel story-panel"></section>
    <section class="best-grid"><section class="panel"><div class="panel-head"><h2>Calisthenics bests</h2><span class="panel-sub">Best set · ${selectedYear===2026?'starting scores included':selectedYear+' sessions only'}</span></div><div class="best-list">${strength}</div></section><section class="panel"><div class="panel-head"><h2>Running bests</h2><span class="panel-sub">Fastest logged effort at each distance</span></div><div class="best-list">${runningBests()}</div><p class="small-muted">Times use recorded splits or a full run at that distance.</p></section></section><p class="small-muted dashboard-note">VO₂ max includes Apple Health estimates and any values you enter when logging a run or ride.</p>`;
  renderMuscleMap();
  updateTrainingChart();
  $('#training-chart').addEventListener('click',event=>{const metric=event.target.closest('[data-training-metric]'),period=event.target.closest('[data-training-period]');if(metric){trainingMetric=metric.dataset.trainingMetric;localStorage.setItem('trainingMetric',trainingMetric)}else if(period){trainingPeriod=period.dataset.trainingPeriod;localStorage.setItem('trainingPeriod',trainingPeriod)}else return;updateTrainingChart()});
  bindNutritionPanel();$('#home-cal-plan').addEventListener('click',()=>todayDay?openProgramDay(todayDay.day):nav('calisthenics'));
}
function renderCalisthenics(){const day=nextProgramDay(),recent=dayEntries().filter(d=>d.cal.length).slice(0,4);
  const dayCards=state.program.map(d=>{const completed=groupsThisWeek(d.day).length,total=d.sections?.length||1,first=exerciseAtLevel(d.exercises[0],chosenPistolLevel());return `<button class="program-day" data-program-day="${d.day}"><div class="program-day-top"><span>DAY ${d.day}</span><span class="badge ${completed?'ready':'muted'}">${completed?`${completed} OF ${total} LOGGED`:'VIEW PLAN'}</span></div><img src="assets/${esc(first.image)}" alt=""><h3>${esc(d.focus)}</h3><p>${d.exercises.length} exercises · ${esc(d.goal)}</p><span class="program-link">Full program</span></button>`}).join('');
  const skillHTML=skills().map(s=>`<div class="skill-row"><div><div class="record-name">${esc(s.step)}</div><div class="record-meta">Toward ${esc(s.goal)} · ${esc(s.rule)}</div></div><span class="badge ${s.met>=2?'ready':'muted'}">${s.met>=2?'Ready to try':`${s.met} of 2 workouts`}</span></div>`).join('');
  main.innerHTML=`<div class="page-head"><div><div class="eyebrow">YOUR FIVE-DAY PROGRAM</div><h1>Calisthenics</h1><p>Five days, any order. Log each day once a week, whenever it fits.</p></div></div><section class="cal-hero"><div><span class="eyebrow light">${day?`NEXT · DAY ${day.day}`:'ALL DONE THIS WEEK'}</span><h2>${day?esc(day.focus):'Rest and reset'}</h2><p>${day?`${day.exercises.length} exercises · ${esc(day.goal)}`:'All five days logged this week.'}</p></div>${day?`<div class="cal-hero-actions"><button class="button" id="cal-log">Log this session</button><button class="button secondary" id="cal-plan">View full day</button></div>`:''}</section><h2 class="section-title">This week’s program</h2><div class="program-grid">${dayCards}</div><div class="two-col cal-bottom">${chartPanel('Recent calisthenics',`${selectedYear} sessions`,recent.length?`<div class="record-list">${recent.map(d=>`<div class="record"><div><div class="record-name">${esc(daySummary(d))}</div><div class="record-meta">${esc(pretty(d.date))}</div></div><button class="text-button open-recent-day" data-date="${d.date}">Open</button></div>`).join('')}</div>`:`<div class="empty">Your completed sessions will appear here.</div>`)}${chartPanel('When to try the next step','Meet the target in two workouts on different dates, with Good form and no discomfort.',`<div class="skill-list">${skillHTML}</div>`)}</div>`;
  main.querySelectorAll('[data-program-day]').forEach(b=>b.addEventListener('click',()=>openProgramDay(Number(b.dataset.programDay))));
  main.querySelectorAll('.open-recent-day').forEach(b=>b.addEventListener('click',()=>openDayView(b.dataset.date)));
  $('#cal-log')?.addEventListener('click',()=>openWorkout(day.day,todayISO()));$('#cal-plan')?.addEventListener('click',()=>openProgramDay(day.day));
}
function squatPickerHTML(selected){
  const levels=pistolLevels(),current=levels.find(x=>x.id===selected)||levels[0],index=levels.indexOf(current);
  return `<section class="squat-picker"><div class="squat-picker-head"><div><span class="eyebrow">SQUAT LEVEL ${index+1} OF ${levels.length}</span><p>Choose the version you can perform with control. This changes this exercise only.</p></div><button class="button secondary small" type="button" data-squat-next ${index===levels.length-1?'disabled':''}>${index===levels.length-1?'Top level reached':'Too easy? Try next level →'}</button></div><details><summary>See all ${levels.length} squat levels</summary><div class="squat-levels">${levels.map((level,i)=>`<button type="button" class="squat-level ${level.id===current.id?'selected':''}" data-squat-level="${esc(level.id)}"><span>${String(i+1).padStart(2,'0')}</span><strong>${esc(level.name)}</strong><small>${esc(level.target)} · ${esc(level.cue)}</small></button>`).join('')}</div></details></section>`;
}
function daySections(day){
  if(!day.sections?.length)return [{id:'previous',title:day.focus,description:'Saved exercises for this session',exercises:day.exercises}];
  const byId=new Map(day.exercises.map(ex=>[ex.id,ex]));
  return day.sections.map(section=>({...section,exercises:section.exerciseIds.map(id=>byId.get(id)).filter(Boolean)}));
}
function exerciseGroupHTML(day,section,index,content,mode){
  const count=section.exercises.length;
  return `<details class="exercise-group ${mode}-group" data-group="${esc(section.id)}" ${index===0?'open':''}><summary><span class="group-number">${String(index+1).padStart(2,'0')}</span><span class="group-summary"><small>GROUP ${String(index+1).padStart(2,'0')}</small><strong>${esc(section.title)}</strong><span>${esc(section.description)}</span></span><span class="group-side"><b>${count} exercises</b>${mode==='log'?`<em class="exercise-group-progress">0 / ${count} logged</em>`:''}</span><span class="group-chevron" aria-hidden="true">⌄</span></summary><div class="group-content">${content}</div></details>`;
}
function programSectionsHTML(day,selected){return daySections(day).map((section,index)=>{
  const cards=section.exercises.map((base,i)=>{const ex=exerciseAtLevel(base,selected), anatomy=exerciseAnatomy(ex,'h3');return `<article class="overlay-exercise"><img src="assets/${esc(ex.image)}" alt="${esc(ex.name)}"><div><span class="eyebrow">${String(i+1).padStart(2,'0')} · ${esc(ex.unit)}</span>${anatomy.heading}<p>${esc(ex.cue)}</p></div><strong>${ex.sets} × ${esc(ex.target)}</strong>${anatomy.panel}${ex.id==='d4e1'?squatPickerHTML(selected):''}</article>`}).join('');
  return exerciseGroupHTML(day,section,index,`<div class="overlay-exercises">${cards}</div>`,'plan');
}).join('')}
function openProgramDay(number){
  const day=state.program[number-1];if(!day){pendingProgramDay=number;return}
  const date=todayISO(),root=$('#program-overlay-root'),selected=chosenPistolLevel();
  const hadOverlay=Boolean(root.querySelector('.program-overlay'));
  const openGroups=new Set([...root.querySelectorAll('.exercise-group[open]')].map(group=>group.dataset.group));
  root.innerHTML=`<div class="program-backdrop" id="program-backdrop"><section class="program-overlay" role="dialog" aria-modal="true" aria-label="Day ${number} full program"><div class="overlay-header"><div><div class="eyebrow">DAY ${number} / ${esc(day.goal)}</div><h2>${esc(day.focus)}</h2><p>${day.exercises.length} exercises · ${esc(pretty(date))}</p></div><button class="overlay-close" id="overlay-close" aria-label="Close program">×</button></div><div class="group-stack">${programSectionsHTML(day,selected)}</div><div class="overlay-footer"><span>${day.exercises.some(ex=>ex.id==='d4e1')?'Use a stable support where the selected level calls for one.':'Work with controlled form and rest between sets.'}</span><button class="button dark" id="overlay-log">${activityFor(date,number)?'Edit':'Log'} this day</button></div></section></div>`;
  if(day.trainingInstructions)root.querySelector('.overlay-footer').insertAdjacentHTML('beforebegin',programGuidance(day));
  if(hadOverlay)root.querySelectorAll('.exercise-group').forEach(group=>{group.open=openGroups.has(group.dataset.group)});
  document.body.classList.add('overlay-open');
  $('#overlay-close').addEventListener('click',closeProgramDay);
  $('#program-backdrop').addEventListener('click',e=>{if(e.target.id==='program-backdrop')closeProgramDay()});
  $('#overlay-log').addEventListener('click',()=>{closeProgramDay();openWorkout(number,date)});
  root.querySelector('.squat-picker')?.addEventListener('click',e=>{const levels=pistolLevels(),button=e.target.closest('[data-squat-level],[data-squat-next]');if(!button)return;const current=chosenPistolLevel(),next=button.dataset.squatLevel||levels[Math.min(levels.length-1,levels.findIndex(x=>x.id===current)+1)]?.id;if(!next)return;const wasOpen=root.querySelector('.squat-picker details')?.open;localStorage.setItem('pistolLevel',next);openProgramDay(number);root.querySelector('.squat-picker details').open=wasOpen});
}
function closeProgramDay(){$('#program-overlay-root').innerHTML='';document.body.classList.remove('overlay-open')}
function programGuidance(day){return day.trainingInstructions?`<div class="program-guidance"><strong>Training notes</strong>${day.equipment?`<p>${esc(day.equipment)}</p>`:''}<p>${esc(day.trainingInstructions)}</p>${day.note?`<p class="program-limitation">${esc(day.note)}</p>`:''}${day.progressionTargets?`<div class="progression-targets"><strong>Progression targets</strong><div class="progression-grid"><span>Skill</span><span>Current</span><span>Next milestone</span>${day.progressionTargets.map(x=>`<span>${esc(x.skill)}</span><span>${esc(x.current)}</span><span>${esc(x.milestone)}</span>`).join('')}</div></div>`:''}</div>`:''}
document.addEventListener('keydown',event=>{if(event.key==='Escape')closeProgramDay()});

function workoutExerciseHTML(ex,old=[],oldSprings=[]){
  const springClass=ex.springLoad?(ex.unilateral?' spring-sides':' spring-reps'):'';
  const labels=ex.springLoad?`<div class="side-labels${springClass}"><span></span>${ex.unilateral?'<span>Left reps</span><span>Right reps</span>':'<span>Reps</span>'}<span>Springs used</span></div>`:ex.unilateral?'<div class="side-labels"><span></span><span>Left</span><span>Right</span></div>':'';
  const inputs=Array.from({length:Math.max(3,ex.sets)},(_,i)=>{const item=old[i];const field=(side,value)=>`<input type="number" min="0" max="10000" step="${ex.unit.startsWith('sec')?'0.1':'1'}" inputmode="decimal" aria-label="${esc(ex.name)} set ${i+1}${side?` ${side} reps`:''}" data-ex="${ex.id}" data-set="${i}" ${side?`data-side="${side}"`:''} value="${value??''}" placeholder="—">`;const spring=ex.springLoad?`<input type="number" min="1" max="5" step="1" inputmode="numeric" aria-label="${esc(ex.name)} set ${i+1} springs used" data-spring-ex="${ex.id}" data-spring-set="${i}" value="${oldSprings[i]??''}" placeholder="1–5">`:'';return `<div class="set-row ${ex.unilateral?'sides':''}${springClass}"><span>SET ${i+1}</span>${ex.unilateral?field('left',item?.left)+field('right',item?.right):field('',item)}${spring}</div>`}).join('');
  const anatomy=exerciseAnatomy(ex,'h2');
  return `<article class="exercise" data-exercise-card="${ex.id}"><img src="assets/${esc(ex.image)}" alt="${esc(ex.name)}"><div class="exercise-info"><span class="eyebrow">${esc(ex.unit)}</span>${anatomy.heading}<span class="exercise-target">TARGET · ${ex.sets} × ${esc(ex.target)}</span><p>${esc(ex.cue)}</p></div><div class="set-grid">${labels}${inputs}</div>${anatomy.panel}${ex.id==='d4e1'?squatPickerHTML(ex.levelId):''}</article>`;
}
function updateWorkoutGroupProgress(){
  main.querySelectorAll('.log-group').forEach(group=>{
    const cards=[...group.querySelectorAll('[data-exercise-card]')];
    const logged=cards.filter(card=>[...card.querySelectorAll('input[data-ex]')].some(input=>Number(input.value)>0)).length;
    group.querySelector('.exercise-group-progress').textContent=`${logged} / ${cards.length} logged`;
  });
}
function renderWorkout(){
  const existing=workoutOriginDate?activityFor(workoutOriginDate,workoutDay):null,day=existing?editableDayForActivity(existing):state.program[workoutDay-1];
  const sections=daySections(day).map((section,index)=>{const cards=section.exercises.map(base=>{const ex=exerciseAtLevel(base,workoutPistolLevel);return workoutExerciseHTML(ex,existing?.sets?.[ex.id]||[],existing?.springs?.[ex.id]||[])}).join('');return exerciseGroupHTML(day,section,index,`<div class="workout-grid">${cards}</div>`,'log')}).join('');
  main.innerHTML=`<button class="text-button" id="back-home">← Home</button><div class="workout-top"><div><div class="eyebrow">DAY ${day.day} / ${esc(day.goal)}</div><h1>${esc(day.focus)}</h1><p>Open a group to log its sets. For left and right moves, record both sides.</p></div><label class="date-field">WORKOUT DATE<input id="workout-date" type="date" min="2026-01-01" max="2028-12-31" value="${esc(workoutDate)}"></label></div><form id="workout-form"><div class="group-stack">${sections}</div><div class="workout-footer"><label class="field">Form<select id="form-rating"><option value="">Choose after training</option><option value="Good" ${existing?.form==='Good'?'selected':''}>Good</option><option value="Needs work" ${existing?.form==='Needs work'?'selected':''}>Needs work</option></select></label><label class="field">Discomfort<select id="discomfort"><option value="">Choose after training</option><option value="None" ${existing?.discomfort==='None'?'selected':''}>None</option><option value="Mild" ${existing?.discomfort==='Mild'?'selected':''}>Mild</option><option value="Stop" ${existing?.discomfort==='Stop'?'selected':''}>Stop</option></select></label><label class="field" style="grid-column:1/-1">Notes <textarea id="notes" placeholder="Anything you want to remember about this workout">${esc(existing?.notes||'')}</textarea></label></div><div class="save-row"><div class="save-help">Send this log to Muse on WhatsApp and it will be added to your tracker data on GitHub.</div><button class="button dark" type="submit" id="save-button">Send log to Muse</button></div></form>`;
  if(workoutOpenGroup)main.querySelectorAll('.log-group').forEach(group=>{group.open=group.dataset.group===workoutOpenGroup});
  if(day.trainingInstructions)$('#workout-form').insertAdjacentHTML('afterbegin',programGuidance(day));
  $('#back-home').addEventListener('click',()=>nav('home'));
  $('#workout-form').addEventListener('submit',saveWorkout);
  $('#workout-form').addEventListener('input',updateWorkoutGroupProgress);
  updateWorkoutGroupProgress();
  $('#workout-date').addEventListener('change',e=>{workoutDate=e.target.value});
  $('#workout-form').addEventListener('click',e=>{const button=e.target.closest('[data-squat-level],[data-squat-next]');if(!button)return;const levels=pistolLevels(),index=levels.findIndex(x=>x.id===workoutPistolLevel),next=button.dataset.squatLevel||levels[Math.min(levels.length-1,index+1)]?.id;if(next)switchWorkoutPistolLevel(next)});
}
function switchWorkoutPistolLevel(next){
  if(next===workoutPistolLevel)return;
  const saved=workoutOriginDate?activityFor(workoutOriginDate,workoutDay):null,base=(saved?editableDayForActivity(saved):state.program[workoutDay-1]).exercises.find(ex=>ex.id==='d4e1');
  const current=exerciseAtLevel(base,workoutPistolLevel);
  const draft=Array.from({length:Math.max(3,current.sets)},()=>current.unilateral?{left:null,right:null}:null);
  main.querySelectorAll('[data-ex="d4e1"][data-set]').forEach(input=>{const value=input.value===''?null:Number(input.value),i=Number(input.dataset.set);if(current.unilateral)draft[i][input.dataset.side]=value;else draft[i]=value});
  workoutPistolDrafts[workoutPistolLevel]=draft;
  workoutPistolLevel=next;localStorage.setItem('pistolLevel',next);
  const existing=workoutOriginDate?activityFor(workoutOriginDate,workoutDay):null,ex=exerciseAtLevel(base,next);
  const old=workoutPistolDrafts[next]||(existing?.progressionLevel===next?existing.sets?.d4e1:[])||[];
  const wasOpen=main.querySelector('.squat-picker details')?.open;
  main.querySelector('[data-exercise-card="d4e1"]').outerHTML=workoutExerciseHTML(ex,old);
  main.querySelector('.squat-picker details').open=wasOpen;
  updateWorkoutGroupProgress();
}



function runningTargets(){
  const now=weekStart(todayISO()),previous=new Date(now);previous.setDate(previous.getDate()-7);
  const inRange=(run,start,end)=>{const d=new Date(`${run.date}T12:00:00`);return d>=start&&d<end};
  const fiveKPace=run=>paceSeconds(run.bestPaces?.['5km'])??(Math.abs(run.distanceKm-5)<=.075?Math.round(run.durationSeconds/run.distanceKm):null);
  const lastWeek=state.runs.filter(r=>inRange(r,previous,now)).map(fiveKPace).filter(Number.isFinite);
  const lastTwo=state.runs.filter(r=>inRange(r,previous,new Date(now.getTime()+7*86400000))).map(fiveKPace).filter(Number.isFinite);
  const baseline=lastWeek.length?Math.min(...lastWeek):lastTwo.length?Math.min(...lastTwo):null;
  const markedEasy=state.runs.filter(r=>r.runType==='Easy long'||r.effort==='Easy');
  const easySource=markedEasy.length?markedEasy:state.runs.filter(r=>Number.isFinite(r.avgHr)&&r.avgHr<=155);
  const easyValues=[...easySource].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,3).map(r=>paceSeconds(r.avgPace)??Math.round(r.durationSeconds/r.distanceKm)).filter(Number.isFinite).sort((a,b)=>a-b);
  const easy=easyValues.length?Math.round(easyValues[Math.floor(easyValues.length/2)]/5)*5:null;
  return {baseline,target:baseline===null?null:Math.round(baseline*.9),source:lastWeek.length?'last week':'last two weeks',steady:lastTwo.length?Math.min(...lastTwo):null,easy,easySource:markedEasy.length?'logged easy runs':'recent lower-HR runs'};
}
function renderRunningOverview(){
  const runs=state.runs.filter(inSelectedYear).sort((a,b)=>b.date.localeCompare(a.date)),km=runs.reduce((sum,r)=>sum+r.distanceKm,0),paces=runs.flatMap(r=>[paceSeconds(r.bestPaces?.['5km']),Math.abs(r.distanceKm-5)<=.075?Math.round(r.durationSeconds/r.distanceKm):null]).filter(Number.isFinite),best5k=paces.length?Math.min(...paces):null,targets=runningTargets();
  const best5kTime=Math.min(...runs.flatMap(r=>[Number.isFinite(r.best5kSeconds)?r.best5kSeconds:null,Math.abs(r.distanceKm-5)<=.075?r.durationSeconds:null,Number.isFinite(r.best5kSeconds)||paceSeconds(r.bestPaces?.['5km'])===null?null:Math.round(paceSeconds(r.bestPaces['5km'])*5)].filter(Number.isFinite)));
  const details=[RUN_PLAN[0].cue,(targets.target===null?'No 5 km pace was logged recently. Log a 5 km effort to set the next fast target.':`Best 5 km pace from ${targets.source}: ${paceLabel(targets.baseline)}/km. Fast goal: ${paceLabel(targets.target)}/km (10% faster).`)+(targets.easy===null?' Log an easy run to set recovery pace.':` Recovery jog: about ${paceLabel(targets.easy)}/km, estimated from ${targets.easySource}.`),targets.steady===null?'Log a 5 km effort to see your two-week benchmark.':`Best 5 km pace in the last two weeks: ${paceLabel(targets.steady)}/km. Match it or improve a little.`];
  const runImages=['run-easy.webp','run-intervals.webp','run-steady.webp'];
  const cards=RUN_PLAN.map((session,i)=>`<article class="program-day run-program-day"><div class="program-day-top"><span>RUN ${String.fromCharCode(65+i)}</span><span>0${i+1} / 03</span></div><img class="run-card-image" src="assets/${runImages[i]}" alt="${esc(session.name)} illustration"><h3>${esc(session.name)}</h3><p>${esc(session.short)}</p><strong>${esc(i===0?session.target:i===1?(targets.target===null?'Awaiting last week’s 5 km pace':`Fast ${paceLabel(targets.target)}/km · easy ${targets.easy===null?'—':paceLabel(targets.easy)+'/km'}`):targets.steady===null?'Awaiting 5 km pace':`${paceLabel(targets.steady)}/km recent 5 km benchmark`)}</strong><p class="run-note">${esc(details[i])}</p></article>`).join('');
  const recent=runs.slice(0,5).map(r=>`<div class="record"><div><div class="record-name">${r.distanceKm} km · ${durationText(r.durationSeconds)}</div><div class="record-meta">${esc(pretty(r.date))} · ${esc(r.avgPace||paceText(r).split(' ')[0])}/km${r.id?.startsWith('strava-run-')?' · moving time':''}</div></div><button class="text-button edit-run" data-id="${esc(r.id)}">Open</button></div>`).join('');
  main.innerHTML=`<div class="page-head"><div><div class="eyebrow">YOUR RUNNING ROUTINE</div><h1>Running</h1><p>Three repeatable sessions. No fixed week-by-week distance plan.</p></div></div><section class="cal-hero run-hero"><div><span class="eyebrow light">THREE RUNS · FLEXIBLE DAYS</span><h2>Run your way, improve your pace</h2><p>One easy long run, one interval session, and one steady pace run.</p></div><div class="cal-hero-actions"><button class="button" id="run-log">Log a run</button></div></section><section class="metrics endurance-metrics"><div class="metric"><span class="metric-label">Runs logged</span><strong>${runs.length}</strong><small>In your Excel log</small></div><div class="metric"><span class="metric-label">Distance</span><strong>${km.toFixed(1)}<small> km</small></strong><small>In ${selectedYear}</small></div><div class="metric"><span class="metric-label">Best 5 km</span><strong class="metric-text">${best5k===null?'—':durationText(best5kTime)}</strong><small>${best5k===null?'No 5 km split yet':`${paceLabel(best5k)}/km best-effort pace`}</small></div></section><h2 class="section-title">Your three runs</h2><div class="program-grid run-program-grid">${cards}</div><div class="two-col cal-bottom">${chartPanel('Recent runs',`${selectedYear} sessions`,recent.length?`<div class="record-list">${recent}</div>`:`<div class="empty">Your runs will appear here after you log them.</div>`)}${chartPanel('Best distances','From saved runs and splits',`<div class="best-list">${runningBests()}</div><p class="small-muted">Strava best-effort times can differ from a run’s moving time.</p>`)}</div>`;
  $('#run-log').addEventListener('click',()=>openEndurance('running'));
  main.querySelectorAll('.edit-run').forEach(button=>button.addEventListener('click',()=>openEndurance('running',button.dataset.id)));
}
function renderCyclingOverview(){
  const rides=state.rides.filter(inSelectedYear).sort((a,b)=>b.date.localeCompare(a.date));
  const km=rides.reduce((sum,r)=>sum+r.distanceKm,0);
  const latest=rides[0];
  const recent=rides.slice(0,5).map(r=>`<div class="record"><div><div class="record-name">${r.distanceKm} km · ${durationText(r.durationSeconds)}</div><div class="record-meta">${esc(pretty(r.date))}${r.route?` · ${esc(r.route)}`:''}</div></div><button class="text-button edit-ride" data-id="${esc(r.id)}">Open</button></div>`).join('');
  main.innerHTML=`<div class="page-head"><div><div class="eyebrow">YOUR CYCLING</div><h1>Cycling</h1><p>Every ride in one place, with your distance and time saved to Excel.</p></div></div><section class="cal-hero cycling-hero"><div><span class="eyebrow light">RIDES · DISTANCE · TIME</span><h2>Keep the wheels turning</h2><p>See your rides and add the next one when you’re ready.</p></div><div class="cal-hero-actions"><button class="button" id="ride-log">Log a ride</button></div></section><section class="metrics endurance-metrics"><div class="metric"><span class="metric-label">Rides logged</span><strong>${rides.length}</strong><small>In your Excel log</small></div><div class="metric"><span class="metric-label">Distance</span><strong>${km.toFixed(1)}<small> km</small></strong><small>In ${selectedYear}</small></div><div class="metric"><span class="metric-label">Longest ride</span><strong class="metric-text">${rides.length?`${Math.max(...rides.map(r=>r.distanceKm)).toFixed(1)} km`:'—'}</strong><small>Single journey</small></div></section><h2 class="section-title">Your rides</h2><div class="two-col cycling-overview"><article class="cycling-feature"><img src="assets/cycling-ride.webp" alt="Cyclist riding beside the Helsinki waterfront"><div><span class="eyebrow">LATEST RIDE</span><h3>${latest?`${latest.distanceKm} km · ${durationText(latest.durationSeconds)}`:'Your next ride starts here'}</h3><p>${latest?`${esc(pretty(latest.date))}${latest.route?` · ${esc(latest.route)}`:''}`:'Log your first ride to see it here.'}</p><button class="button dark" id="ride-feature-log">Log a ride</button></div></article>${chartPanel('Recent rides',`${selectedYear} journeys`,recent?`<div class="record-list">${recent}</div>`:`<div class="empty">Your rides will appear here after you log them.</div>`)}</div>`;
  $('#ride-log').addEventListener('click',()=>openEndurance('cycling'));
  $('#ride-feature-log').addEventListener('click',()=>openEndurance('cycling'));
  main.querySelectorAll('.edit-ride').forEach(button=>button.addEventListener('click',()=>openEndurance('cycling',button.dataset.id)));
}
function openEndurance(kind,id=null){enduranceEdit=null;runningFormOpen=false;cyclingFormOpen=false;nav(kind)}
function fitnessFields(old){return `<div class="fitness-fields wide"><div class="eyebrow">FITNESS READINGS · OPTIONAL</div><p>Enter values from your watch or another measurement. VO₂ max appears on Home.</p><div class="fitness-inputs"><label class="field">Average workout HR (bpm)<input id="end-avg-hr" type="number" min="30" max="250" step="1" value="${old?.avgHr??''}" placeholder="e.g. 145"></label><label class="field">Resting HR (bpm)<input id="end-resting-hr" type="number" min="25" max="150" step="1" value="${old?.restingHr??''}" placeholder="e.g. 58"></label><label class="field">VO₂ max (ml/kg/min)<input id="end-vo2" type="number" min="10" max="120" step="0.1" value="${old?.vo2max??''}" placeholder="e.g. 42.5"></label></div></div>`}
function renderEndurance(kind){
  const running=kind==='running',entries=running?state.runs:state.rides,old=entries.find(x=>x.id===enduranceEdit);
  const title=running?'Running':'Cycling',noun=running?'run':'ride';
  const totalKm=entries.reduce((sum,x)=>sum+x.distanceKm,0),best=entries.length?(running?Math.min(...entries.map(x=>x.durationSeconds/x.distanceKm)):Math.max(...entries.map(x=>x.distanceKm/(x.durationSeconds/3600)))):null;
  const bestText=best===null?'—':running?paceText({durationSeconds:best,distanceKm:1}):`${best.toFixed(1)} km/h`;
  const seconds=old?.durationSeconds||0,hours=Math.floor(seconds/3600),minutes=Math.floor(seconds%3600/60),secs=seconds%60;
  const recent=[...entries].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,5);
  main.innerHTML=`${`<button class="text-button" id="back-endurance">← ${title} overview</button>`}<div class="page-head"><div><div class="eyebrow">ENDURANCE LOG</div><h1>${old?`Edit ${noun}`:`Log a ${noun}`}</h1><p>One simple entry for each ${noun}. Saved to its own Excel sheet.</p></div></div>
    <section class="metrics endurance-metrics"><div class="metric"><span class="metric-label">Total ${noun}s</span><strong>${entries.length}</strong><small>Saved activities</small></div><div class="metric"><span class="metric-label">Distance</span><strong>${totalKm.toFixed(1)}<small> km</small></strong><small>All time</small></div><div class="metric"><span class="metric-label">Best ${running?'pace':'average speed'}</span><strong class="metric-text">${bestText}</strong><small>${running?'Lower is faster':'Higher is faster'}</small></div></section>
    <section class="panel"><div class="panel-head"><h2>${old?`Edit ${noun}`:`Log a ${noun}`}</h2><span class="panel-sub">${running?'Distance · time · pace':'Distance · time · speed'}</span></div><form id="endurance-form"><div class="endurance-fields"><label class="field">Date<input id="end-date" type="date" min="2026-01-01" max="2028-12-31" required value="${esc(old?.date||todayISO())}"></label><label class="field">Distance (km)<input id="end-distance" type="number" min="${running?0.01:0}" max="2000" step="0.01" inputmode="decimal" required value="${old?.distanceKm??''}" placeholder="e.g. 5.00"></label><div class="field"><span>Duration</span><div class="duration-fields"><label><input id="end-hours" type="number" min="0" max="167" step="1" inputmode="numeric" value="${hours}" aria-label="Hours"><small>hours</small></label><label><input id="end-minutes" type="number" min="0" max="59" step="1" inputmode="numeric" value="${minutes}" aria-label="Minutes"><small>minutes</small></label><label><input id="end-seconds" type="number" min="0" max="59" step="1" inputmode="numeric" value="${secs}" aria-label="Seconds"><small>seconds</small></label></div></div>${running?'':`<label class="field">Elevation gain (m) <span class="optional">optional</span><input id="end-elevation" type="number" min="0" max="20000" step="1" inputmode="numeric" value="${old?.elevationM??''}" placeholder="e.g. 320"></label><label class="field">Max speed (km/h) <span class="optional">optional</span><input id="end-max-speed" type="number" min="0.1" max="250" step="0.1" value="${old?.maxSpeedKmh??''}"></label>`}<label class="field">Route <span class="optional">optional</span><input id="end-route" type="text" maxlength="200" value="${esc(old?.route||'')}" placeholder="Where did you go?"></label><label class="field">Effort<select id="end-effort"><option value="">Choose effort</option>${['Easy','Moderate','Hard','Race'].map(x=>`<option value="${x}" ${old?.effort===x?'selected':''}>${x}</option>`).join('')}</select></label>${running?`<label class="field">Run type<select id="end-run-type"><option value="">Choose type</option>${["Easy long","Intervals","Steady"].map(x=>`<option value="${x}" ${old?.runType===x?"selected":""}>${x}</option>`).join("")}</select></label><label class="field">Interval rep pace (min:sec/km) <span class="optional">optional</span><input id="end-interval-pace" type="text" inputmode="numeric" pattern="[0-9]{1,2}:[0-5][0-9]" value="${esc(old?.intervalPace||"")}" placeholder="e.g. 5:20"></label>`:""}<label class="field wide">Notes <span class="optional">optional</span><textarea id="end-notes" maxlength="1000" placeholder="Anything you want to remember">${esc(old?.notes||'')}</textarea></label>${fitnessFields(old)}</div><div class="save-row"><span class="save-help">Send this log to Muse on WhatsApp and it will be added to your tracker data on GitHub.</span><button class="button dark" type="submit" id="end-save">Send ${noun} log to Muse</button></div></form></section>
    ${running?`<section class="panel running-bests-panel"><div class="panel-head"><h2>Best distance splits</h2><span class="panel-sub">From the paces you supplied · time and pace shown</span></div><div class="best-list">${runningBests()}</div></section>`:""}
    <section><h2 class="section-title">Recent ${noun}s</h2>${recent.length?`<div class="activity-list">${recent.map(x=>`<article class="activity"><div><div class="eyebrow">${esc(pretty(x.date))}</div><div class="activity-title">${x.distanceKm} km · ${durationText(x.durationSeconds)}</div><div class="activity-meta">${running?paceText(x):`${(x.distanceKm/(x.durationSeconds/3600)).toFixed(1)} km/h`}${x.route?` · ${esc(x.route)}`:''}</div></div><button class="button secondary small edit-endurance" data-id="${esc(x.id)}">Edit</button></article>`).join('')}</div>`:`<div class="panel empty">No ${noun}s logged yet. Enter your first one above.</div>`}</section>`;
  $('#endurance-form').addEventListener('submit',event=>saveEndurance(event,kind));
  $('#back-endurance')?.addEventListener('click',()=>{runningFormOpen=false;cyclingFormOpen=false;enduranceEdit=null;nav(kind)});
  main.querySelectorAll('.edit-endurance').forEach(button=>button.addEventListener('click',()=>openEndurance(kind,button.dataset.id)));
}
async function sendLogToMuse(payload){
  const text='Muse log — please add this to my Training Tracker:\n```json\n'+JSON.stringify(payload,null,2)+'\n```';
  try{localStorage.setItem('pendingTrainingLog',text)}catch(e){}
  if(navigator.share){
    try{await navigator.share({title:'Training log for Muse',text});return}catch(e){if(e&&e.name==='AbortError')return}
  }
  try{
    await navigator.clipboard.writeText(text);
    alert('Log copied. Paste it to Muse on WhatsApp and it will be added to your tracker.');
    return;
  }catch(e){}
  const blob=new Blob([text],{type:'text/plain'});
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);
  a.download='training-log.txt';
  a.click();
  URL.revokeObjectURL(a.href);
  alert('Log downloaded. Send the file to Muse on WhatsApp and it will be added to your tracker.');
}
function saveWorkout(event){
  event.preventDefault();
  const sets={},springs={},names={};
  main.querySelectorAll('input[data-ex]').forEach(input=>{
    if(input.value==='')return;
    const ex=input.dataset.ex,set=Number(input.dataset.set),value=Number(input.value);
    names[ex]=input.getAttribute('aria-label').replace(/ set \d+.*$/,'');
    if(!sets[ex])sets[ex]=[];
    if(input.dataset.side){
      if(!sets[ex][set]||typeof sets[ex][set]!=='object')sets[ex][set]={};
      sets[ex][set][input.dataset.side]=value;
    }else sets[ex][set]=value;
  });
  main.querySelectorAll('input[data-spring-ex]').forEach(input=>{
    if(input.value==='')return;
    const ex=input.dataset.springEx;
    if(!springs[ex])springs[ex]=[];
    springs[ex][Number(input.dataset.springSet)]=Number(input.value);
  });
  if(!Object.keys(sets).length){alert('Log at least one set first.');return}
  sendLogToMuse({
    type:'calisthenics',
    date:$('#workout-date')?.value||workoutDate,
    day:workoutDay,
    originDate:workoutOriginDate||null,
    form:$('#form-rating')?.value||'',
    discomfort:$('#discomfort')?.value||'',
    notes:$('#notes')?.value||'',
    exerciseNames:names,
    sets,springs
  });
}
function saveEndurance(event,kind){
  event.preventDefault();
  const val=id=>{const el=document.getElementById(id);return el?el.value:''};
  const num=id=>{const v=val(id);return v===''?null:Number(v)};
  const durationSeconds=(num('end-hours')||0)*3600+(num('end-minutes')||0)*60+(num('end-seconds')||0);
  const payload={
    type:kind==='running'?'run':'ride',
    editId:enduranceEdit||null,
    date:val('end-date'),
    distanceKm:num('end-distance'),
    durationSeconds,
    avgHr:num('end-avg-hr'),
    restingHr:num('end-resting-hr'),
    vo2max:num('end-vo2'),
    route:val('end-route'),
    effort:val('end-effort'),
    notes:val('end-notes')
  };
  if(kind==='running'){
    payload.runType=val('end-run-type');
    payload.intervalPace=val('end-interval-pace');
  }else{
    payload.maxSpeedKmh=num('end-max-speed');
    payload.elevationM=num('end-elevation');
  }
  if(!payload.date||!payload.distanceKm||!payload.durationSeconds){alert('Add the date, distance and duration first.');return}
  sendLogToMuse(payload);
}

const dayEntries=()=>{const map=new Map();const add=(date,item)=>{if(!map.has(date))map.set(date,{date,cal:[],runs:[],rides:[],nutrition:null});map.get(date)[item].push(arguments[2])};state.activities.filter(inSelectedYear).forEach(a=>{if(!map.has(a.date))map.set(a.date,{date:a.date,cal:[],runs:[],rides:[],nutrition:null});map.get(a.date).cal.push(a)});state.runs.filter(inSelectedYear).forEach(a=>{if(!map.has(a.date))map.set(a.date,{date:a.date,cal:[],runs:[],rides:[],nutrition:null});map.get(a.date).runs.push(a)});state.rides.filter(inSelectedYear).forEach(a=>{if(!map.has(a.date))map.set(a.date,{date:a.date,cal:[],runs:[],rides:[],nutrition:null});map.get(a.date).rides.push(a)});nutritionDays().filter(inSelectedYear).forEach(a=>{if(!map.has(a.date))map.set(a.date,{date:a.date,cal:[],runs:[],rides:[],nutrition:null});map.get(a.date).nutrition=a});return [...map.values()].sort((a,b)=>b.date.localeCompare(a.date))};
const daySummary=d=>{const groups=[...new Set(d.cal.flatMap(a=>groupActivities().filter(g=>g.date===d.date).map(g=>g.groupTitle)))];const nt=nutritionTotals(d.nutrition);const parts=[...groups,...d.runs.map(r=>`Run ${r.distanceKm} km`),...d.rides.map(r=>`Ride ${r.distanceKm} km`),...(d.nutrition?[`Food ${nt.calories} kcal · ${nt.protein}g protein${d.nutrition.complete?'':' (so far)'}`]:[])];return parts.join(' · ')};
function openDayView(date){selectedActivityDate=date;view='day';render()}
function renderDayView(){const d=dayEntries().find(x=>x.date===selectedActivityDate);if(!d){renderActivities();return}
 const merged={};d.cal.forEach(a=>Object.entries(a.sets||{}).forEach(([id,sets])=>{merged[id]=sets}));
 const sections=[];const seen=new Set();
 state.program.forEach(day=>daySections(day).forEach(section=>{const exs=section.exercises.filter(ex=>merged[ex.id]?.some(v=>typeof v==='number'?v>0:Number(v?.left||0)>0||Number(v?.right||0)>0));if(!exs.length)return;const key=section.title+exs.map(e=>e.id).join();if(seen.has(key))return;seen.add(key);sections.push({title:section.title,description:section.description,exercises:exs})}));
 const setText=sets=>sets.filter(v=>typeof v==='number'?v>0:Number(v?.left||0)>0||Number(v?.right||0)>0).map(v=>typeof v==='number'?v:`${v.left||0}/${v.right||0}`).join(' · ');
 const calHTML=sections.map((section,index)=>exerciseGroupHTML(null,{...section,id:section.title},index,`<div class="workout-grid">${section.exercises.map(ex=>`<article class="exercise"><img src="assets/${esc(ex.image)}" alt="${esc(ex.name)}"><div class="exercise-info"><span class="eyebrow">${esc(ex.unit)}</span><h2>${esc(ex.name)}</h2><span class="exercise-target">TARGET · ${ex.sets} × ${esc(ex.target)}</span><p>${esc(ex.cue)}</p><p><strong>${esc(setText(merged[ex.id]))}</strong></p></div></article>`).join('')}</div>`,'plan')).join('');
 const cardio=[...d.runs.map(r=>({kind:'Run',a:r})),...d.rides.map(r=>({kind:'Ride',a:r}))].map(({kind,a})=>`<article class="activity"><div><div class="eyebrow">${kind.toUpperCase()}</div><div class="activity-title">${a.distanceKm} km · ${durationText(a.durationSeconds)}</div><div class="activity-meta">${kind==='Run'?paceText(a):`${(a.distanceKm/(a.durationSeconds/3600)).toFixed(1)} km/h`}${a.avgHr?` · HR ${a.avgHr}`:''}${a.route?` · ${esc(a.route)}`:''}</div></div></article>`).join('');
 const nt=nutritionTotals(d.nutrition);const foodHTML=d.nutrition?`<section class="panel nutrition-day"><div class="panel-heading"><div><span class="eyebrow">FOOD</span><h2>${nt.calories} kcal · ${nt.protein}g protein</h2><p>${d.nutrition.complete?'Complete day':'So far today — not complete yet'} · estimated values</p></div></div><div class="food-list">${d.nutrition.meals.map(m=>`<div class="food-row">${m.image?`<img class="food-image" src="assets/${esc(m.image)}" alt="${esc(m.name)}" loading="lazy">`:``}<div class="food-main"><strong>${esc(m.name)}</strong><small>${esc(m.detail||'')}</small></div><div class="food-values"><strong>${m.calories} kcal</strong><span>${m.protein}g protein</span></div></div>`).join('')}</div></section>`:'';
 main.innerHTML=`<button class="text-button" id="back-activities">← Activities</button><div class="page-head"><div><div class="eyebrow">ACTIVITY DAY</div><h1>${esc(pretty(d.date))}</h1><p>${esc(daySummary(d))}</p></div></div>${cardio?`<div class="activity-list">${cardio}</div>`:''}${foodHTML}<div class="group-stack">${calHTML||'<div class="panel empty">No calisthenics this day.</div>'}</div>`;
 $('#back-activities').addEventListener('click',()=>nav('activities'));
 let touchX=null,touchY=null,dragging=false;
 main.style.transition='';main.style.transform='';
 main.ontouchstart=e=>{touchX=e.changedTouches[0].clientX;touchY=e.changedTouches[0].clientY;dragging=false;main.style.transition='none'};
 main.ontouchmove=e=>{if(touchX===null)return;const dx=e.changedTouches[0].clientX-touchX,dy=e.changedTouches[0].clientY-touchY;if(!dragging&&Math.abs(dx)>12&&Math.abs(dx)>Math.abs(dy)){dragging=true}if(dragging){e.preventDefault();main.style.transform=`translateX(${dx}px)`;main.style.opacity=String(Math.max(.45,1-Math.abs(dx)/500))}};
 main.ontouchend=e=>{if(touchX===null)return;const dx=e.changedTouches[0].clientX-touchX;touchX=null;const dates=dayEntries().map(x=>x.date).sort();const i=dates.indexOf(d.date);const next=dates[i+(dx<0?1:-1)];
  main.style.transition='transform .22s ease,opacity .22s ease';
  if(dragging&&Math.abs(dx)>70&&next){main.style.transform=`translateX(${dx<0?-window.innerWidth:window.innerWidth}px)`;main.style.opacity='0';setTimeout(()=>{main.style.transition='none';main.style.transform=`translateX(${dx<0?40:-40}px)`;main.style.opacity='0';openDayView(next);requestAnimationFrame(()=>{main.style.transition='transform .25s ease,opacity .25s ease';main.style.transform='';main.style.opacity=''})},220)}
  else{main.style.transform='';main.style.opacity=''}dragging=false};
}

function labStatus(test,value){
 if(test.refLow==null||test.refHigh==null)return '';
 const span=test.refHigh-test.refLow,edge=span*.1;
 if(value<test.refLow)return 'Low';if(value>test.refHigh)return 'High';
 if(value<test.refLow+edge||value>test.refHigh-edge)return 'Borderline';return 'Normal';
}
function labChart(test){
 const results=[...(test.results||[])].sort((x,y)=>x.date.localeCompare(y.date));
 if(!results.length)return `<div class="lab-empty">No results yet</div>`;
 const vals=results.map(r=>r.value),lo=Math.min(...vals,test.refLow??Infinity),hi=Math.max(...vals,test.refHigh??-Infinity),pad=Math.max((hi-lo)*.2,Math.abs(hi)*.05,1),min=lo-pad,max=hi+pad;
 const W=640,H=220,L=58,R=18,T=24,B=36,pw=W-L-R,ph=H-T-B,y=v=>T+ph-((v-min)/(max-min))*ph,x=i=>results.length===1?L+pw/2:L+pw*i/(results.length-1);
 const band=(test.refLow!=null&&test.refHigh!=null)?`<rect x="${L}" y="${y(test.refHigh)}" width="${pw}" height="${Math.max(2,y(test.refLow)-y(test.refHigh))}" class="nutrition-band"/><text x="${W-R}" y="${y(test.refHigh)-5}" text-anchor="end" class="nutrition-target-label">Ref ${test.refLow}–${test.refHigh}</text>`:'';
 const pts=results.map((r,i)=>`${x(i)},${y(r.value)}`).join(' ');
 return `<svg class="nutrition-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(test.name)} over time">${band}<line x1="${L}" x2="${W-R}" y1="${T+ph}" y2="${T+ph}" class="nutrition-axis-line"/>${results.length>1?`<polyline points="${pts}" class="nutrition-avg-line"/>`:''}${results.map((r,i)=>`<circle cx="${x(i)}" cy="${y(r.value)}" r="5" class="lab-point ${labStatus(test,r.value).toLowerCase()}"/><text x="${x(i)}" y="${y(r.value)-10}" text-anchor="middle" class="nutrition-bar-value">${r.value}</text><text x="${x(i)}" y="${H-12}" text-anchor="middle" class="nutrition-date">${r.date.slice(0,7)}</text>`).join('')}</svg>`;
}
function renderActivities(){
 const tabs=`<div class="activities-tabs" role="tablist">${[['activities','Activities'],['food','Food'],['labs','Lab tests']].map(([id,label])=>`<button type="button" data-activities-tab="${id}" class="${activitiesTab===id?'active':''}">${label}</button>`).join('')}</div>`;
 let body='';
 if(activitiesTab==='food'){
  const days=nutritionDays().filter(inSelectedYear).sort((x,y)=>y.date.localeCompare(x.date));
  body=days.length?`<div class="activity-list">${days.map(d=>{const t=nutritionTotals(d);return `<article class="activity"><div><div class="eyebrow">${esc(pretty(d.date))}</div><div class="activity-title">${t.calories} kcal · ${t.protein}g protein${d.complete?'':' (so far)'}</div><div class="activity-meta">${d.meals.map(m=>esc(m.name)).join(' · ')}</div></div><div class="activity-right"><button class="button secondary small open-day" data-date="${d.date}">Open</button></div></article>`}).join('')}</div>`:'<div class="panel empty">No food logged yet.</div>';
 }else if(activitiesTab==='labs'){
  const cats=state.labTests?.categories||[];
  body=`<p class="labs-note">Ranges from your lab reports for your age/sex where shown.</p>`+cats.map((cat,ci)=>`<details class="panel lab-category" ${ci===0?'open':''}><summary><span><span class="eyebrow">LAB TESTS</span><strong>${esc(cat.title)}</strong></span><span>${cat.tests?.length||0} tests</span></summary>${cat.tests?.length?cat.tests.map(test=>{const latest=[...(test.results||[])].sort((x,y)=>y.date.localeCompare(x.date))[0];return `<article class="lab-test"><div class="lab-test-head"><div><strong>${esc(test.name)}</strong><small>${esc(test.unit||'')}${test.refLow!=null?` · ref ${test.refLow}–${test.refHigh}`:''}</small></div>${latest?`<div class="food-values"><strong>${latest.value} ${esc(test.unit||'')}</strong><span>${esc(pretty(latest.date))} · ${labStatus(test,latest.value)}</span></div>`:''}</div>${labChart(test)}${test.note?`<p class="small-muted">${esc(test.note)}</p>`:''}</article>`}).join(''):'<div class="lab-empty">No tests added yet</div>'}</details>`).join('');
 }else{
  const days=dayEntries();
  body=days.length?`<div class="activity-list">${days.map(d=>`<article class="activity"><div><div class="eyebrow">${esc(pretty(d.date))}</div><div class="activity-title">${esc(daySummary(d))}</div></div><div class="activity-right"><button class="button secondary small open-day" data-date="${d.date}">Open</button></div></article>`).join('')}</div>`:`<div class="panel empty">No activities in ${selectedYear}.</div>`;
 }
 main.innerHTML=`<div class="page-head"><div><div class="eyebrow">YOUR HISTORY</div><h1>Activities</h1></div></div>${tabs}${body}`;
 main.querySelectorAll('[data-activities-tab]').forEach(b=>b.onclick=()=>{activitiesTab=b.dataset.activitiesTab;history.replaceState(null,'','#/'+(activitiesTab==='labs'?'labtest':'activities'));renderActivities()});
 main.querySelectorAll('.open-day').forEach(b=>b.addEventListener('click',()=>openDayView(b.dataset.date)));
}

function render(){if(!stateLoaded)return;renderWeekDots();if(view==='home')renderHome();else if(view==='calisthenics')renderCalisthenics();else if(view==='workout')renderWorkout();else if(view==='running'&&!runningFormOpen)renderRunningOverview();else if(view==='cycling'&&!cyclingFormOpen)renderCyclingOverview();else if(view==='running'||view==='cycling')renderEndurance(view);else if(view==='day')renderDayView();else renderActivities()}
async function loadState(){const response=await fetch('data/state.json',{cache:'no-store'});if(!response.ok)throw new Error('Could not read the Excel log');state=await response.json()}
document.querySelectorAll('[data-view]').forEach(button=>button.addEventListener('click',()=>{enduranceEdit=null;runningFormOpen=false;cyclingFormOpen=false;nav(button.dataset.view)}));
$('#year-filter').addEventListener('change',event=>{selectedYear=Number(event.target.value);localStorage.setItem('trainingYear',String(selectedYear));$('#crumb').textContent=(view==='workout'?`WORKOUT / DAY ${workoutDay}`:`${view.toUpperCase()} / ${selectedYear}`);if(view==='workout'||runningFormOpen||cyclingFormOpen)return;render()});
document.querySelectorAll('#week-dots button').forEach(button=>button.addEventListener('click',()=>openProgramDay(Number(button.dataset.day))));
try{await loadState();stateLoaded=true;if(location.hash==='#/labtest'){view='activities';activitiesTab='labs'}else if(location.hash==='#/activities'){view='activities';activitiesTab='activities'}$('#crumb').textContent=(view==='workout'?`WORKOUT / DAY ${workoutDay}`:`${view.toUpperCase()} / ${selectedYear}`);render();if(pendingProgramDay){const pending=pendingProgramDay;pendingProgramDay=null;openProgramDay(pending)}}catch(error){main.innerHTML=`<div class="panel"><h1>Could not open the training log</h1><p class="error">${esc(error.message)}</p><p>Keep the local website launcher running, then reload this page.</p></div>`;$('#save-status').textContent='Snapshot unavailable'}
