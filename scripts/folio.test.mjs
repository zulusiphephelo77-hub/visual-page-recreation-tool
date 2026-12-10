import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {readFileSync,existsSync} from "node:fs";
import {createHash} from "node:crypto";
const base=new URL("../public/exam-tutor/",import.meta.url);
function load(globals={},withLibrary=false,withArchive=true){
  const context=vm.createContext({structuredClone,document:{addEventListener(){},querySelector(){return null;}},crypto:globalThis.crypto,...globals});
  for(const file of ["course.js",...(withArchive?["sds600-v2.js","sds600-memo.js","sds600-modes.js"]:[]),"app.js","attempts.js",...(withLibrary?["library.js"]:[])])
    vm.runInContext(readFileSync(new URL(file,base),"utf8"),context,{filename:file});
  return expression=>vm.runInContext(expression,context);
}
test("entry assessment and both mock papers match their allocations",()=>{
  const run=load();
  assert.equal(run("schemaPack(SDS600Pack).lessons.length"),14);
  assert.equal(run("total(SDS600Pack.lessons[0])"),20);
  assert.equal(run("SDS600Pack.mocks.every(m=>total(m)===100)"),true);
});
test("an assessment backup keeps subquestion context and exact multiline input",()=>{
  const run=load();run("var t={id:'t',subject:'Test',title:'Code',questions:[{id:'a',prompt:'Read this program.',parts:[{id:'b',type:'programming',marks:2,prompt:'Return x.'},{id:'c',type:'short',marks:1,prompt:'Explain.'}]}]};state.answers.t={'a.b':'  return x;\\n','a.c':''}");
  const frozen=run("var frozen=freezeAnswers(t);state.answers.t['a.b']='changed';frozen['a.b']");
  assert.equal(frozen,"  return x;\n");
  assert.match(run("makeBackup(t,frozen)"),/Read this program\.[\s\S]*  return x;\n/);
  assert.match(run("makeBackup(t,frozen)"),/\[Unanswered\]/);
});
test("subjective work stays pending, blank questions get zero and objective answers receive marks",()=>{
  const run=load();const earned=run("var t=SDS600Pack.lessons[0];var a={answers:{scale:'Nominal','survey.group':'The whole campus versus the students surveyed.'}}; JSON.stringify(offlineScore(t,a).map(r=>r.earned))");
  assert.deepEqual(JSON.parse(earned),[2,0,null,0,0,0]);
});
test("import validation rejects duplicate IDs, invalid choices and invalid marks",()=>{
  const run=load();run("var p=structuredClone(SDS600Pack)");
  assert.throws(()=>run("p.lessons[0].questions[1].id='scale';schemaPack(p)"),/ID/);
  assert.throws(()=>run("p=structuredClone(SDS600Pack);p.lessons[0].questions[0].correct='missing';schemaPack(p)"),/answer key/);
  assert.throws(()=>run("p=structuredClone(SDS600Pack);p.lessons[0].questions[0].marks=-1;schemaPack(p)"),/marks/);
});
test("published answers omit embedded model keys",()=>{
  const run=load();
  assert.equal(run("var clone=unsignedTest(SDS600Pack.lessons[0]);leaves(clone).every(q=>q.correct===undefined && q.model===undefined)"),true);
});


test("expanded pack preserves v1 and has unique versioned assessments",()=>{
 const run=load();
 assert.equal(run("schemaPack(SDS600Expanded).lessons.length"),14);
 assert.equal(run("SDS600Expanded.lessons.every(l=>l.sections.length>=8 && l.id.startsWith('v2-') && total(l)>=30)"),true);
 assert.equal(run("SDS600Expanded.mocks.every(m=>total(m)===100)"),true);
 assert.equal(run("new Set(SDS600Expanded.lessons.map(l=>l.id)).size"),14);
 assert.equal(run("SDS600Pack.lessons[0].id"),"sds-1");
});
test("expanded mock section allocations match source papers",()=>{
 const run=load();
 assert.deepEqual(JSON.parse(run("JSON.stringify(SDS600Expanded.mocks.map(m=>m.questions.map(q=>total({questions:[q]}))))")),[[10,12,12,6,12,14,20,14],[10,10,10,8,7,10,10,10,12,13]]);
});

test("failed draft writes cannot be hidden by saving an unrelated answer or switching rooms",()=>{
 const stored=new Map(), blocked=new Set();
 const localStorage={setItem(k,v){if(blocked.has(k))throw Error("storage full");stored.set(k,v);},getItem(k){return stored.get(k)??null;}};
 const run=load({localStorage});
 run("var testDraft={id:'test',questions:[{id:'a',prompt:'A',type:'short',marks:1},{id:'b',prompt:'B',type:'short',marks:1}]};sessionKey='room1'");
 const a=run("draftPrefix(testDraft)+'a'"),b=run("draftPrefix(testDraft)+'b'");
 stored.set(a,JSON.stringify("old"));
 blocked.add(a);
 assert.equal(run("persistDraftValue(draftPrefix(testDraft)+'a','  newest\\n')"),false);
 assert.equal(run("persistDraftValue(draftPrefix(testDraft)+'b','other')"),true);
 assert.equal(run("hasDraftFailures()"),true);
 run("sessionKey='room2';state=fresh();restoreDraft(testDraft);sessionKey='room1';state=fresh();restoreDraft(testDraft)");
 assert.equal(run("state.answers.test.a"),"  newest\n");
 assert.equal(run("state.answers.test.b"),"other");
 assert.equal(run("hasDraftFailures()"),true);
 blocked.delete(a);
 assert.equal(run("persistDraftValue(draftPrefix(testDraft)+'a',state.answers.test.a)"),true);
 assert.equal(run("hasDraftFailures()"),false);
 assert.equal(stored.get(a),JSON.stringify("  newest\n"));
});
test("corrupt or unreadable draft keys remain flagged until recovered",()=>{
 const stored=new Map();
 const run=load({localStorage:{getItem(k){return stored.get(k)??null;},setItem(k,v){stored.set(k,v);}}});
 run("var testDraft={id:'test',questions:[{id:'a',prompt:'A',type:'short',marks:1},{id:'b',prompt:'B',type:'short',marks:1}]};sessionKey='room1'");
 const a=run("draftPrefix(testDraft)+'a'");
 stored.set(a,"not JSON");
 run("restoreDraft(testDraft)");
 assert.equal(run("hasDraftFailures()"),true);
 run("persistDraftValue(draftPrefix(testDraft)+'b','other')");
 assert.equal(run("hasDraftFailures()"),true);
 run("persistDraftValue(draftPrefix(testDraft)+'a','replacement')");
 assert.equal(run("hasDraftFailures()"),false);
});

test("all expanded assessment leaves have marking guidance without awarding subjective marks",()=>{
 const run=load();
 assert.equal(run("[...SDS600Expanded.lessons,...SDS600Expanded.mocks].every(t=>leaves(t).every(q=>SDS600Memo.map.get(t.id)[q.key]?.length>20))"),true);
 assert.equal(run("var t={...SDS600Expanded.lessons[1],id:'pack-sds600-v2/lesson-1'};offlineScore(t,{answers:{method:'my exact work'}}).find(r=>r.key==='method').earned"),null);
});
test("all practice packs validate and all MCQ keys score correctly",()=>{
 const run=load();
 assert.equal(run("Object.values(SDS600Modes.packs).every(p=>schemaPack(p))"),true);
 assert.equal(run("SDS600Modes.choices.flat().length"),86);
 assert.equal(run("SDS600Modes.choices.every(qs=>qs.every(q=>markSample({questions:[q]},{[q.id]:q.correct})[0].earned===1))"),true);
});

test("new SDS600 training validates every theory choice and preserves older rooms",()=>{
 const run=load();
 assert.equal(run("schemaPack(getSDS600Training()).lessons.length"),14);
 assert.equal(run("getSDS600Training().lessons.every(l=>leaves(l).every(p=>validateTrainingPart(p)))"),true);
 assert.equal(run("getSDS600Training().lessons.flatMap(l=>leaves(l)).filter(p=>p.type==='single').length"),114);
 assert.equal(run("getSDS600Training().mocks.every(m=>total(m)===100)"),true);
 assert.equal(run("SDS600Expanded.lessons[0].id"),"v2-sds-1");
 assert.equal(run("getSDS600Training().lessons.every(l=>leaves(l).filter(p=>p.type==='single').every(p=>offlineScore(l,{answers:{[p.key]:p.correct}}).find(r=>r.key===p.key).earned===p.marks))"),true);
 assert.equal(run("getSDS600Training().lessons.every(l=>leaves(l).filter(p=>p.type==='single').every(p=>{const wrong=p.options.find(v=>v!==p.correct);const r=offlineScore(l,{answers:{[p.key]:wrong}}).find(r=>r.key===p.key);return r.earned===0 && r.feedback.includes(p.correct)}))"),true);
});
test("new generated theory must have four options, validated keys and explanations",()=>{
 const run=load();
 run("state.plan={subject:'Any subject'};var q={id:'x',prompt:'Choose',marks:2,type:'single',options:['A','B','C','D'],correct:'B',model:'Reason'}");
 assert.equal(run("normalizeTest({questions:[q]},'t','Training').training"),true);
 assert.throws(()=>run("validateTrainingPart({...q,type:'theory'})"),/Theory must/);
 assert.throws(()=>run("validateTrainingPart({...q,options:['A','B','C']})"),/four/);
 assert.throws(()=>run("validateTrainingPart({...q,options:['A','a','C','D']})"),/distinct/);
 assert.throws(()=>run("validateTrainingPart({...q,correct:'E'})"),/key/);
 assert.throws(()=>run("validateTrainingPart({...q,model:''})"),/explanation/);
 assert.throws(()=>run("validateTrainingPart({...q,type:'multi',correct:['B','B']})"),/key/);
});

test("history merge preserves live submissions and newer grades",()=>{
 const run=load();
 assert.deepEqual(JSON.parse(run(`JSON.stringify(mergeAttemptHistory([{id:'new',time:3},{id:'same',time:2,result:{earned:5}}],[{id:'same',time:2,result:{earned:1}},{id:'old',time:1}]).map(a=>[a.id,a.result?.earned??null]))`)),[["new",null],["same",5],["old",null]]);
 assert.equal(run("belongsToCurrentAssessment({tests:{'lesson-0':{id:'new-course'}}},{k:'lesson-0',test:{id:'old-course'}})"),false);
});
test("returning to a room rejects history from its earlier visit",async()=>{
 const waiting=[];
 const run=load({Materials:{attemptKeys(){return new Promise(resolve=>waiting.push(resolve));},get(id){return Promise.resolve(id.startsWith('grade/')?null:{id,scope:id.split('/')[1],time:1,k:'lesson-0',test:{id:'t',title:'Test',questions:[{id:'q',type:'short',prompt:'Explain',marks:1}]},answers:{q:'answer'}});}}});
 run("var tab='teach';sessionKey='A';state=fresh();var first=hydrateDrafts();sessionKey='B';state=fresh();var second=hydrateDrafts();sessionKey='A';state=fresh();var third=hydrateDrafts()");
 waiting[2](["attempt/A/recent"]);await run("third");
 waiting[0](["attempt/A/stale"]);await run("first");
 waiting[1](["attempt/B/other"]);await run("second");
 assert.equal(run("attemptRows.map(a=>a.id).join(',')"),"attempt/A/recent");
});
test("replacing a course resets active progress but preserves original answers",async()=>{
 const run=load({localStorage:{setItem(){}},document:{addEventListener(){},querySelector(){return null;}},Materials:{put:async()=>{}}});
 run("change=()=>{};state.plan={id:'old'};state.submitted=['lesson-0'];state.pending={id:'old',k:'lesson-0'};state.mockIndex=1;state.selectedAttempt='old';state.answers.old={a:'exact answer'}");
 await run("installPlan({id:'new',subject:'New',lessons:[{title:'One',topics:[],refs:[]}]},null)");
 assert.equal(run("submittedKeys().size"),0);
 assert.equal(run("state.pending"),null);
 assert.equal(run("state.mockIndex"),0);
 assert.equal(run("state.answers.old.a"),"exact answer");
});
test("archived grades remain in history and cannot contaminate active totals",async()=>{
 const records=[];
 const run=load({localStorage:{setItem(){}},document:{addEventListener(){},querySelector(){return null;}},Materials:{put:async a=>records.push(a)}});
 run("change=()=>{};sessionKey='A';state.plan={id:'new',lessons:[]};state.tests={'lesson-0':{id:'new/lesson-0'}};var old={id:'old',scope:'A',time:1,k:'lesson-0',test:{id:'old/lesson-0',title:'Old',questions:[{id:'q',marks:2,type:'short',prompt:'Question'}]},answers:{q:'Answer'}}");
 await run("finishGrade(old,[{key:'q',earned:2,feedback:'Correct',model:'Answer'}],{strengths:[],weaknesses:[],priorities:[],worked:''})");
 assert.equal(records.length,1);
 assert.equal(run("resultList().length"),0);
 assert.equal(run("attemptRows[0].result.earned"),2);
});

test("pending submissions are isolated by assessment version, including legacy migration",()=>{
 const run=load();
 run(`state.tests={'lesson-0':{id:'test-a'},'lesson-1':{id:'test-b'}};
 var aa={id:'a1',k:'lesson-0',test:{id:'test-a'},time:1};
 var bb={id:'b1',k:'lesson-1',test:{id:'test-b'},time:2};
 state.pending={id:'a1',k:'lesson-0'};
 reconcilePending(state,[bb,aa]);`);
 assert.equal(run("pendingFor(state,'lesson-0','test-a')"),"a1");
 assert.equal(run("pendingFor(state,'lesson-1','test-b')"),"b1");
 run("startRetake(state,aa,[bb,aa]);reconcilePending(state,[bb,aa])");
 assert.equal(run("pendingFor(state,'lesson-0','test-a')"),null);
 assert.equal(run("pendingFor(state,'lesson-1','test-b')"),"b1");
 run("var aa2={...aa,id:'a2',time:3};reconcilePending(state,[aa2,bb,aa])");
 assert.equal(run("pendingFor(state,'lesson-0','test-a')"),"a2");
 run("aa2.result={earned:1};reconcilePending(state,[aa2,bb,aa])");
 assert.equal(run("pendingFor(state,'lesson-0','test-a')"),null);
 assert.equal(run("pendingFor(state,'lesson-1','test-b')"),"b1");
});
test("previously awarded marks survive partial-marking retries",()=>{
 const run=load();
 const result=run(`JSON.stringify(preserveMarkedRows({rows:[{key:'a',earned:2,feedback:'original'},{key:'b',earned:null}]},[{key:'a',earned:0,feedback:'wrong'},{key:'b',earned:3}]))`);
 assert.deepEqual(JSON.parse(result),[{key:"a",earned:2,feedback:"original"},{key:"b",earned:3}]);
});
test("a partial AI retry failure preserves its persisted grade and retries the correct lesson",async()=>{
 const run=load({Materials:{get:async()=>null}});
 run(`var calls=[],writes=0;state.plan={lessons:[{},{}]};state.current=0;
 state.tests['lesson-1']={id:'t',training:true,questions:[{id:'a',type:'single',prompt:'Choose',marks:2,options:['A','B','C','D'],correct:'A',model:'Reason'},{id:'b',type:'programming',prompt:'Write code',marks:3}]};
 var attempt={id:'x',k:'lesson-1',test:unsignedTest(state.tests['lesson-1']),answers:{a:'A',b:'exact code'},result:{max:5,markedMax:2,rows:[{key:'a',earned:2,feedback:'Original',model:'A'},{key:'b',earned:null,feedback:'Pending'}]}};
 contextFor=async i=>{calls.push(i);return {}};
 ask=async()=>{throw Error('AI unavailable')};
 finishGrade=async()=>{writes++};`);
 await assert.rejects(run("gradeAttempt(attempt)"),/AI unavailable/);
 assert.equal(run("calls.join(',')"),"1");
 assert.equal(run("writes"),0);
 assert.equal(run("attempt.result.rows[0].earned"),2);
 assert.equal(run("attempt.answers.b"),"exact code");
});

function recoveryHarness(materials) {
 const run=load({Materials:materials,localStorage:{getItem(){return null;},setItem(){}}});
 run(`var tab='teach', graded=[], reported=[], writes=0;
   var render=()=>{}, syncLocation=()=>{}, report=e=>reported.push(String(e));
   save=()=>{};message=()=>{};
   gradeAttempt=async a=>{graded.push(a)};
   sessionKey='room';state=fresh();state.plan={id:'course',lessons:[{},{}]};
   state.tests['lesson-0']={id:'t',title:'Test',questions:[{id:'q',type:'programming',prompt:'Write code',marks:2}]};
   state.answers.t={q:'  original code\\n'};`);
 return run;
}
test("failed history recovery blocks writes and retries the saved pending snapshot",async()=>{
 const old={id:"attempt/room/old",scope:"room",k:"lesson-0",time:1,test:{id:"t",title:"Test",questions:[{id:"q",type:"programming",prompt:"Write code",marks:2}]},answers:{q:"  persisted code\n"}};
 let fail=true;const writes=[];
 const run=recoveryHarness({attemptKeys:async()=>{if(fail)throw Error("IDB unavailable");return [old.id];},get:async id=>id===old.id?old:null,add:async a=>writes.push(a)});
 assert.equal(await run("hydrateDrafts()"),false);
 // The first submit is also a recovery attempt and must fail closed.
 await run("submit()");
 assert.equal(writes.length,0);
 assert.equal(run("graded.length"),0);
 assert.match(run("problem"),/could not be recovered/);
 assert.equal(run("state.answers.t.q"),"  original code\n");
 run("state.answers.t.q='edited after failure'");
 fail=false;
 await run("retry()");
 assert.equal(writes.length,0);
 assert.equal(run("graded[0].id"),old.id);
 assert.equal(run("graded[0].answers.q"),old.answers.q);
 assert.equal(run("state.answers.t.q"),"edited after failure");
});
test("retry after failed history read keeps the original new submission snapshot",async()=>{
 let fail=true;const writes=[];
 const run=recoveryHarness({attemptKeys:async()=>{if(fail)throw Error("IDB unavailable");return [];},get:async()=>null,add:async a=>writes.push(a)});
 await run("submit()");
 assert.equal(writes.length,0);
 run("state.answers.t.q='new draft'");
 fail=false;await run("retry()");
 assert.equal(writes.length,1);
 assert.equal(writes[0].answers.q,"  original code\n");
 assert.equal(run("graded[0].id"),writes[0].id);
 assert.equal(run("state.answers.t.q"),"new draft");
});
test("a superseded history read cannot authorise a submission",async()=>{
 const pending=[];const writes=[];
 const run=recoveryHarness({attemptKeys:()=>new Promise(resolve=>pending.push(resolve)),get:async()=>null,add:async a=>writes.push(a)});
 run("var first=hydrateDrafts();var submitWork=submit();var second=hydrateDrafts({preserveHistory:true})");
 pending[0]([]);await run("submitWork");
 assert.equal(writes.length,0);
 assert.equal(run("graded.length"),0);
 assert.match(run("problem"),/could not be recovered/);
 pending[1]([]);assert.equal(await run("second"),true);
 await run("retry()");
 assert.equal(writes.length,1);
});
test("a listed but missing snapshot cannot be treated as empty history",async()=>{
 const writes=[];
 const run=recoveryHarness({attemptKeys:async()=>["attempt/room/missing"],get:async()=>null,add:async a=>writes.push(a)});
 await run("submit()");
 assert.equal(writes.length,0);
 assert.equal(run("graded.length"),0);
 assert.match(run("problem"),/could not be recovered/);
});
test("submission waits for a successful pending-history read",async()=>{
 let resolveKeys;const writes=[];
 const run=recoveryHarness({attemptKeys:()=>new Promise(resolve=>{resolveKeys=resolve}),get:async()=>null,add:async a=>writes.push(a)});
 run("var loading=hydrateDrafts();var submitting=submit()");
 assert.equal(writes.length,0);
 resolveKeys([]);await run("submitting");
 assert.equal(writes.length,1);
 assert.equal(run("graded[0].answers.q"),"  original code\n");
});

test("workspace validation rejects incompatible shapes without requiring new legacy fields",()=>{
 const run=load();
 assert.throws(()=>run("validateWorkspaceRecord(null)"),/invalid structure/);
 assert.throws(()=>run("validateWorkspaceRecord([])"),/invalid structure/);
 assert.throws(()=>run("validateWorkspaceRecord({tests:null})"),/invalid structure/);
 assert.throws(()=>run("validateWorkspaceRecord({plan:{lessons:null}})"),/invalid structure/);
 assert.throws(()=>run("validateWorkspaceRecord({current:-1})"),/invalid structure/);
 assert.equal(run("validateWorkspaceRecord({notes:'old workspace',unknownField:42}).unknownField"),42);
});
test("workspace restoration failure blocks saving only for its owning record",()=>{
 const writes=[];
 const run=load({localStorage:{setItem:(k,v)=>writes.push([k,v])},document:{addEventListener(){},querySelector(){return null;}}});
 run("sessionKey='bad';workspaceRestoreError={key:'bad',raw:'{broken'};save()");
 assert.equal(writes.length,0);
 assert.equal(run("storageOK"),false);
 run("sessionKey='healthy';save()");
 assert.equal(writes.length,1);
 assert.equal(writes[0][0],"healthy");
 assert.equal(run("storageOK"),true);
});

function catalogHarness(initial={},shouldFail=()=>false) {
 const records=new Map(Object.entries(initial));
 const writes=[];
 const run=load({localStorage:{
   getItem:k=>records.get(k)??null,
   setItem:(k,v)=>{if(shouldFail(k))throw Error("Quota exceeded");records.set(k,v);writes.push(k);}
 },document:{addEventListener(){},querySelector(){return null;}}},true);
 return {run,records,writes};
}
test("catalog restoration preserves malformed and structurally invalid records",()=>{
 for(const raw of ["", "{broken", "null", '{"files":null,"folders":[],"packs":[]}', '{"files":[null],"folders":[],"packs":[]}']){
   const {run,records,writes}=catalogHarness({"folio.library.v2":raw});
   assert.equal(run("restoreCatalog()"),false);
   assert.equal(run("catalogRestoreError.raw"),raw);
   assert.throws(()=>run("catalogSave()"),/restoration is required/);
   run("sessionKey='protected';save()");
   assert.equal(writes.length,0);
   assert.equal(records.get("folio.library.v2"),raw);
   assert.equal(run("storageOK"),false);
 }
});
test("catalog restoration accepts a repaired record and preserves unknown fields",()=>{
 const {run,records}=catalogHarness({"folio.library.v2":"{broken"});
 assert.equal(run("restoreCatalog()"),false);
 const repaired=JSON.stringify({files:[],folders:[{id:"sds600-study-materials",name:"My SDS600"}],packs:[],unknown:"keep"});
 records.set("folio.library.v2",repaired);
 assert.equal(run("restoreCatalog()"),true);
 assert.equal(run("catalogRestoreError"),null);
 assert.equal(run("catalog.unknown"),"keep");
 assert.equal(records.get("folio.library.v2"),repaired);
});
test("legacy migration retry does not overwrite an existing workspace or newer draft",()=>{
 const legacyKey="folio.exam-workspace.v1", dest="folio.room.folder.imported-workspace", draft=dest+"/draft/t/q";
 const legacy=JSON.stringify({notes:"legacy",tests:{"lesson-0":{id:"t",questions:[]}},answers:{t:{q:"old answer"}}});
 let fail=true;
 const {run,records}=catalogHarness({[legacyKey]:legacy},k=>fail && k==="folio.library.v2");
 assert.equal(run("restoreCatalog()"),false);
 assert.equal(records.get(legacyKey),legacy);
 const newer=JSON.stringify({notes:"newer workspace",tests:{"lesson-0":{id:"t",questions:[]}}});
 records.set(dest,newer);records.set(draft,JSON.stringify("newer draft"));
 fail=false;
 assert.equal(run("restoreCatalog()"),true);
 assert.equal(records.get(dest),newer);
 assert.equal(records.get(draft),JSON.stringify("newer draft"));
 assert.equal(records.get(legacyKey),legacy);
 assert.equal(run("catalog.folders.filter(f=>f.id==='imported-workspace').length"),1);
});
test("retry cannot replace a previously unreadable catalog with an empty library",()=>{
 const {run,records,writes}=catalogHarness({"folio.library.v2":"{broken"});
 assert.equal(run("restoreCatalog()"),false);
 records.delete("folio.library.v2");
 assert.equal(run("restoreCatalog()"),false);
 assert.equal(run("catalogRestoreError.raw"),"{broken");
 assert.equal(writes.length,0);
});

test("marked summaries use submission time and immutable ID, not grading order",()=>{
 const run=load();
 run(`state.tests={'lesson-0':{id:'t'},'lesson-1':{id:'other'}};
   var earlier={id:'a',time:10,k:'lesson-0',test:{id:'t'},result:{earned:1,time:10}};
   var tied={...earlier,id:'z',result:{earned:3,time:10}};
   var pending={...earlier,id:'pending',time:11,result:undefined};
   var archived={...earlier,id:'archive',time:12,test:{id:'archived'},result:{earned:9,time:12}};
   var other={id:'other',time:2,k:'lesson-1',test:{id:'other'},result:{earned:4,time:2}};
   state.results['lesson-0']=earlier.result;
   refreshLatestMarkedResults(state,[earlier,other,pending,archived,tied]);`);
 assert.equal(run("state.results['lesson-0'].earned"),3);
 assert.equal(run("state.results['lesson-1'].earned"),4);
 run("refreshLatestMarkedResults(state,[tied,earlier])");
 assert.equal(run("state.results['lesson-0'].earned"),3);
 assert.equal(run("mergeAttemptHistory([earlier,tied],[])[0].id"),"z");
 run("state.results['lesson-0']={earned:5,time:20};refreshLatestMarkedResults(state,[earlier,tied])");
 assert.equal(run("state.results['lesson-0'].earned"),5);
});
test("feedback on a previous attempt cannot replace the latest marked retake",async()=>{
 const records=[];
 const run=load({localStorage:{setItem(){}},document:{addEventListener(){},querySelector(){return null;}},Materials:{put:async a=>records.push(a)}});
 run(`change=()=>{};sessionKey='A';state.plan={id:'course',offline:true,lessons:[]};
   var test={id:'t',title:'Test',questions:[{id:'q',marks:5,type:'short',prompt:'Question'}]};
   state.tests={'lesson-0':test};
   var first={id:'a',scope:'A',time:10,k:'lesson-0',test,answers:{q:'first'}};
   var retaken={...first,id:'z',answers:{q:'retake'}};
   var later={...first,id:'later',time:11,answers:{q:'later'}};
   var insights={strengths:[],weaknesses:[],priorities:[],worked:''};
   var row=n=>[{key:'q',earned:n,feedback:'feedback',model:'model'}];`);
 await run("finishGrade(retaken,row(4),insights)");
 await run("finishGrade(first,row(1),insights)");
 assert.equal(run("state.results['lesson-0'].earned"),4);
 assert.equal(run("state.results['lesson-0'].answers.q"),"retake");
 assert.equal(run("state.selectedAttempt"),"a");
 assert.equal(run("attemptRows.find(a=>a.id==='a').result.earned"),1);
 await run("finishGrade(later,row(2),insights)");
 await run("finishGrade(retaken,row(5),insights)");
 assert.equal(run("state.results['lesson-0'].earned"),2);
 assert.equal(run("state.results['lesson-0'].answers.q"),"later");
 assert.equal(records.length,4);
});
test("hydration repairs a cached tied summary from persisted history",async()=>{
 const testRecord={id:"t",title:"Test",questions:[{id:"q",prompt:"Explain",type:"short",marks:4}]};
 const records={};
 for(const [suffix,earned] of [["a",1],["z",4]]){
   const id="attempt/A/"+suffix;
   records[id]={id,scope:"A",time:10,k:"lesson-0",test:testRecord,answers:{q:"answer"}};
   records["grade/"+id]={id:"grade/"+id,result:{k:"lesson-0",time:10,answers:{q:"answer"},earned,max:4,markedMax:4,rows:[{key:"q",earned,feedback:"Feedback",model:"Model"}]}};
 }
 const run=load({localStorage:{getItem(){return null;}},Materials:{attemptKeys:async()=>["attempt/A/a","attempt/A/z"],get:async id=>records[id]}});
 run("var tab='teach';sessionKey='A';state.tests={'lesson-0':{id:'t',questions:[]}};state.results={'lesson-0':{time:10,earned:1}}");
 assert.equal(await run("hydrateDrafts()"),true);
 assert.equal(run("state.results['lesson-0'].earned"),4);
 assert.equal(run("attemptRows[0].id"),"attempt/A/z");
});

function feedbackHarness(){
 const run=load();
 run(`var published={id:'t',title:'Test',questions:[
   {id:'mcq',type:'single',prompt:'Pick',options:['A','B','C','D'],correct:'A',marks:2},
   {id:'multi',type:'multi',prompt:'Pick two',options:['A','B','C','D'],correct:['A','B'],marks:4},
   {id:'num',type:'calculation',prompt:'Calculate',correct:2.5,marks:3},
   {id:'code',type:'programming',prompt:'Write code',marks:5}
 ]};
 state.tests['lesson-0']=published;
 var at={id:'a',k:'lesson-0',test:unsignedTest(published),answers:{mcq:'A',multi:['A'],num:'2.5',code:'  exact code\\n'}};
 var rows=[{key:'mcq',earned:2},{key:'multi',earned:2},{key:'num',earned:3},{key:'code',earned:4}];`);
 return run;
}
test("feedback may assess written code but cannot alter deterministic choice or numerical marks",()=>{
 const run=feedbackHarness();
 assert.doesNotThrow(()=>run("verifyObjectiveFeedback(state,at,rows)"));
 for(const [key,value] of [["mcq",0],["multi",4],["num",1]]) {
   assert.throws(()=>run(`verifyObjectiveFeedback(state,at,rows.map(r=>r.key===${JSON.stringify(key)}?{...r,earned:${value}}:r))`),/conflicts with a protected mark/);
 }
 assert.equal(run("at.answers.code"),"  exact code\n");
 assert.equal(run("at.result"),undefined);
 assert.equal(run("resultList().length"),0);
});
test("objective feedback validates the frozen answer rather than the current edited draft",()=>{
 const run=feedbackHarness();
 run("state.answers.t={mcq:'B',multi:['D'],num:'100',code:'new draft'}");
 assert.doesNotThrow(()=>run("verifyObjectiveFeedback(state,at,rows)"));
 assert.throws(()=>run("verifyObjectiveFeedback(state,at,rows.map(r=>r.key==='mcq'?{...r,earned:0}:r))"),/protected mark/);
});
test("archive feedback preserves all awarded marks without inventing unavailable keys",()=>{
 const run=feedbackHarness();
 run("at.result={rows:[{key:'mcq',earned:2},{key:'multi',earned:2},{key:'num',earned:3},{key:'code',earned:null}]};state.tests={}");
 assert.doesNotThrow(()=>run("verifyObjectiveFeedback(state,at,rows)"));
 assert.throws(()=>run("verifyObjectiveFeedback(state,at,rows.map(r=>r.key==='num'?{...r,earned:0}:r))"),/protected mark/);
 assert.equal(run("at.result.rows[3].earned"),null);
 assert.equal(run("protectedFeedbackMarks(state,at).size"),3);
});
test("a matching assessment ID with changed question content cannot supply objective keys",()=>{
 const run=feedbackHarness();
 run("published.questions[0].prompt='Changed question'");
 assert.throws(()=>run("verifyObjectiveFeedback(state,at,rows)"),/no longer matches/);
});

function selectionHarness(){
 const run=load({localStorage:{getItem(){return null;},setItem(){}},document:{addEventListener(){},querySelector(){return null;}}});
 run(`var tab='teach',renders=0;sessionKey='room';state=fresh();
 state.plan={id:'course',subject:'Subject',lessons:[{title:'First'},{title:'Second'}],mocks:[{title:'Paper 1'},{title:'Paper 2'}]};
 state.current=0;state.view='lesson';state.mockIndex=0;
 state.lessons['lesson-0']={title:'First',sections:[{title:'First',text:'Existing lesson'}]};
 render=()=>{renders++};syncLocation=()=>{};save=()=>{};
 change=v=>{state.view=v;problem='';retry=null};
 contextFor=async i=>({index:i});
 var fail=true,calls=[];
 ask=async(task,context)=>{calls.push([task,context.index]);if(fail)throw Error('Temporary failure');return {sections:[{title:'Second',text:'New lesson'}],title:'Paper 2',questions:[{prompt:'Choose',type:'single',marks:1,options:['A','B','C','D'],correct:'A',model:'Reason'}]};};
 `);
 return run;
}
test("lesson load failure preserves selection and retry opens only the requested lesson",async()=>{
 const run=selectionHarness();
 await run("openLesson(1)");
 assert.equal(run("state.current"),0);
 assert.equal(run("state.view"),"lesson");
 assert.match(run("problem"),/Temporary failure/);
 assert.equal(run("state.lessons['lesson-1']"),undefined);
 run("fail=false");
 await run("retry()");
 assert.equal(run("state.current"),1);
 assert.equal(run("state.lessons['lesson-1'].title"),"Second");
 assert.equal(run("state.view"),"lesson");
 assert.equal(run("JSON.stringify(calls)"),'[["lesson",1],["lesson",1]]');
});
test("mock failure retains prior selection and retry opens the correct paper",async()=>{
 const run=selectionHarness();
 await run("startAssessment(2,1)");
 assert.equal(run("state.current"),0);
 assert.equal(run("state.mockIndex"),0);
 assert.equal(run("state.view"),"lesson");
 run("fail=false");
 await run("retry()");
 assert.equal(run("state.current"),2);
 assert.equal(run("state.mockIndex"),1);
 assert.equal(run("state.tests['mock-1'].id"),"course/mock-1");
 assert.equal(run("state.tests.mock"),undefined);
 assert.equal(run("state.view"),"test");
});
test("lesson retry cannot escape its original course or selection",async()=>{
 const run=selectionHarness();
 await run("openLesson(1)");
 run("var oldRetry=retry;state.plan={...state.plan,id:'replacement'};fail=false");
 await run("oldRetry()");
 assert.equal(run("calls.length"),1);
 assert.equal(run("state.current"),0);
 assert.equal(run("retry"),null);
 assert.match(run("problem"),/no longer active/);
});
test("stale lesson response cannot populate a returning workspace",async()=>{
 const run=selectionHarness();
 run("var resolveLesson;ask=()=>new Promise(resolve=>resolveLesson=resolve);var oldWorkspace=state;var oldCourse=state.plan;var pendingLoad=ensureLesson(1)");
 // Flush request setup before swapping the visit.
 await Promise.resolve();await Promise.resolve();await Promise.resolve();
 run("state=fresh();state.plan=oldCourse;resolveLesson({sections:[{title:'Stale',text:'Old'}]})");
 await assert.rejects(run("pendingLoad"),/original course/);
 assert.equal(run("state.lessons['lesson-1']"),undefined);
 assert.equal(run("oldWorkspace.lessons['lesson-1']"),undefined);
});
test("assessment generation deduplicates and rejects a superseded course response",async()=>{
 const run=selectionHarness();
 run("var resolveTest;ask=()=>{calls.push('request');return new Promise(resolve=>resolveTest=resolve)};var one=ensureTest();var two=ensureTest()");
 await Promise.resolve();await Promise.resolve();await Promise.resolve();
 assert.equal(run("calls.length"),1);
 run("state.plan={...state.plan,id:'replacement'};resolveTest({questions:[{prompt:'Choose',type:'single',marks:1,options:['A','B','C','D'],correct:'A',model:'Reason'}]})");
 await Promise.all([assert.rejects(run("one"),/original course/),assert.rejects(run("two"),/original course/)]);
 assert.equal(run("state.tests['lesson-0']"),undefined);
});

function uploadHarness(){
 const records=new Map([["existing",{id:"existing",blob:"keep me",units:[]}]]);
 const events=[], failures={read:false,add:false,catalog:false,remove:false};
 const run=load({
   localStorage:{getItem(){return null;},setItem(k){if(k==="folio.library.v2" && failures.catalog)throw Error("Catalog quota");}},
   Materials:{
     read:async f=>{events.push(["read",f.name]);if(failures.read)throw Error("Extraction failed");return [{ref:"Section 1",text:f.name}];},
     add:async d=>{events.push(["add",d.id]);if(failures.add || records.has(d.id))throw Error("Insert failed");records.set(d.id,d);},
     remove:async id=>{events.push(["remove",id]);if(failures.remove)throw Error("Cleanup failed");records.delete(id);},
     get:async id=>records.get(id)
   },
   document:{addEventListener(){},querySelector(){return null;}}
 },true);
 run(`catalog=freshCatalog();catalog.folders.push({id:'subject',name:'Subject'});
 catalog.files.push({id:'existing',name:'Existing',folder:'subject'});
 var files=[{name:'one.txt',size:3},{name:'two.txt',size:4}];
 var queue=uploadQueue(files,'subject');
 render=()=>{};syncLocation=()=>{};save=()=>{};toast=()=>{};`);
 return {run,records,events,failures};
}
test("upload extraction and insert failure leave the same queued identity available",async()=>{
 const {run,records,events,failures}=uploadHarness();
 const id=run("queue[0].meta.id");
 failures.read=true;
 await assert.rejects(run("registerUpload(queue[0],catalog)"),/Extraction failed/);
 assert.equal(records.size,1);
 failures.read=false;failures.add=true;
 await assert.rejects(run("registerUpload(queue[0],catalog)"),/Insert failed/);
 assert.equal(records.size,1);
 failures.add=false;
 await run("registerUpload(queue[0],catalog)");
 assert.equal(run("catalog.files[1].id"),id);
 assert.equal(events.filter(e=>e[0]==="read").length,2);
 assert.deepEqual(events.filter(e=>e[0]==="add").map(e=>e[1]),[id,id]);
 assert.equal(records.get("existing").blob,"keep me");
});
test("failed catalog commit rolls back only the newly inserted source and retries with its original ID",async()=>{
 const {run,records,events,failures}=uploadHarness();
 const id=run("queue[0].meta.id");
 failures.catalog=true;
 await assert.rejects(run("registerUpload(queue[0],catalog)"),/Could not register/);
 assert.equal(run("catalog.files.length"),1);
 assert.equal(records.has(id),false);
 assert.equal(run("queue[0].stored"),false);
 assert.deepEqual(events.filter(e=>e[0]==="remove"),[["remove",id]]);
 failures.catalog=false;
 await run("registerUpload(queue[0],catalog)");
 assert.equal(run("catalog.files[1].id"),id);
 assert.equal(events.filter(e=>e[0]==="read").length,1);
 assert.equal(records.get("existing").blob,"keep me");
});
test("failed rollback retains the exact stored source for registration retry",async()=>{
 const {run,records,events,failures}=uploadHarness();
 const id=run("queue[0].meta.id");
 failures.catalog=true;failures.remove=true;
 await assert.rejects(run("registerUpload(queue[0],catalog)"),/rollback also failed/);
 assert.equal(records.has(id),true);
 assert.equal(run("queue[0].stored"),true);
 assert.equal(run("catalog.files.length"),1);
 failures.catalog=false;failures.remove=false;
 await run("registerUpload(queue[0],catalog)");
 assert.equal(run("catalog.files[1].id"),id);
 assert.equal(events.filter(e=>e[0]==="add").length,1);
 assert.equal(records.size,2);
});
test("multi-file upload retries the failed item without duplicating completed documents",async()=>{
 const {run,records,events}=uploadHarness();
 run("var realRegister=registerUpload, failed=false;registerUpload=async(item,owner)=>{if(item.file.name==='two.txt'&&!failed){failed=true;throw Error('Second document failed')}return realRegister(item,owner)}");
 await run("addFiles(files,'subject')");
 assert.match(run("problem"),/Second document failed/);
 assert.equal(run("catalog.files.length"),2);
 const firstId=run("catalog.files[1].id");
 await run("retry()");
 assert.equal(run("catalog.files.length"),3);
 assert.equal(run("catalog.files[1].id"),firstId);
 assert.equal(records.size,3);
 assert.equal(events.filter(e=>e[0]==="add").length,2);
});
test("upload ID collision cannot overwrite or delete a pre-existing source",async()=>{
 const {run,records,events}=uploadHarness();
 run("queue[0].meta.id='existing'");
 await assert.rejects(run("registerUpload(queue[0],catalog)"),/already exists/);
 assert.equal(events.length,0);
 run("catalog.files=[]");
 await assert.rejects(run("registerUpload(queue[0],catalog)"),/Insert failed/);
 assert.equal(records.get("existing").blob,"keep me");
 assert.equal(events.some(e=>e[0]==="remove"),false);
});

function exampleImportedPack(){
 const q={id:"q1",type:"single",prompt:"Choose the correct value",options:["A","B","C","D"],correct:"A",marks:2,model:"A is correct."};
 return {schema:"folio-pack-v1",subject:"Import acceptance subject",format:"Training",training:true,
  lessons:[{id:"l1",title:"First imported lesson",topics:["Example"],refs:[],sections:[{title:"Example",text:"Choose A."}],questions:[q]}],
  mocks:[{id:"m1",title:"Mock paper",questions:[q]}]};
}

function packImportHarness(){
 const records=new Map([["pack/existing",{id:"pack/existing",pack:exampleImportedPack()}]]);
 const events=[],failures={catalog:false,add:false,remove:false};
 const run=load({
   localStorage:{getItem(){return null;},setItem(k){if(k==="folio.library.v2"&&failures.catalog)throw Error("Catalog quota");}},
   Materials:{
     add:async r=>{events.push(["add",r.id]);if(failures.add||records.has(r.id))throw Error("Insert failed");records.set(r.id,r);},
     remove:async id=>{events.push(["remove",id]);if(failures.remove)throw Error("Cleanup failed");records.delete(id);},
     get:async id=>records.get(id)
   },
   location:{hash:""},URLSearchParams,
   document:{addEventListener(){},querySelector(){return null;}}
 },true);
 run(`catalog=freshCatalog();catalog.packs.push({id:'existing',name:'Existing'});
 var raw=${JSON.stringify(JSON.stringify(exampleImportedPack()))};
 var item={id:'new',file:{text:async()=>raw},pack:null,meta:null,stored:false};
 render=()=>{};syncLocation=()=>{};save=()=>{};toast=()=>{};`);
 return {run,records,events,failures};
}
test("invalid study pack import writes neither a blob nor metadata",async()=>{
 const {run,records,events}=packImportHarness();
 run("item.file={text:async()=>'{\"schema\":\"wrong\"}'}");
 await assert.rejects(run("registerPackImport(item,catalog)"),/folio-pack-v1/);
 assert.equal(records.size,1);
 assert.equal(run("catalog.packs.length"),1);
 assert.equal(events.length,0);
});
test("failed pack catalog registration rolls back and preserves the import identity",async()=>{
 const {run,records,events,failures}=packImportHarness();
 failures.catalog=true;
 await assert.rejects(run("registerPackImport(item,catalog)"),/Could not register/);
 assert.equal(records.has("pack/new"),false);
 assert.equal(run("catalog.packs.length"),1);
 failures.catalog=false;
 await run("registerPackImport(item,catalog)");
 assert.deepEqual(events,[["add","pack/new"],["remove","pack/new"],["add","pack/new"]]);
 assert.equal(run("catalog.packs[1].id"),"new");
 assert.equal(records.size,2);
});
test("failed pack rollback retains its exact blob for retry",async()=>{
 const {run,records,events,failures}=packImportHarness();
 failures.catalog=true;failures.remove=true;
 await assert.rejects(run("registerPackImport(item,catalog)"),/rollback also failed/);
 assert.equal(run("item.stored"),true);
 const retained=records.get("pack/new");
 failures.catalog=false;failures.remove=false;
 await run("registerPackImport(item,catalog)");
 assert.equal(records.get("pack/new"),retained);
 assert.equal(events.filter(e=>e[0]==="add").length,1);
 assert.equal(run("catalog.packs.length"),2);
});
test("pack ID collision never overwrites or removes the existing pack",async()=>{
 const {run,records,events}=packImportHarness();
 const existing=records.get("pack/existing");
 run("item.id='existing'");
 await assert.rejects(run("registerPackImport(item,catalog)"),/already exists/);
 assert.equal(events.length,0);
 run("catalog.packs=[]");
 await assert.rejects(run("registerPackImport(item,catalog)"),/Insert failed/);
 assert.equal(records.get("pack/existing"),existing);
 assert.deepEqual(events,[["add","pack/existing"]]);
});
test("pack import retries retain their identity and route only after successful registration",async()=>{
 const {run,records,events,failures}=packImportHarness();
 failures.catalog=true;
 await run("importPack(item.file)");
 assert.equal(run("location.hash"),"");
 assert.equal(run("catalog.packs.length"),1);
 assert.match(run("problem"),/Catalog quota/);
 failures.catalog=false;
 await run("retry()");
 const id=run("catalog.packs[1].id");
 assert.equal(new URLSearchParams(run("location.hash")).get("id"),id);
 assert.equal(records.has("pack/"+id),true);
 assert.deepEqual(events,[["add","pack/"+id],["remove","pack/"+id],["add","pack/"+id]]);
});
test("imported pack reads deduplicate, ignore prior visits and hydrate only the current visit",async()=>{
 const {run}=packImportHarness();
 run(`var pending=[],hydrated=0;
 Materials.get=id=>new Promise(resolve=>pending.push(resolve));
 hydrateDrafts=()=>{hydrated++};
 room={kind:'pack',id:'new',name:'New'};sessionKey='folio.room.pack.new';state=fresh();
 var first=loadImportedPack('new');var duplicate=loadImportedPack('new');`);
 assert.equal(run("first===duplicate"),true);
 await Promise.resolve();await Promise.resolve();
 run("var old=state;state=fresh();packLoad=null;var second=loadImportedPack('new')");
 await Promise.resolve();await Promise.resolve();
 run("pending[0]({id:'pack/new',pack:JSON.parse(raw)})");
 assert.equal(await run("first"),false);
 assert.equal(run("pack"),null);
 assert.equal(run("hydrated"),0);
 run("pending[1]({id:'pack/new',pack:JSON.parse(raw)})");
 assert.equal(await run("second"),true);
 assert.equal(run("state.plan.id"),"pack-new");
 assert.equal(run("old.plan"),null);
 assert.equal(run("hydrated"),1);
});
test("missing imported pack remains recoverable and cannot publish an empty course",async()=>{
 const {run}=packImportHarness();
 run("room={kind:'pack',id:'new',name:'New'};sessionKey='folio.room.pack.new';state=fresh();var hydrated=0;hydrateDrafts=()=>{hydrated++}");
 assert.equal(await run("loadImportedPack('new')"),false);
 assert.match(run("packLoad.error"),/could not be found/);
 assert.equal(run("state.plan"),null);
 assert.equal(run("hydrated"),0);
 run("Materials.get=async()=>({id:'pack/new',pack:JSON.parse(raw)});packLoad=null");
 assert.equal(await run("loadImportedPack('new')"),true);
 assert.equal(run("state.plan.id"),"pack-new");
 assert.equal(run("hydrated"),1);
});

test("progress distinguishes six states, excludes archives and separates mocks",()=>{
 const run=load();
 run(`state=fresh();state.plan={id:'course',lessons:Array.from({length:6},()=>({})),mocks:[{}]};
   for(let i=0;i<4;i++)state.tests['lesson-'+i]={id:'t'+i,questions:[]};
   state.tests.mock={id:'mock',questions:[]};
   state.lessons['lesson-4']={title:'Prepared'};
   state.answers.t3={q:'draft'};
   var grade={earned:0,max:10,markedMax:10},partial={earned:3,max:10,markedMax:5};
   var history=[
    {id:'a',time:1,k:'lesson-0',test:{id:'t0'},result:grade},
    {id:'b',time:2,k:'lesson-1',test:{id:'t1'},result:partial},
    {id:'c',time:3,k:'lesson-2',test:{id:'t2'}},
    {id:'d',time:4,k:'lesson-5',test:{id:'archived'},result:grade},
    {id:'e',time:5,k:'mock',test:{id:'mock'},result:grade},
    {id:'f',time:6,k:'lesson-999',test:{id:'outside'},result:grade}
   ];var progressReport=courseProgress(state,history);`);
 assert.deepEqual(JSON.parse(run("JSON.stringify(progressReport.lessons)")),{total:6,submitted:3,full:1,partial:1,pending:1,draft:1,ready:1,notStarted:1});
 assert.equal(run("progressReport.mocks.full"),1);
 assert.equal(run("progressReport.rows.get('lesson-0').status"),"full");
});
test("latest ungraded retake changes progress without discarding previous cumulative score",()=>{
 const run=load();
 run(`state=fresh();state.plan={id:'course',lessons:[{}],mocks:[]};state.tests['lesson-0']={id:'t',questions:[]};
 var grade={earned:7,max:10,markedMax:10,time:1};
 state.results['lesson-0']=grade;
 var old={id:'a',time:1,k:'lesson-0',test:{id:'t'},result:grade};
 var newer={id:'b',time:2,k:'lesson-0',test:{id:'t'}};
 var p=courseProgress(state,[old,newer]);`);
 assert.equal(run("p.lessons.pending"),1);
 assert.equal(run("p.lessons.full"),0);
 assert.equal(run("p.lessons.submitted"),1);
 assert.equal(run("JSON.stringify(cumulativeReviewed())"),"[7,10,10]");
 run("newer.result={earned:2,max:10,markedMax:5};p=courseProgress(state,[newer,old])");
 assert.equal(run("p.lessons.partial"),1);
});
test("legacy reviewed allocation derives only from awarded rows, including zero scores",()=>{
 const run=load();
 run(`var t={id:'t',questions:[{id:'a',type:'short',marks:4,prompt:'A'},{id:'b',type:'short',marks:6,prompt:'B'}]};
 var legacy={earned:0,max:10,rows:[{key:'a',earned:0},{key:'b',earned:null}]};
 state=fresh();state.plan={lessons:[{}],mocks:[]};state.tests['lesson-0']=t;state.results['lesson-0']=legacy;`);
 assert.equal(run("reviewedMarks(legacy,t)"),4);
 assert.equal(run("courseProgress().lessons.partial"),1);
 assert.equal(run("JSON.stringify(cumulativeReviewed())"),"[0,4,10]");
 assert.equal(run("reviewedMarks({max:10},t)"),0);
 assert.equal(run("reviewedMarks({max:10,markedMax:0},t)"),0);
});
test("progress ignores history from a different visit and excludes out-of-range cached keys",()=>{
 const run=load();
 run(`state=fresh();state.plan={lessons:[{}],mocks:[]};state.tests['lesson-0']={id:'t',questions:[]};
 state.tests['lesson-9']={id:'outside',questions:[]};state.submitted=['lesson-9'];
 state.results['lesson-9']={earned:10,max:10,markedMax:10};
 sessionKey='A';historyOwner={scope:'A',workspace:fresh()};
 attemptRows=[{id:'a',time:1,k:'lesson-0',test:{id:'t'},result:{earned:10,max:10,markedMax:10}}];`);
 assert.equal(run("courseProgress().lessons.submitted"),0);
 assert.equal(run("JSON.stringify(cumulativeReviewed())"),"[0,0,0]");
 run("historyOwner={scope:'A',workspace:state}");
 assert.equal(run("courseProgress().lessons.full"),1);
 assert.equal(run("submittedKeys().size"),1);
});

test("AI response validation rejects malformed text and envelopes, preserving valid whitespace",()=>{
 const run=load();
 for(const task of ["chat","transcribe","digest"]){
  const field=task==="chat"?"answer":"text";
  for(const value of [null,42,{},[], "   "])
   assert.throws(()=>run(`validateTutorResponse(${JSON.stringify(task)},${JSON.stringify({[field]:value})})`),/invalid/);
  assert.equal(run(`validateTutorResponse(${JSON.stringify(task)},${JSON.stringify({[field]:"  exact text\n"})})[${JSON.stringify(field)}]`),"  exact text\n");
 }
 assert.throws(()=>run("validateTutorResponse('chat',[])"),/invalid response/);
});
test("AI roadmap rejects malformed nested fields and strips authority flags",()=>{
 const run=load();
 run("var raw={subject:'Subject',format:'Format',offline:true,sample:true,id:'injected',lessons:[{title:'Lesson',topics:['Topic'],refs:['Page 1'],questions:[{}]}]}");
 assert.equal(run("validateRoadmap(raw).offline"),undefined);
 assert.equal(run("validateRoadmap(raw).lessons[0].questions"),undefined);
 assert.equal(run("validateRoadmap(raw).id"),undefined);
 assert.throws(()=>run("validateRoadmap({...raw,lessons:[{...raw.lessons[0],topics:[null]}]})"),/invalid roadmap lesson/);
 assert.equal(run("validateRoadmap({...raw,lessons:[]}).lessons.length"),0);
});
test("AI lesson validates nested tables, code and interactive steps",()=>{
 const run=load();
 run("var section={title:'Example',text:'Explanation',code:'  x=1\\n',math:'x=1',table:[['A','B'],[1,2]],explorer:{title:'Steps',steps:[{label:'One',detail:'Explanation'}]},simulation:'population'}");
 assert.equal(run("validateTeachingResponse({sections:[section]}).sections[0].code"),"  x=1\n");
 assert.equal(run("validateTeachingResponse({sections:[section]}).sections[0].simulation"),undefined);
 for(const bad of ["{table:[['A'],['B','C']]}","{table:[[{}]]}","{code:{}}","{math:42}","{explorer:{title:'Steps',steps:[null]}}","{explorer:{title:'Steps',steps:[]}}"])
  assert.throws(()=>run("validateTeachingResponse({sections:[{...section,..."+bad+"}]})"),/invalid/);
});
test("generated assessment rejects invalid practical keys, nesting and allocation overflow",()=>{
 const run=load();
 run("var q={prompt:'Calculate',type:'calculation',marks:3,correct:2.5};var raw={questions:[q]}");
 assert.equal(run("validateGeneratedAssessment(raw).questions[0].correct"),2.5);
 for(const bad of ["{correct:'2.5'}","{correct:Infinity}","{type:'programming',correct:2.5}","{marks:0}","{options:['A']}","{parts:[{...q,parts:[q]}]}","{source:{}}"])
  assert.throws(()=>run("validateGeneratedAssessment({questions:[{...q,..."+bad+"}]})"),/invalid/);
 assert.throws(()=>run("validateGeneratedAssessment({questions:[{...q,marks:Number.MAX_SAFE_INTEGER},q]})"),/allocation/);
 assert.equal(run("validateGeneratedAssessment({questions:[{...q,id:'untrusted',actions:['delete'],model:'Explanation'}]}).questions[0].id"),"q1");
 assert.equal(run("validateGeneratedAssessment({questions:[{...q,actions:['delete']}]}).questions[0].actions"),undefined);
});
test("malformed generated teaching response preserves prior selection and is retryable",async()=>{
 const run=selectionHarness();
 run("fail=false;ask=async()=>({sections:[{title:'Bad',text:'Bad',explorer:{title:'Steps',steps:[null]}}]})");
 await run("openLesson(1)");
 assert.equal(run("state.current"),0);
 assert.equal(run("state.lessons['lesson-1']"),undefined);
 assert.match(run("problem"),/interactive example/);
 run("ask=async()=>({sections:[{title:'Good',text:'Explanation'}]})");
 await run("retry()");
 assert.equal(run("state.current"),1);
 assert.equal(run("state.lessons['lesson-1'].sections[0].title"),"Good");
});
test("bridge rejects unreadable JSON and invalid content with stable error code",async()=>{
 const run=load({window:{parent:{requestFolioTutor:async()=>({ok:true,content:"not JSON"})}}});
 await assert.rejects(run("ask('chat',{})"),e=>e.code==="AI_RESPONSE_INVALID");
 run("window.parent.requestFolioTutor=async()=>({ok:true,content:JSON.stringify({text:123})})");
 await assert.rejects(run("ask('digest',{})"),e=>e.code==="AI_RESPONSE_INVALID");
 run("window.parent.requestFolioTutor=async()=>({ok:true,content:JSON.stringify({answer:'A valid answer'})})");
 assert.equal((await run("ask('chat',{})")).answer,"A valid answer");
});

function markingHarness(){
 const run=load({Materials:{get:async()=>null}});
 run(`state=fresh();state.plan={lessons:[{}]};sessionKey='room';
 var t={id:'t',training:true,questions:[{id:'a',type:'single',prompt:'Pick',marks:2,options:['A','B','C','D'],correct:'A',model:'A is correct'},{id:'b',type:'programming',prompt:'Code',marks:3},{id:'c',type:'short',prompt:'Explain',marks:2}]};
 state.tests['lesson-0']=t;
 var attempt={id:'attempt',scope:'room',k:'lesson-0',test:unsignedTest(t),answers:{a:'A',b:'  exact code',c:''}};
 var response={rows:[{key:'b',earned:2.5,feedback:'Partial credit',model:'Solution'}],strengths:[],weaknesses:[],priorities:[],worked:''};
 var requests=[],writes=[],originalBridgeAsk=ask;
 contextFor=async()=>({});
 ask=async(task,context)=>{requests.push(context);return response};
 finishGrade=async(a,rows,insights)=>{writes.push({rows,insights});};
 `);
 return run;
}
test("strict marking rejects invalid scores and unknown, duplicate or missing keys",()=>{
 const run=markingHarness();
 run("var parts=leaves(attempt.test);var rows=parts.map(p=>({key:p.key,earned:p.key==='c'?0:1.5,feedback:'Feedback',model:'Model'}))");
 assert.equal(run("gradeRows(attempt.test,attempt.answers,rows)[1].earned"),1.5);
 for(const expr of ["rows.slice(1)","[rows[0],rows[0],rows[2]]","rows.map(r=>({...r,key:r.key==='b'?'unknown':r.key}))","rows.map(r=>({...r,earned:r.key==='b'?4:r.earned}))","rows.map(r=>({...r,earned:r.key==='a'?-1:r.earned}))","rows.map(r=>({...r,earned:r.key==='c'?1:r.earned}))","rows.map(r=>({...r,earned:null}))"])
  assert.throws(()=>run("gradeRows(attempt.test,attempt.answers,"+expr+")"),e=>e.code==="AI_RESPONSE_INVALID");
});
test("AI receives only unresolved rows and cannot replace local or blank marks",async()=>{
 const run=markingHarness();
 await run("gradeAttempt(attempt)");
 assert.equal(run("JSON.stringify(requests[0].questions.map(p=>p.key))"),'["b"]');
 assert.equal(run("JSON.stringify(requests[0].answers)"),'{"b":"  exact code"}');
 assert.equal(run("JSON.stringify(writes[0].rows.map(r=>r.earned))"),"[2,2.5,0]");
 assert.equal(run("attempt.answers.b"),"  exact code");
});
test("invalid initial AI marks retain deterministic rows and disclose failure",async()=>{
 const run=markingHarness();
 run("response.rows[0].earned=99");
 await run("gradeAttempt(attempt)");
 assert.equal(run("JSON.stringify(writes[0].rows.map(r=>r.earned))"),"[2,null,0]");
 assert.match(run("writes[0].insights.priorities[0]"),/AI marking could not finish/);
});
test("partial retry rejects invalid insights without publishing any change",async()=>{
 const run=markingHarness();
 run("attempt.result={max:7,markedMax:4,rows:offlineScore(t,attempt)};response.priorities=[null]");
 await assert.rejects(run("gradeAttempt(attempt)"),e=>e.code==="AI_RESPONSE_INVALID");
 assert.equal(run("writes.length"),0);
 assert.equal(run("attempt.result.rows[0].earned"),2);
 assert.equal(run("attempt.result.rows[1].earned"),null);
});
test("legacy live assessments also protect deterministic scores",async()=>{
 const run=markingHarness();
 run("t.training=false;attempt.test=unsignedTest(t)");
 await run("gradeAttempt(attempt)");
 assert.equal(run("JSON.stringify(writes[0].rows.map(r=>r.earned))"),"[2,2.5,0]");
 assert.equal(run("requests[0].questions.length"),1);
});
test("bridge propagates classified service failures without inventing an answer",async()=>{
 const run=load({window:{parent:{requestFolioTutor:async()=>({ok:false,code:"AI_CREDITS_EXHAUSTED",error:"Credits exhausted"})}}});
 await assert.rejects(run("ask('chat',{})"),e=>e.code==="AI_CREDITS_EXHAUSTED" && e.message==="Project AI credits are exhausted. Use offline study or retry after credits are restored.");
 run("window.parent.requestFolioTutor=async()=>{throw Error('network')}");
 await assert.rejects(run("ask('chat',{})"),e=>e.code==="AI_BRIDGE_FAILED");
});

function draftRestoreHarness(){
 const records=new Map(),writes=[],blocked=new Set();
 const run=load({localStorage:{
   getItem:k=>records.get(k)??null,
   setItem(k,v){if(blocked.has(k))throw Error("Quota exceeded");records.set(k,v);writes.push(k);}
 },confirm:()=>true,location:{hash:"#original"},document:{addEventListener(){},querySelector(){return null;}}});
 run(`sessionKey='room';state=fresh();state.plan={lessons:[{}]};state.view='test';
 var t={id:'t',title:'Test',questions:[
   {id:'a',type:'programming',prompt:'Code',marks:3},
   {id:'b',type:'single',prompt:'Pick',marks:2,options:['A','B','C','D'],correct:'A'},
   {id:'c',type:'multi',prompt:'Pick two',marks:2,options:['A','B','C','D'],correct:['A','C']}
 ]};state.tests['lesson-0']=t;
 state.answers.t={a:'  original code\\n',b:'B',c:['D','A']};
 var backup=draftFile(t);backup.answers={a:'  restored code\\n',b:'',c:[]};
 var notices=[];render=()=>{};toast=x=>notices.push(x);save=()=>{};`);
 return {run,records,writes,blocked};
}
test("strict backup validation rejects missing, extra, null and malformed answers before writes",async()=>{
 const {run,writes}=draftRestoreHarness();
 const original=run("JSON.stringify(state.answers.t)");
 for(const expr of ["delete backup.answers.a","backup.answers.a=null","backup.answers.extra='unrecognised'","backup.answers.c=['A','A']","backup.answers.b='Invalid'"]){
  run("var bad=structuredClone(backup);"+expr.replaceAll("backup.","bad."));
  await assert.rejects(run("restoreDraftBackup({text:async()=>JSON.stringify(bad)})"),/missing or unknown|Invalid/);
  assert.equal(run("JSON.stringify(state.answers.t)"),original);
  assert.equal(writes.length,0);
 }
});
test("valid backups round-trip exact strings, empty answers and selection order",async()=>{
 const {run,records,writes}=draftRestoreHarness();
 run("backup.answers.c=['C','A']");
 await run("restoreDraftBackup({text:async()=>JSON.stringify(backup)})");
 assert.equal(run("JSON.stringify(draftFile(t))"),run("JSON.stringify(backup)"));
 assert.equal(writes.length,3);
 assert.equal(records.get(run("draftPrefix(t)+'a'")),JSON.stringify("  restored code\n"));
 assert.equal(run("notices[0]"),"Answers restored.");
});
test("wrong scope, version or cancelled restore changes no learner data",async()=>{
 const {run,writes}=draftRestoreHarness();
 const original=run("JSON.stringify(state.answers.t)");
 for(const expr of ["bad.scope='other'","bad.assessment.id='other'","bad.assessment.questions[0].prompt='Changed'","bad.schema='wrong'"]){
  run("var bad=structuredClone(backup);"+expr);
  await assert.rejects(run("restoreDraftBackup({text:async()=>JSON.stringify(bad)})"),/different assessment/);
 }
 run("confirm=()=>false");
 assert.equal(await run("restoreDraftBackup({text:async()=>JSON.stringify(backup)})"),false);
 assert.equal(run("JSON.stringify(state.answers.t)"),original);
 assert.equal(writes.length,0);
});
test("stale restore after workspace switch or newer restore cannot apply",async()=>{
 const {run,writes}=draftRestoreHarness();
 run("var release;var pending=restoreDraftBackup({text:()=>new Promise(r=>release=r)});var old=state;state=fresh();state.plan=old.plan;state.tests=old.tests;state.view='test';release(JSON.stringify(backup))");
 assert.equal(await run("pending"),false);
 assert.equal(writes.length,0);
 run("state=old;var staleRelease;var stale=restoreDraftBackup({text:()=>new Promise(r=>staleRelease=r)})");
 await run("restoreDraftBackup({text:async()=>JSON.stringify(backup)})");
 run("staleRelease(JSON.stringify(backup))");
 assert.equal(await run("stale"),false);
 assert.equal(writes.length,3);
});
test("edits during backup reading are not overwritten",async()=>{
 const {run,writes}=draftRestoreHarness();
 run("var release;var pending=restoreDraftBackup({text:()=>new Promise(r=>release=r)});state.answers.t.a='new edit';release(JSON.stringify(backup))");
 await assert.rejects(run("pending"),/draft changed/);
 assert.equal(run("state.answers.t.a"),"new edit");
 assert.equal(writes.length,0);
});
test("partial restore write failure retains all exact restored answers in memory",async()=>{
 const {run,records,blocked}=draftRestoreHarness();
 const key=run("draftPrefix(t)+'a'");
 blocked.add(key);
 await run("restoreDraftBackup({text:async()=>JSON.stringify(backup)})");
 assert.equal(run("JSON.stringify(state.answers.t)"),run("JSON.stringify(backup.answers)"));
 assert.equal(run("hasDraftFailures()"),true);
 assert.match(run("notices[0]"),/in memory/);
 run("state.answers={};restoreDraft(t)");
 assert.equal(run("state.answers.t.a"),"  restored code\n");
 blocked.delete(key);
 assert.equal(run("persistDraftValue(draftPrefix(t)+'a',state.answers.t.a)"),true);
 assert.equal(run("hasDraftFailures()"),false);
 assert.equal(records.get(key),JSON.stringify("  restored code\n"));
});
test("invalid stored answer types do not replace an existing in-memory answer",()=>{
 const {run,records}=draftRestoreHarness();
 records.set(run("draftPrefix(t)+'a'"),"null");
 records.set(run("draftPrefix(t)+'b'"),JSON.stringify("Invalid"));
 records.set(run("draftPrefix(t)+'c'"),JSON.stringify(["A","A"]));
 const original=run("JSON.stringify(state.answers.t)");
 run("restoreDraft(t)");
 assert.equal(run("JSON.stringify(state.answers.t)"),original);
 assert.equal(run("failedDraftReads.size"),3);
 assert.equal(run("hasDraftFailures()"),true);
});

test("saved status is not confirmed before catalog and history recovery",()=>{
 const run=load({navigator:{onLine:false}});
 assert.match(run("savedStatus().text"),/Checking/);
 run("catalogChecked=true;sessionKey='room';historyOwner={scope:sessionKey,workspace:state};historyStatus='loading'");
 assert.match(run("savedStatus().text"),/Checking/);
 run("historyStatus='failed'");
 assert.equal(run("savedStatus().text"),"Submission history unavailable");
 run("historyStatus='ready'");
 assert.equal(run("savedStatus().ok"),true);
});
test("workspace quota failures survive unrelated saves and retain detached metadata",()=>{
 const blocked=new Set(["A"]),records=new Map();
 const run=load({navigator:{onLine:true},localStorage:{setItem(k,v){if(blocked.has(k))throw Error("QuotaExceededError");records.set(k,v);}}});
 run("catalogChecked=true;sessionKey='A';state.notes='new metadata';state.tests.t={id:'t',questions:[]};save()");
 assert.equal(run("savedStatus().ok"),false);
 run("state.notes='not in failed snapshot';state.tests.t.id='changed';sessionKey='B';state=fresh();save()");
 assert.equal(run("storageOK"),true);
 assert.equal(run("savedStatus().ok"),false);
 assert.equal(run("failedWorkspaceWrites.get('A').notes"),"new metadata");
 assert.equal(run("failedWorkspaceWrites.get('A').tests.t.id"),"t");
 blocked.delete("A");
 run("sessionKey='A';state={...fresh(),...structuredClone(failedWorkspaceWrites.get('A')),answers:{},files:[]};save()");
 assert.equal(run("savedStatus().ok"),true);
 assert.equal(JSON.parse(records.get("A")).notes,"new metadata");
});
test("successful workspace writes cannot hide failed answer writes",()=>{
 let fail=true;
 const run=load({navigator:{onLine:true},localStorage:{setItem(k){if(fail&&k==='room/draft/t/a')throw Error('quota');}}});
 run("catalogChecked=true;sessionKey='room';persistDraftValue('room/draft/t/a','exact');save()");
 assert.equal(run("savedStatus().ok"),false);
 fail=false;
 run("persistDraftValue('room/draft/t/a','exact')");
 assert.equal(run("savedStatus().ok"),true);
});
test("history read failures remain visible until successful current-visit hydration",async()=>{
 let fail=true;
 const run=recoveryHarness({attemptKeys:async()=>{if(fail)throw Error('unavailable');return [];},get:async()=>null});
 run("var navigator={onLine:false};catalogChecked=true");
 assert.equal(await run("hydrateDrafts()"),false);
 assert.equal(run("savedStatus().text"),"Submission history unavailable");
 fail=false;
 assert.equal(await run("hydrateDrafts({preserveHistory:true})"),true);
 assert.equal(run("savedStatus().ok"),true);
});

function databaseHarness(){
 const opens=[],transactions=[],closed=[];
 const context=vm.createContext({TextDecoder, indexedDB:{open(){const req={};opens.push(req);return req;}}});
 vm.runInContext(readFileSync(new URL("materials.js",base),"utf8"),context);
 const run=expr=>vm.runInContext(expr,context);
 function connect(index){
  const db={close(){closed.push(index)},transaction(){
    const req={result:"committed"},tx={objectStore:()=>({add:()=>req,get:()=>req}),abort(){tx.onabort?.();}};
    transactions.push({tx,req});return tx;
  }};
  opens[index].result=db;opens[index].onsuccess();return db;
 }
 return {run,opens,transactions,closed,connect};
}
test("database opens deduplicate, reject failure and recover on retry",async()=>{
 const {run,opens,transactions,connect}=databaseHarness();
 const one=run("Materials.get('one')"),two=run("Materials.get('two')");
 assert.equal(opens.length,1);
 opens[0].onerror();
 await assert.rejects(one,e=>e.code==="IDB_OPEN_FAILED");
 await assert.rejects(two,e=>e.code==="IDB_OPEN_FAILED");
 const next=run("Materials.get('three')");
 assert.equal(opens.length,2);
 connect(1);await Promise.resolve();await Promise.resolve();
 transactions[0].tx.oncomplete();
 assert.equal(await next,"committed");
});
test("blocked database open rejects and late success cannot replace the newer connection",async()=>{
 const {run,opens,transactions,closed,connect}=databaseHarness();
 const first=run("Materials.get('a')");
 opens[0].onblocked();await assert.rejects(first,e=>e.code==="IDB_BLOCKED");
 const second=run("Materials.get('b')");
 const live=connect(1);connect(0);
 await Promise.resolve();await Promise.resolve();
 assert.deepEqual(closed,[0]);
 transactions[0].tx.oncomplete();await second;
 live.onclose();
 const third=run("Materials.get('c')");
 assert.equal(opens.length,3);
 connect(2);await Promise.resolve();await Promise.resolve();
 transactions[1].tx.oncomplete();await third;
});
test("request success followed by transaction abort does not acknowledge a write",async()=>{
 const {run,transactions,connect}=databaseHarness();
 const work=run("Materials.add({id:'a'})");
 connect(0);await Promise.resolve();await Promise.resolve();
 let settled=false;work.then(()=>settled=true,()=>settled=true);
 await Promise.resolve();assert.equal(settled,false);
 transactions[0].tx.onabort();
 await assert.rejects(work,e=>e.code==="IDB_TRANSACTION_FAILED");
 const retry=run("Materials.add({id:'a'})");
 await Promise.resolve();await Promise.resolve();
 transactions[1].tx.oncomplete();
 assert.equal(await retry,"committed");
});
test("frozen submission insert retries accept only an identical committed snapshot",async()=>{
 const records=new Map(),run=load({Materials:{
   add:async a=>{if(records.has(a.id))throw Error("duplicate");records.set(a.id,structuredClone(a));},
   get:async id=>records.get(id)
 }});
 run("var snapshot={id:'attempt/A/a',answers:{q:'  exact code'}}");
 await run("persistFrozenAttempt(snapshot)");
 await run("persistFrozenAttempt(snapshot)");
 await assert.rejects(run("persistFrozenAttempt({...snapshot,answers:{q:'changed'}})"),/different frozen submission/);
 assert.equal(records.get("attempt/A/a").answers.q,"  exact code");
});
test("aborted submission retry preserves frozen identity and exact answers",async()=>{
 let fail=true;const writes=[];
 const run=recoveryHarness({attemptKeys:async()=>[],get:async()=>null,add:async a=>{writes.push(a);if(fail)throw Error("aborted");}});
 await run("submit()");
 assert.equal(run("graded.length"),0);
 assert.match(run("problem"),/aborted/);
 run("state.answers.t.q='edited'");
 fail=false;await run("retry()");
 assert.equal(writes.length,2);
 assert.equal(writes[0].id,writes[1].id);
 assert.equal(writes[1].answers.q,"  original code\n");
 assert.equal(run("graded.length"),1);
});
test("corrupted persisted grade or answer fails closed without changing current results",async()=>{
 const id="attempt/room/saved",testRecord={id:"t",title:"Test",questions:[{id:"q",type:"programming",prompt:"Write code",marks:2}]};
 const attempt={id,scope:"room",time:1,k:"lesson-0",test:testRecord,answers:{q:"original"}};
 const grade={id:"grade/"+id,result:{k:"lesson-0",time:1,answers:attempt.answers,max:2,markedMax:2,earned:9,rows:[{key:"q",earned:9,feedback:"Invalid"}]}};
 const run=recoveryHarness({attemptKeys:async()=>[id],get:async key=>key===id?attempt:grade});
 assert.equal(await run("hydrateDrafts()"),false);
 assert.equal(run("historyStatus"),"failed");
 assert.equal(run("Object.keys(state.results).length"),0);
 grade.result.earned=2;grade.result.rows[0].earned=2;
 attempt.answers.q=null;
 assert.equal(await run("hydrateDrafts({preserveHistory:true})"),false);
 assert.equal(run("Object.keys(state.results).length"),0);
 attempt.answers.q="original";
 assert.equal(await run("hydrateDrafts({preserveHistory:true})"),true);
 assert.equal(run("state.results['lesson-0'].earned"),2);
});

test("recovered assessment keys accept lesson and mock identifiers without accepting malformed keys",()=>{
 const run=load();
 run(`var a={id:'attempt/room/a',scope:'room',time:1,k:'lesson-0',test:{id:'t',title:'Test',questions:[{id:'q',type:'short',prompt:'Explain',marks:1}]},answers:{q:'exact answer'}}`);
 for(const key of ["lesson-0","lesson-13","mock","mock-1"]){
  assert.equal(run("validateRecoveredAttempt({...a,k:"+JSON.stringify(key)+"},a.id,a.scope).k"),key);
 }
 for(const key of ["lesson-d","lesson-","mock-other","mock-","lesson-0x",null,["lesson-0"]]){
  assert.throws(()=>run("validateRecoveredAttempt({...a,k:"+JSON.stringify(key)+"},a.id,a.scope)"),/saved submission is invalid/);
 }
});

test("built-in practice packs are deferred until first use and retain full original content",()=>{
 let clones=0;
 const run=load({structuredClone:value=>{
   if(value?.lessons&&value?.mocks)clones++;
   return structuredClone(value);
 }});
 assert.equal(clones,1,"only v1 to v2 clone at startup");
 assert.equal(run("Object.keys(SDS600Modes.packs).join(',')"),"mcq,math,python");
 assert.equal(clones,1,"enumeration must not build packs");
 // Golden fingerprints measured from main dd05f9c before lazy initialization.
 // Hash and length cover every serialized field, including exact answer keys.
 const expected={mcq:[79794,"ec86b628"],math:[49246,"4c8e1f35"],python:[44071,"565ede90"],training:[86538,"a6bf49e5"]};
 for(const [i,name] of Object.keys(expected).entries()){
   const expression=name==="training"?"getSDS600Training()":"SDS600Modes.packs["+JSON.stringify(name)+"]";
   const value=run("JSON.stringify("+expression+")");
   let hash=2166136261;
   for(let j=0;j<value.length;j++)hash=Math.imul(hash^value.charCodeAt(j),16777619)>>>0;
   assert.deepEqual([value.length,hash.toString(16)],expected[name],name+" content changed");
   assert.equal(clones,2+i,name+" should build once");
   assert.equal(run(expression+" === "+expression),true);
   assert.equal(clones,2+i,"repeat lookup must reuse the pack");
 }
});

test("mock availability is consistent for generated courses, local papers and explicit empty lists",()=>{
 const run=load({},true);
 assert.equal(run("availableMocks(null).length"),0);
 run("state=fresh();state.plan={id:'live',lessons:[{}]}");
 assert.equal(run("availableMocks()[0].title"),"Final mock examination");
 assert.equal(run("JSON.stringify(courseAssessmentKeys(state).mocks)"),'["mock"]');
 assert.equal(run("studyRequest(1,0).k"),"mock");
 assert.throws(()=>run("studyRequest(1,1)"),/valid mock examination/);
 assert.equal(run("courseProgress().mocks.total"),1);
 run("state.plan.mocks=[]");
 assert.equal(run("availableMocks().length"),0);
 assert.equal(run("courseProgress().mocks.total"),0);
 assert.throws(()=>run("studyRequest(1,0)"),/valid mock examination/);
 run("delete state.plan.mocks;state.plan.offline=true");
 assert.equal(run("availableMocks().length"),0,"offline course must not inherit a different subject's exam");
 run("state.plan.mock={title:'Legacy paper',questions:[{id:'q',prompt:'Q',type:'short',marks:1}]}");
 assert.equal(run("availableMocks()[0].title"),"Legacy paper");
 run("state.plan.mocks=[{title:'First'},{title:'Second'}]");
 assert.equal(run("studyRequest(1,1).k"),"mock-1");
 assert.equal(run("JSON.stringify(courseAssessmentKeys(state).mocks)"),'["mock","mock-1"]');
});
test("mock cards show saved paper allocation without regenerating or changing course metadata",()=>{
 const run=load({},true);
 run("state=fresh();state.plan={id:'live',lessons:[{}]};state.tests.mock={id:'live/mock',title:'Saved paper',questions:[{id:'q',prompt:'Q',type:'short',marks:7}]}");
 const cards=run("mockExamCards(state,courseProgress())");
 assert.match(cards,/Saved paper/);
 assert.match(cards,/7 marks/);
 assert.match(cards,/Ready to start/);
 assert.match(cards,/data-index="0"/);
 assert.equal(run("state.plan.mocks"),undefined);
});
test("opening a completed mock reviews it while an explicit retake resumes its draft",async()=>{
 const run=load();
 run(`state=fresh();sessionKey='A';state.plan={id:'live',lessons:[{}]};state.tests.mock={id:'live/mock',questions:[]};
   historyOwner={scope:sessionKey,workspace:state};var a={id:'saved',time:1,k:'mock',test:{id:'live/mock'},result:{earned:1}};
   attemptRows=[a];var calls=[];change=v=>calls.push(v);startAssessment=async(i,m)=>calls.push([i,m]);`);
 await run("assessmentAction('mock-paper',{dataset:{index:'0'}})");
 assert.equal(run("state.selectedAttempt"),"saved");
 assert.equal(run("state.current"),1);
 assert.equal(run("JSON.stringify(calls)"),'["results"]');
 run("startRetake(state,a,attemptRows)");
 await run("assessmentAction('mock-paper',{dataset:{index:'0'}})");
 assert.equal(run("JSON.stringify(calls)"),'["results",[1,0]]');
});

test("fresh library has no compulsory subject or statistics catalog record",()=>{
 const {run,records,writes}=catalogHarness();
 assert.equal(run("restoreCatalog()"),true);
 assert.equal(run("catalog.folders.length"),0);
 assert.equal(run("catalog.packs.length"),0);
 assert.deepEqual(JSON.parse(records.get("folio.library.v2")).folders,[]);
 assert.equal(writes.length,1);
 assert.match(run("renderSubjectFolders()"),/Create your first subject folder/);
 assert.doesNotMatch(run("renderSubjectFolders()"),/sds600/);
 assert.match(run("renderLegacyArchive()"),/Recover a previous built-in course/);
});
test("legacy archive activation is explicit and preserves exact historical storage keys",()=>{
 const key="folio.room.pack.sds600-v2",draft=key+"/draft/pack-sds600-v2%2Flesson-0/q";
 const raw=JSON.stringify({notes:"previous workspace"}),answer=JSON.stringify("  exact answer\\n");
 const {run,records,writes}=catalogHarness({[key]:raw,[draft]:answer});
 assert.equal(run("restoreCatalog()"),true);
 run("activateLegacyArchive();activateLegacyArchive()");
 assert.equal(run("catalog.folders.length"),1);
 assert.equal(run("catalog.folders[0].id"),"sds600-study-materials");
 assert.equal(records.get(key),raw);
 assert.equal(records.get(draft),answer);
 assert.deepEqual(writes,["folio.library.v2","folio.library.v2"]);
 assert.match(run("renderLegacyArchive()"),/sds600-study-materials/);
 assert.doesNotMatch(run("renderSubjectFolders()"),/sds600-study-materials/);
});
test("archive activation failure rolls back only the proposed catalog entry",()=>{
 let blocked=false;
 const {run,records,writes}=catalogHarness({},k=>blocked&&k==="folio.library.v2");
 assert.equal(run("restoreCatalog()"),true);
 const before=records.get("folio.library.v2");
 blocked=true;
 assert.throws(()=>run("activateLegacyArchive()"),/Quota exceeded/);
 assert.equal(run("catalog.folders.length"),0);
 assert.equal(records.get("folio.library.v2"),before);
 assert.equal(writes.length,1);
});
test("existing legacy folders and documents remain unchanged and imported courses are discoverable",()=>{
 const raw=JSON.stringify({files:[{id:"d",name:"notes.txt",folder:"sds600-study-materials"}],folders:[{id:"sds600-study-materials",name:"Renamed archive"}],packs:[{id:"independent-sds",name:"SDS600 imported"}],unknown:42});
 const {run,records,writes}=catalogHarness({"folio.library.v2":raw});
 assert.equal(run("restoreCatalog()"),true);
 assert.equal(records.get("folio.library.v2"),raw);
 assert.equal(writes.length,0);
 assert.match(run("renderLegacyArchive()"),/Renamed archive/);
 assert.match(run("renderLegacyArchive()"),/1 documents/);
 assert.match(run("renderSubjectFolders()"),/independent-sds/);
});

 test("legacy room labels match archived practice modes",()=>{
  const run=load({},true);
  assert.equal(run("JSON.stringify(legacyArchiveLabels)"),run("JSON.stringify(SDS600Modes.labels)"));
  assert.equal(run("Object.isFrozen(legacyArchiveLabels)"),true);
});

test("legacy archive routing recognizes only bundled IDs",()=>{
  const run=load({},true);
  assert.equal(run('legacyPackId("sds600-training")'),true);
  assert.equal(run('legacyPackId("sds600-mode-math")'),true);
  assert.equal(run('legacyPackId("sds600-mode-unknown")'),false);
  assert.equal(run('legacyPackId("sds600-custom")'),false);
  assert.equal(run('legacyPack("sds600")===SDS600Pack'),true);
});

test("lazy archive retries a failed script without replaying completed scripts",async()=>{
 const requests=[];
 let fail=true,run;
 const document={addEventListener(){},querySelector(){return null;},baseURI:"https://example.test/exam-tutor/",
   createElement(){return {remove(){}};},
   head:{appendChild(script){
     const name=script.src.split("/").pop();
     requests.push(name);
     if(name==="sds600-memo.js"&&fail){fail=false;script.onerror();return;}
     run(readFileSync(new URL(name,base),"utf8"));
     script.onload();
   }}
 };
 run=load({document,URL},true,false);
 assert.equal(run("legacyReady()"),false);
 await assert.rejects(run("ensureLegacyArchive()"),/Could not load archive/);
 assert.equal(run("legacyStage"),1);
 await run("ensureLegacyArchive()");
 assert.equal(run("legacyReady()"),true);
 assert.deepEqual(requests,["sds600-v2.js","sds600-memo.js","sds600-memo.js","sds600-modes.js"]);
 await run("ensureLegacyArchive()");
 assert.equal(requests.length,4);
 assert.equal(run("legacyPack('sds600')===SDS600Pack"),true);
 assert.equal(run("legacyPack('sds600-v2')===SDS600Expanded"),true);
});

test("historical memorandum lookup is safe before archive initialization",()=>{
 const run=load({},true,false);
 assert.equal(run("bundledMemo({id:'pack-sds600-v2/lesson-0'},'unknown')"),null);
 assert.equal(run("legacyReady()"),false);
});

test("clearing a document preview invalidates pending reads and revokes its URL once",async()=>{
 const revoked=[],created=[],pending=[];
 const run=load({URL:{createObjectURL(blob){created.push(blob);return "blob:preview";},revokeObjectURL(url){revoked.push(url);}},
   Materials:{get(id){return new Promise(resolve=>pending.push({id,resolve}));}}},true);
 run("catalog={files:[{id:'a',name:'a.pdf',folder:'f'},{id:'b',name:'b.pdf',folder:'f'}],folders:[],packs:[]};room={kind:'folder',id:'f'};tab='documents';readerIndex=0");
 const first=run("loadReader(visibleFiles()[0])");
 run("readerIndex=1");
 const second=run("loadReader(visibleFiles()[1])");
 pending[1].resolve({id:"b",blob:{type:"application/pdf"},units:[]});
 await second;
 pending[0].resolve({id:"a",blob:{type:"application/pdf"},units:[]});
 await first;
 assert.equal(run("previewSource.id"),"b");
 assert.equal(created.length,1);
 run("clearPreview();clearPreview()");
 assert.deepEqual(revoked,["blob:preview"]);
 const third=run("loadReader(visibleFiles()[1])");
 run("tab='roadmap';clearPreview()");
 pending[2].resolve({id:"b",blob:{type:"application/pdf"},units:[]});
 await third;
 assert.equal(run("previewSource"),null);
 assert.equal(created.length,1);
});

test("submission committed after workspace replacement never publishes into the new visit",async()=>{
 let release,started;
 const ready=new Promise(resolve=>{started=resolve;});
 const committed=[];
 const run=recoveryHarness({attemptKeys:async()=>[],get:async()=>null,add:a=>new Promise(resolve=>{release=()=>{committed.push(a);resolve();};started();})});
 const submitting=run("submit()");
 await ready;
 run("sessionKey='other';state=fresh();attemptRows=[]");
 release();
 await submitting;
 assert.equal(committed.length,1);
 assert.equal(committed[0].scope,"room");
 assert.equal(committed[0].answers.q,"  original code\n");
 assert.equal(run("attemptRows.length"),0);
 assert.equal(run("graded.length"),0);
 assert.equal(run("state.selectedAttempt")==null,true);
});

// PR 47: concurrent writes and simultaneous error recovery.
test("a changed stored answer is not overwritten by a stale tab and the exact edit remains available",()=>{
 const records=new Map(),storage={getItem:k=>records.get(k)??null,setItem:(k,v)=>records.set(k,v)};
 const left=load({localStorage:storage}),right=load({localStorage:storage});
 for(const run of [left,right])run("sessionKey='room';var t={id:'t',questions:[{id:'q',type:'short',prompt:'Q',marks:1}]};restoreDraft(t)");
 const key=left("draftPrefix(t)+'q'");
 assert.equal(left("persistDraftValue(draftPrefix(t)+'q','first tab')"),true);
 assert.equal(right("persistDraftValue(draftPrefix(t)+'q','  second tab\\n')"),false);
 assert.equal(records.get(key),JSON.stringify("first tab"));
 right("state=fresh();restoreDraft(t)");
 assert.equal(right("state.answers.t.q"),"  second tab\n");
 assert.equal(right("hasDraftFailures()"),true);
 assert.equal(right("persistDraftValue(draftPrefix(t)+'q','  second tab\\n')"),false);
 assert.equal(records.get(key),JSON.stringify("first tab"));
});
test("guarded IndexedDB put reads and rejects a conflicting write before transaction completion",async()=>{
 const opens=[],transactions=[],writes=[];
 const context=vm.createContext({TextDecoder,indexedDB:{open(){const r={};opens.push(r);return r;}}});
 vm.runInContext(readFileSync(new URL("materials.js",base),"utf8"),context);
 const run=expr=>vm.runInContext(expr,context);
 const first=run("Materials.put({id:'grade/a',result:'candidate'},record=>{if(record?.result==='newer')throw Object.assign(Error('conflict'),{code:'GRADE_WRITE_CONFLICT'})})");
 opens[0].result={transaction(){const read={},tx={objectStore:()=>({get:()=>read,put:doc=>writes.push(doc)}),abort(){tx.onabort();}};transactions.push({read,tx});return tx;}};
 opens[0].onsuccess();await Promise.resolve();await Promise.resolve();
 transactions[0].read.result={id:"grade/a",result:"newer"};transactions[0].read.onsuccess();
 await assert.rejects(first,e=>e.code==="GRADE_WRITE_CONFLICT");assert.equal(writes.length,0);
 const retry=run("Materials.put({id:'grade/a',result:'candidate'},()=>{})");
 await Promise.resolve();await Promise.resolve();
 let settled=false;retry.then(()=>settled=true);transactions[1].read.onsuccess();await Promise.resolve();
 assert.equal(settled,false);assert.equal(writes.length,1);
 transactions[1].tx.oncomplete();await retry;
});
test("grade conflict guard preserves a newer durable result, including pending-to-marked changes",()=>{
 const run=load();run(`var a={id:'attempt/A/a',k:'lesson-0',time:1,test:{id:'t',title:'Test',questions:[{id:'q',type:'short',prompt:'Q',marks:2}]},answers:{q:'exact'}};
 var old={k:a.k,time:a.time,answers:a.answers,rows:[{key:'q',earned:null,feedback:'Pending',model:''}],earned:0,max:2,markedMax:0,strengths:[],weaknesses:[],priorities:[],worked:''};
 var updated={...old,rows:[{key:'q',earned:2,feedback:'Correct',model:''}],earned:2,markedMax:2};
 var record={id:'grade/'+a.id,result:updated};`);
 assert.throws(()=>run("guardGradeWrite(a,old,record)"),e=>e.code==="GRADE_WRITE_CONFLICT");
 assert.doesNotThrow(()=>run("guardGradeWrite(a,updated,record)"));
 assert.throws(()=>run("guardGradeWrite(a,undefined,record)"),e=>e.code==="GRADE_WRITE_CONFLICT");
 assert.equal(run("record.result.earned"),2);
});
test("simultaneous notices and errors do not hide one another or replace an existing retry",()=>{
 const node={textContent:""},timers=[];
 const run=load({document:{addEventListener(){},querySelector:s=>s==="#toast"?node:null},setTimeout:fn=>{timers.push(fn);return timers.length;},clearTimeout(){}});
 run("toast('first');toast('second');toast('third');toast('second')");
 assert.equal(node.textContent,"first · second · third");
 timers.at(-1)();assert.equal(node.textContent,"");
 run("retry=()=>42;appendProblem('first failure');appendProblem('second failure');appendProblem('first failure')");
 assert.equal(run("problem"),"first failure\nsecond failure");assert.equal(run("retry()"),42);
});

// PR 48: optimistic workspace and catalog conflict protection.
test("workspace conflicts preserve the newer record and detached unsaved metadata across rooms",()=>{
 const records=new Map(),storage={getItem:k=>records.get(k)??null,setItem:(k,v)=>records.set(k,v)};
 const left=load({localStorage:storage,navigator:{onLine:true}}),right=load({localStorage:storage,navigator:{onLine:true}});
 for(const run of [left,right])run("catalogChecked=true;sessionKey='room';observedWorkspaceBytes.set(sessionKey,null)");
 left("state.notes='first tab';save()");
 const committed=records.get("room");
 right("state.notes='  second tab';save()");
 assert.equal(records.get("room"),committed);
 assert.equal(right("failedWorkspaceWrites.get('room').notes"),"  second tab");
 assert.equal(right("workspaceWriteConflicts.has('room')"),true);
 right("sessionKey='other';state=fresh();observedWorkspaceBytes.set(sessionKey,null);save()");
 assert.equal(right("savedStatus().ok"),false);
 right("sessionKey='room';state={...fresh(),...structuredClone(failedWorkspaceWrites.get('room'))};save()");
 assert.equal(records.get("room"),committed);
 assert.equal(right("failedWorkspaceWrites.get('room').notes"),"  second tab");
});
test("a matching durable workspace can recover without discarding any other failed scope",()=>{
 const records=new Map(),storage={getItem:k=>records.get(k)??null,setItem:(k,v)=>records.set(k,v)};
 const run=load({localStorage:storage,navigator:{onLine:true}},true);
 run("catalogChecked=true;sessionKey='A';observedWorkspaceBytes.set('A',null);state.notes='mine'");
 records.set("A",JSON.stringify({notes:"another tab"}));
 run("save();failedWorkspaceWrites.set('B',{notes:'other failure'});failedDraftWrites.set('B/draft/t/q','  exact code')");
 const exported=JSON.parse(run("workspaceWriteBackup()"));
 assert.equal(exported.workspaces.A.notes,"mine");
 assert.equal(exported.workspaces.B.notes,"other failure");
 assert.equal(exported.unsavedAnswers["B/draft/t/q"],"  exact code");
 records.delete("A");run("save()");
 assert.equal(run("workspaceWriteConflicts.has('A')"),false);
 assert.equal(JSON.parse(records.get("A")).notes,"mine");
 assert.equal(run("savedStatus().ok"),false);
});
test("catalog conflict refuses stale replacement, exports candidate and only recovers validated newer bytes",()=>{
 const {run,records,writes}=catalogHarness();
 assert.equal(run("restoreCatalog()"),true);
 const newer=JSON.stringify({files:[],folders:[{id:"first",name:"First tab"}],packs:[],unknown:"preserve"});
 records.set("folio.library.v2",newer);
 run("catalog.folders.push({id:'second',name:'Second tab'})");
 assert.throws(()=>run("catalogSave()"),/Library changed/);
 assert.equal(records.get("folio.library.v2"),newer);
 assert.equal(JSON.parse(run("catalogWriteConflict.candidate")).folders[0].name,"Second tab");
 assert.throws(()=>run("catalogSave()"),/Library changed/);
 records.set("folio.library.v2","broken");
 assert.throws(()=>run("recoverCatalogConflict()"));
 assert.notEqual(run("catalogWriteConflict"),null);
 records.delete("folio.library.v2");
 assert.throws(()=>run("recoverCatalogConflict()"),/missing/);
 records.set("folio.library.v2",newer);
 assert.equal(run("recoverCatalogConflict()"),true);
 assert.equal(run("catalogWriteConflict"),null);
 assert.equal(run("catalog.unknown"),"preserve");
 run("catalog.folders.push({id:'second',name:'Second tab'});catalogSave()");
 assert.equal(JSON.parse(records.get("folio.library.v2")).folders.length,2);
 assert.equal(writes.length,2);
});
test("a catalog created by another tab during migration is not replaced by an empty library",()=>{
 let reads=0,writes=0;const newer=JSON.stringify({files:[],folders:[{id:"first",name:"First tab"}],packs:[]});
 const run=load({localStorage:{getItem(k){if(k!=="folio.library.v2")return null;return ++reads===1?null:newer;},setItem(){writes++;}}},true);
 assert.equal(run("restoreCatalog()"),true);
 assert.equal(run("catalog.folders[0].id"),"first");
 assert.equal(writes,0);
});

// PR 50: explicit scoped conflict recovery.
test("draft recovery validates every conflicting answer before publishing and preserves unrelated failures",()=>{
 const records=new Map(),storage={getItem:k=>records.get(k)??null,setItem:(k,v)=>records.set(k,v)};
 const run=load({localStorage:storage});
 run("sessionKey='room';var t={id:'t',questions:[{id:'a',type:'short',prompt:'A',marks:1},{id:'b',type:'single',prompt:'B',options:['X','Y'],marks:1}]};state.tests['lesson-0']=t;restoreDraft(t)");
 const prefix=run("draftPrefix(t)");
 records.set(prefix+"a",JSON.stringify("saved A"));records.set(prefix+"b",JSON.stringify("X"));
 run("persistDraftValue(draftPrefix(t)+'a','  my A');persistDraftValue(draftPrefix(t)+'b','Y');restoreDraft(t);failedDraftWrites.set('other/draft/t/q','other')");
 records.set(prefix+"b",JSON.stringify("invalid"));
 assert.throws(()=>run("reloadConflictingDraft(t)"),/Invalid answer/);
 assert.equal(run("state.answers.t.a"),"  my A");
 assert.equal(run("failedDraftWrites.size"),3);
 records.delete(prefix+"b");
 assert.throws(()=>run("reloadConflictingDraft(t)"),/missing/);
 assert.equal(run("state.answers.t.b"),"Y");
 records.set(prefix+"b",JSON.stringify("X"));
 assert.equal(run("reloadConflictingDraft(t)"),true);
 assert.equal(run("state.answers.t.a"),"saved A");
 assert.equal(run("state.answers.t.b"),"X");
 assert.equal(run("failedDraftWrites.size"),1);
 assert.equal(run("failedDraftWrites.get('other/draft/t/q')"),"other");
 assert.equal(run("draftWriteConflicts.size"),0);
 assert.equal(run("persistDraftValue(draftPrefix(t)+'a','edited after recovery')"),true);
 assert.equal(records.get(prefix+"a"),JSON.stringify("edited after recovery"));
});
test("workspace conflict recovery refuses missing, corrupt or unrelated records before changing memory",()=>{
 const {run,records,writes}=catalogHarness();
 run("sessionKey='A';state.notes='unsaved';failedWorkspaceWrites.set('A',{notes:'unsaved'});workspaceWriteConflicts.add('A')");
 assert.equal(run("readWorkspaceConflict('B')"),null);
 assert.throws(()=>run("readWorkspaceConflict('A')"),/missing/);
 records.set("A",'{"tests":null}');
 assert.throws(()=>run("readWorkspaceConflict('A')"),/invalid structure/);
 assert.equal(run("state.notes"),"unsaved");
 assert.equal(run("failedWorkspaceWrites.get('A').notes"),"unsaved");
 const raw=JSON.stringify({notes:"saved",unknown:"keep"});records.set("A",raw);
 assert.equal(run("readWorkspaceConflict('A').raw"),raw);
 assert.equal(run("readWorkspaceConflict('A').record.unknown"),"keep");
 assert.equal(run("workspaceWriteConflicts.has('A')"),true);
 assert.equal(writes.length,0);
});

// PR 51: unload warning is scoped to genuine in-memory write risks.
test("exit protection attaches once, survives unrelated saves and clears only after all unsaved work resolves",()=>{
 const listeners=new Map(),adds=[],removes=[];
 const run=load({window:{
   addEventListener(name,fn){adds.push(name);listeners.set(name,fn);},
   removeEventListener(name,fn){assert.equal(listeners.get(name),fn);removes.push(name);listeners.delete(name);}
 }});
 const dispatch=()=>{
   const event={prevented:false,returnValue:undefined,preventDefault(){this.prevented=true;}};
   listeners.get("beforeunload")?.(event);
   return event;
 };
 run("updateSaved();failedDraftReads.add('unreadable');updateSaved()");
 assert.equal(adds.length,0,"Read failure alone must not claim there is an unsaved edit");
 run("failedDraftWrites.set('A/draft/t/q','  exact answer');updateSaved();updateSaved()");
 assert.deepEqual(adds,["beforeunload"]);
 assert.equal(dispatch().prevented,true);
 assert.equal(dispatch().returnValue,true);
 run("failedWorkspaceWrites.set('B',{notes:'pending'});catalogWriteConflict={candidate:'{}'};failedDraftWrites.clear();updateSaved()");
 assert.equal(dispatch().prevented,true);
 run("failedWorkspaceWrites.clear();updateSaved()");
 assert.equal(dispatch().prevented,true);
 run("catalogWriteConflict=null;updateSaved()");
 assert.deepEqual(removes,["beforeunload"]);
 assert.equal(dispatch().prevented,false);
 run("savingAttempt=true;syncUnloadGuard()");
 assert.equal(dispatch().prevented,true);
 run("savingAttempt=false;syncUnloadGuard()");
 assert.equal(dispatch().prevented,false);
 assert.equal(adds.length,2);
 assert.equal(removes.length,2);
});
test("beforeunload handler rechecks ownership and never writes storage or changes exact failed answers",()=>{
 let writes=0;
 const run=load({localStorage:{setItem(){writes++}}});
 run("failedDraftWrites.set('room/draft/t/q','  exact code\\n')");
 assert.equal(run("var event={prevented:false,preventDefault(){this.prevented=true;}};protectUnsavedExit(event);event.prevented"),true);
 assert.equal(run("failedDraftWrites.get('room/draft/t/q')"),"  exact code\n");
 run("failedDraftWrites.clear()");
 assert.equal(run("event={prevented:false,preventDefault(){this.prevented=true;}};protectUnsavedExit(event);event.prevented"),false);
 assert.equal(writes,0);
});

// PR 52: failed submission insert ownership outlives a visit.
test("returning to a room retries its retained frozen ID instead of the edited draft",async()=>{
 let fail=true;const writes=[];
 const run=recoveryHarness({attemptKeys:async()=>[],get:async()=>null,add:async a=>{writes.push(structuredClone(a));if(fail)throw Error("aborted");}});
 await run("submit()");
 assert.equal(run("failedSubmissionWrites.size"),1);
 assert.equal(run("hasUncommittedLearnerWork()"),true);
 const original=JSON.parse(run("JSON.stringify(currentFailedSubmission())"));
 assert.equal(original.answers.q,"  original code\n");
 run("var firstVisit=state;sessionKey='other';state=fresh();retry=null");
 assert.equal(run("hasUncommittedLearnerWork()"),true);
 run("sessionKey='room';state=structuredClone(firstVisit);state.answers.t.q='edited after return';historyLoad=null");
 fail=false;await run("submit()");
 assert.equal(writes.length,2);
 assert.deepEqual(writes[0],writes[1]);
 assert.equal(run("graded[0].id"),original.id);
 assert.equal(run("state.answers.t.q"),"edited after return");
 assert.equal(run("failedSubmissionWrites.size"),0);
 assert.equal(run("hasUncommittedLearnerWork()"),false);
});
test("a different pending submission cannot silently consume a retained frozen candidate",async()=>{
 let pending=false;const writes=[];
 const existing={id:"attempt/room/other",scope:"room",k:"lesson-0",time:1,test:{id:"t",title:"Test",questions:[{id:"q",type:"programming",prompt:"Write code",marks:2}]},answers:{q:"other"}};
 const run=recoveryHarness({attemptKeys:async()=>pending?[existing.id]:[],get:async id=>id===existing.id?existing:null,add:async a=>{writes.push(a);throw Error("aborted");}});
 await run("submit()");
 const id=run("currentFailedSubmission().id");
 pending=true;run("historyLoad=null");
 await run("submit()");
 assert.match(run("problem"),/different submission is already pending/);
 assert.equal(writes.length,1);
 assert.equal(run("currentFailedSubmission().id"),id);
 assert.equal(run("graded.length"),0);
 assert.equal(run("discardFailedSubmission('unknown')"),false);
 assert.equal(run("discardFailedSubmission("+JSON.stringify(id)+")"),true);
 assert.equal(run("failedSubmissionWrites.size"),0);
 assert.equal(run("retry"),null);
 assert.equal(run("state.answers.t.q"),"  original code\n");
});

// PR 53: restore an exported frozen candidate without changing durable data.
test("frozen submission backup stages only the original assessment and preserves exact answers",async()=>{
 const records=new Map(),writes=[];
 const run=recoveryHarness({attemptKeys:async()=>[],get:async id=>records.get(id),add:async a=>{writes.push(a);records.set(a.id,structuredClone(a));}});
 run("state.view='test';var confirm=()=>true;var candidate={schema:'folio-attempt-v1',id:'attempt/room/backup',k:'lesson-0',time:1,scope:'room',test:unsignedTest(currentTest()),answers:{q:'  original backup\\n'}}");
 assert.equal(await run("restoreSubmissionBackup({text:async()=>JSON.stringify([candidate,{...candidate,scope:'other'}])})"),true);
 assert.equal(run("currentFailedSubmission().answers.q"),"  original backup\n");
 assert.equal(run("state.answers.t.q"),"  original code\n");
 assert.equal(writes.length,0);
 assert.equal(run("hasUncommittedLearnerWork()"),true);
 await run("submit()");
 assert.equal(writes.length,1);
 assert.equal(writes[0].id,"attempt/room/backup");
 assert.equal(writes[0].answers.q,"  original backup\n");
 assert.equal(run("failedSubmissionWrites.size"),0);
 // Reimporting the exact committed backup does not stage or mark it again.
 assert.equal(await run("restoreSubmissionBackup({text:async()=>JSON.stringify([candidate])})"),false);
 assert.equal(writes.length,1);
 assert.equal(run("graded.length"),1);
 assert.equal(run("failedSubmissionWrites.size"),0);
});
test("invalid, ambiguous and conflicting frozen backups fail before staging",async()=>{
 const records=new Map(),run=recoveryHarness({get:async id=>records.get(id)});
 run("state.view='test';var confirm=()=>true;var candidate={schema:'folio-attempt-v1',id:'attempt/room/backup',k:'lesson-0',time:1,scope:'room',test:unsignedTest(currentTest()),answers:{q:'exact'}}");
 for(const expr of ["[candidate,candidate]","[{...candidate,scope:'other'}]","[{...candidate,answers:{q:null}}]","[{...candidate,result:{earned:2}}]","[{...candidate,test:{...candidate.test,title:'Different'}}]"]){
  await assert.rejects(run("restoreSubmissionBackup({text:async()=>JSON.stringify("+expr+")})"));
  assert.equal(run("failedSubmissionWrites.size"),0);
 }
 records.set("attempt/room/backup",{id:"attempt/room/backup",answers:{q:"different"}});
 await assert.rejects(run("restoreSubmissionBackup({text:async()=>JSON.stringify([candidate])})"),/already owns this ID/);
 assert.equal(run("failedSubmissionWrites.size"),0);
 records.clear();
 assert.equal(await run("restoreSubmissionBackup({text:async()=>JSON.stringify([candidate])})"),true);
 await assert.rejects(run("restoreSubmissionBackup({text:async()=>JSON.stringify([{...candidate,id:'attempt/room/other'}])})"),/different unsaved frozen submission/);
 assert.equal(run("currentFailedSubmission().id"),"attempt/room/backup");
});
test("navigation during frozen backup read cannot stage data or surface a stale error",async()=>{
 let release;const run=recoveryHarness({get:async()=>new Promise(resolve=>{release=resolve;})});
 run("state.view='test';var confirm=()=>true;var candidate={schema:'folio-attempt-v1',id:'attempt/room/backup',k:'lesson-0',time:1,scope:'room',test:unsignedTest(currentTest()),answers:{q:'exact'}}");
 const pending=run("restoreSubmissionBackup({text:async()=>JSON.stringify([candidate])})");
 await Promise.resolve();await Promise.resolve();
 assert.equal(typeof release,"function");
 run("sessionKey='other';state=fresh()");
 release(undefined);
 assert.equal(await pending,false);
 assert.equal(run("failedSubmissionWrites.size"),0);
});

 // PR 54: lossless offline archive encoding; old JSON payloads still decode.
test("embedded gzip archive round trips exact Unicode, whitespace and script source",async()=>{
 const {gzipSync}=await import("node:zlib");
 const source="\uFEFF// Archive\nconst text = 'α <tag>  exact';\n";
 const encoded=gzipSync(Buffer.from(source,"utf8")).toString("base64");
 const run=load({atob,Blob,Response,DecompressionStream,TextDecoder,Uint8Array},true);
 const embedded=(data,encoding)=>"({getAttribute:()=>"+JSON.stringify(encoding)+",textContent:"+JSON.stringify(data)+"})";
 assert.equal(await run("decodeEmbeddedArchive("+embedded(encoded,"gzip-base64")+")"),source);
 assert.equal(await run("decodeEmbeddedArchive("+embedded(JSON.stringify(source),null)+")"),source);
 await assert.rejects(run("decodeEmbeddedArchive("+embedded(encoded,"unknown")+")"),/Unknown embedded archive encoding/);
 await assert.rejects(run("decodeEmbeddedArchive("+embedded("bm90IGd6aXA=","gzip-base64")+")"));
});
test("unsupported offline decompression fails explicitly without executing archive source",async()=>{
 const run=load({},true);
 await assert.rejects(run("decodeEmbeddedArchive({getAttribute:()=> 'gzip-base64',textContent:'abc'})"),/browser cannot unpack/);
 assert.equal(run("legacyStage"),0);
});

 // PR 57: deferred document work cannot escape its owner or overwrite a newer cache.
function sourceHarness(materials){
 const run=load({Materials:materials,File:class {},location:{hash:"#subject"}},true);
 run("sessionKey='room';state=fresh();state.files=[{id:'source',name:'Source.pdf',role:'Guide'}];progress=()=>{}");
 return run;
}
test("source extraction rejects stale reads and stops subsequent AI transcription",async()=>{
 let release,reads=0,writes=0;
 const run=sourceHarness({
   get:async()=>new Promise(resolve=>{release=resolve;}),
   read:async()=>{reads++;return [{ref:"Page 1",text:"text"}];},
   put:async()=>{writes++;}
 });
 const pending=run("readableSource(state.files[0])");
 run("location.hash='#other'");
 release({id:"source",blob:{size:2,type:"application/pdf"},units:[]});
 await assert.rejects(pending,/original document request/);
 assert.equal(reads,0);
 run("location.hash='#subject';var request=sourceRequest()");
 run("var aiCalls=0;ask=async()=>{aiCalls++;location.hash='#else';return {text:'page'}}");
 await assert.rejects(run("request.ask('transcribe',{})"),/original document request/);
 await assert.rejects(run("request.ask('transcribe',{})"),/original document request/);
 assert.equal(run("aiCalls"),1);
 assert.equal(writes,0);
});
test("document extraction cache guard refuses missing or newer source without publishing preview",async()=>{
 const old={id:"source",blob:{size:2,type:"application/pdf"},units:[]};
 let current={...old,units:[{ref:"Page 1",text:"Newer text"}]},writes=0;
 const run=sourceHarness({
   get:async()=>structuredClone(old),
   read:async()=>[{ref:"Page 1",text:"Stale text"}],
   put:async(record,guard)=>{guard(current);writes++;current=record;}
 });
 run("previewSource={id:'source',units:[]}");
 await assert.rejects(run("readableSource(state.files[0])"),/source changed/);
 assert.equal(writes,0);
 assert.equal(run("previewSource.units.length"),0);
 current=null;
 await assert.rejects(run("readableSource(state.files[0])"),/source changed/);
 assert.equal(writes,0);
 current=structuredClone(old);
 await run("readableSource(state.files[0])");
 assert.equal(writes,1);
 assert.equal(run("previewSource.units[0].text"),"Stale text");
});
test("digest processing stops at the first superseded response without caching partial notes",async()=>{
 let writes=0;
 const run=sourceHarness({
  get:async()=>({id:"source",units:[{ref:"Page 1",text:"x".repeat(50000)}]}),
  put:async()=>{writes++;}
 });
 run("var aiCalls=0;ask=async()=>{aiCalls++;location.hash='#other';return {text:'digest'}}");
 await assert.rejects(run("sourceBundle()"),/original document request/);
 assert.equal(run("aiCalls"),1);
 assert.equal(writes,0);
});

// PR 58: final AI responses and index publication retain original request ownership.
function finalRequestHarness(materials){
 const run=sourceHarness(materials);
 run("render=()=>{};save=()=>{};syncLocation=()=>{};change=()=>{};room={kind:'folder',id:'subject',name:'Subject'};state.notes='Original pointers';state.preferences=['Original preference'];sourceBundle=async()=> 'Original sources';var window={confirm:()=>true}");
 return run;
}
test("roadmap generation refuses stale AI results and preserves old course progress",async()=>{
 let writes=0;
 const run=finalRequestHarness({add:async()=>{writes++;}});
 run("state.plan={id:'old',lessons:[{}]};state.submitted=['lesson-0'];state.answers.old={q:'exact answer'};var finish;ask=()=>new Promise(resolve=>finish=resolve)");
 const pending=run("createPlan(false)");
 await Promise.resolve();await Promise.resolve();
 run("location.hash='#other';finish({subject:'New',lessons:[{title:'One',topics:[],refs:[]}]})");
 await pending;
 assert.equal(writes,0);
 assert.equal(run("state.plan.id"),"old");
 assert.equal(run("state.submitted[0]"),"lesson-0");
 assert.equal(run("state.answers.old.q"),"exact answer");
 assert.equal(run("retry"),null);
 assert.equal(run("problem"),"");
});
test("roadmap index commit cannot publish after original inputs or visit change",async()=>{
 let release;const writes=[];
 const run=finalRequestHarness({add:async index=>{writes.push(index);await new Promise(resolve=>{release=resolve;});}});
 run("state.plan={id:'old',lessons:[{}]};state.results={'lesson-0':{earned:2}};ask=async()=>({subject:'New',lessons:[{title:'One',topics:[],refs:[]}]})");
 const pending=run("createPlan(false)");
 for(let i=0;i<12&&!release;i++)await Promise.resolve();
 assert.equal(typeof release,"function");
 run("state.notes='New pointers'");
 release();await pending;
 assert.equal(writes.length,1);
 assert.equal(writes[0].digest,"Original sources");
 assert.equal(run("state.plan.id"),"old");
 assert.equal(run("state.results['lesson-0'].earned"),2);
 assert.equal(run("state.notes"),"New pointers");
 assert.equal(run("retry"),null);
});
test("chat response preserves a changed draft and same-scope retry never duplicates the original message",async()=>{
 const run=finalRequestHarness({});
 run("state.chatDraft='Original question';var finish;ask=()=>new Promise(resolve=>finish=resolve)");
 const pending=run("sendChat()");
 await Promise.resolve();await Promise.resolve();
 run("state.chatDraft='New question';finish({answer:'Old reply'})");
 await pending;
 assert.equal(run("state.chatDraft"),"New question");
 assert.equal(run("state.chats.length"),1);
 assert.equal(run("state.chats[0].text"),"Original question");
 assert.equal(run("retry"),null);
 run("ask=async()=>{throw Error('Temporary failure')}");
 await run("sendChat()");
 assert.match(run("problem"),/Temporary failure/);
 assert.equal(run("state.chats.length"),2);
 run("ask=async()=>({answer:'New reply'})");
 await run("retry()");
 assert.equal(run("state.chats.length"),3);
 assert.equal(run("state.chats[2].text"),"New reply");
 assert.equal(run("state.chatDraft"),"");
});

 // PR 59: upload queues survive navigation and preserve completed files.
test("upload navigation pauses the original batch before another insert and allows explicit retry",async()=>{
 const {run,records,events}=uploadHarness();
 run("var location={hash:'#subject'};var realRegister=registerUpload;registerUpload=async(item,owner)=>{await realRegister(item,owner);if(item.file.name==='one.txt')location.hash='#other'}");
 await run("addFiles(files,'subject')");
 assert.equal(run("pendingUpload.queue.length"),1);
 assert.equal(run("pendingUpload.queue[0].file.name"),"two.txt");
 assert.equal(run("hasUncommittedLearnerWork()"),true);
 assert.equal(run("catalog.files.length"),2);
 assert.equal(records.size,2);
 assert.equal(run("retry"),null);
 const firstId=run("catalog.files[1].id"),secondId=run("pendingUpload.queue[0].meta.id");
 await run("addFiles([{name:'third.txt',size:5}],'subject')");
 assert.equal(run("pendingUpload.queue[0].meta.id"),secondId);
 run("state=fresh();sessionKey='other';registerUpload=realRegister");
 await run("resumeUploads()");
 assert.equal(run("pendingUpload"),null);
 assert.equal(run("catalog.files[1].id"),firstId);
 assert.equal(run("catalog.files[2].id"),secondId);
 assert.equal(records.size,3);
 assert.equal(events.filter(e=>e[0]==="add").length,2);
 assert.equal(run("hasUncommittedLearnerWork()"),false);
});
test("navigation after upload insert retains original stored blob and retries without a duplicate write",async()=>{
 const {run,records,events}=uploadHarness();
 run("var location={hash:'#subject'};var realAdd=Materials.add;Materials.add=async record=>{await realAdd(record);location.hash='#other'}");
 await run("addFiles([files[0]],'subject')");
 const id=run("pendingUpload.queue[0].meta.id");
 assert.equal(run("pendingUpload.queue[0].stored"),true);
 assert.equal(run("catalog.files.length"),1);
 assert.equal(records.has(id),true);
 assert.equal(events.filter(e=>e[0]==="remove").length,0);
 run("Materials.add=realAdd;state=fresh();sessionKey='other'");
 await run("resumeUploads()");
 assert.equal(run("pendingUpload"),null);
 assert.equal(run("catalog.files[1].id"),id);
 assert.equal(events.filter(e=>e[0]==="add").length,1);
});
test("explicit discard releases only the upload queue and leaves durable sources untouched",async()=>{
 const {run,records,failures}=uploadHarness();
 failures.catalog=true;failures.remove=true;
 await run("addFiles([files[0]],'subject')");
 const id=run("pendingUpload.queue[0].meta.id");
 assert.equal(records.has(id),true);
 assert.equal(run("hasUncommittedLearnerWork()"),true);
 assert.equal(run("discardUploads()"),true);
 assert.equal(run("pendingUpload"),null);
 assert.equal(run("retry"),null);
 assert.equal(records.has(id),true);
 assert.equal(records.get("existing").blob,"keep me");
 assert.equal(run("hasUncommittedLearnerWork()"),false);
});

 // PR 61: route/input changes supersede both foreground generation and prefetch.
test("hash navigation rejects late lesson content before cache publication",async()=>{
 const run=selectionHarness();
 run("var location={hash:'#teach'};var resolveLesson;ask=()=>new Promise(resolve=>resolveLesson=resolve);var pendingLoad=ensureLesson(1)");
 await Promise.resolve();await Promise.resolve();await Promise.resolve();
 run("location.hash='#library';resolveLesson({sections:[{title:'Stale',text:'Old'}]})");
 await assert.rejects(run("pendingLoad"),/original course or lesson selection/);
 assert.equal(run("state.lessons['lesson-1']"),undefined);
});
test("a new route can prepare the same lesson without joining an obsolete prefetch",async()=>{
 const run=selectionHarness();
 run("var location={hash:'#results'},resolvers=[];ask=()=>new Promise(resolve=>resolvers.push(resolve));var older=ensureLesson(1)");
 await Promise.resolve();await Promise.resolve();await Promise.resolve();
 run("location.hash='#teach';var newer=ensureLesson(1)");
 await Promise.resolve();await Promise.resolve();await Promise.resolve();
 assert.equal(run("resolvers.length"),2);
 run("resolvers[0]({sections:[{title:'Old',text:'Stale'}]})");
 await assert.rejects(run("older"),/original course or lesson selection/);
 assert.equal(run("state.lessons['lesson-1']"),undefined);
 run("resolvers[1]({sections:[{title:'New',text:'Current'}]})");
 await run("newer");
 assert.equal(run("state.lessons['lesson-1'].sections[0].text"),"Current");
});
test("changed preferences supersede assessment generation without replacing drafts or exposing stale retry",async()=>{
 const run=selectionHarness();
 run("state.preferences=['Original'];state.answers['course/lesson-0']={q:'exact answer'};var finish;ask=()=>new Promise(resolve=>finish=resolve)");
 const pending=run("startAssessment(0)");
 await Promise.resolve();await Promise.resolve();await Promise.resolve();
 run("state.preferences=['Changed'];finish({questions:[{prompt:'Choose',type:'single',marks:1,options:['A','B','C','D'],correct:'A',model:'Reason'}]})");
 await pending;
 assert.equal(run("state.tests['lesson-0']"),undefined);
 assert.equal(run("state.answers['course/lesson-0'].q"),"exact answer");
 assert.equal(run("state.view"),"lesson");
 assert.equal(run("retry"),null);
 assert.equal(run("problem"),"");
});

 // PR 62: history-preflight failures retain the exact frozen candidate.
test("failed history read retains frozen answers and ID across room replacement",async()=>{
 let fail=true;const writes=[];
 const run=recoveryHarness({attemptKeys:async()=>{if(fail)throw Error("History unavailable");return [];},get:async()=>null,add:async a=>writes.push(structuredClone(a))});
 await run("submit()");
 assert.equal(writes.length,0);
 assert.equal(run("failedSubmissionWrites.size"),1);
 const candidate=JSON.parse(run("JSON.stringify(currentFailedSubmission())"));
 assert.equal(candidate.answers.q,"  original code\n");
 assert.equal(run("hasUncommittedLearnerWork()"),true);
 run("var previousVisit=state;state=fresh();sessionKey='elsewhere';retry=null");
 assert.equal(run("failedSubmissionWrites.size"),1);
 run("state=structuredClone(previousVisit);sessionKey='room';state.answers.t.q='changed draft';historyLoad=null");
 fail=false;
 await run("submit()");
 assert.deepEqual(writes,[candidate]);
 assert.equal(run("state.answers.t.q"),"changed draft");
 assert.equal(run("failedSubmissionWrites.size"),0);
});
test("recovered earlier pending attempt is graded without consuming the preflight candidate",async()=>{
 const earlier={id:"attempt/room/earlier",scope:"room",k:"lesson-0",time:1,test:{id:"t",title:"Test",questions:[{id:"q",type:"programming",prompt:"Write code",marks:2}]},answers:{q:"earlier answers"}};
 let fail=true;const writes=[];
 const run=recoveryHarness({attemptKeys:async()=>{if(fail)throw Error("History unavailable");return [earlier.id];},get:async id=>id===earlier.id?earlier:null,add:async a=>writes.push(a)});
 run("toast=()=>{}");
 await run("submit()");
 const candidate=JSON.parse(run("JSON.stringify(currentFailedSubmission())"));
 fail=false;await run("retry()");
 assert.equal(writes.length,0);
 assert.equal(run("graded[0].id"),earlier.id);
 assert.equal(run("graded[0].answers.q"),earlier.answers.q);
 assert.deepEqual(JSON.parse(run("JSON.stringify(currentFailedSubmission())")),candidate);
 assert.equal(run("discardFailedSubmission("+JSON.stringify(candidate.id)+")"),true);
 assert.equal(run("failedSubmissionWrites.size"),0);
});
test("pending snapshot read rejection retains the preflight candidate without inserting",async()=>{
 const earlier={id:"attempt/room/earlier",scope:"room",k:"lesson-0",time:1,test:{id:"t",title:"Test",questions:[{id:"q",type:"programming",prompt:"Write code",marks:2}]},answers:{q:"earlier"}};
 let reads=0;const writes=[];
 const run=recoveryHarness({attemptKeys:async()=>[earlier.id],get:async id=>{if(id!==earlier.id)return null;if(++reads===2)throw Error("Pending read failed");return earlier;},add:async a=>writes.push(a)});
 await run("submit()");
 assert.equal(writes.length,0);
 assert.equal(run("graded.length"),0);
 assert.equal(run("currentFailedSubmission().answers.q"),"  original code\n");
 assert.equal(run("hasUncommittedLearnerWork()"),true);
});

 // PR 63: immutable grade publication is independent of presentation ownership.
function gradingNavigationHarness(materials){
 const run=load({Materials:materials,location:{hash:"#assessment"},localStorage:{getItem(){return null;},setItem(){}}});
 run(`sessionKey='room';state=fresh();state.plan={id:'course',offline:true,lessons:[{},{}]};
 state.view='test';state.current=0;state.selectedAttempt='other';
 var t={id:'t',title:'Test',questions:[{id:'q',type:'programming',prompt:'Code',marks:2}]};
 state.tests['lesson-0']=t;
 var attempt={id:'attempt/room/one',scope:'room',k:'lesson-0',time:1,test:unsignedTest(t),answers:{q:'exact'}};
 var insights={strengths:[],weaknesses:[],priorities:[],worked:''};
 var rows=[{key:'q',earned:2,feedback:'Marked',model:'Code'}];
 var changes=[],prefetch=0;change=v=>changes.push(v);save=()=>{};message=()=>{};render=()=>{};
 ensureLesson=async()=>{prefetch++};`);
 return run;
}
test("grade commit after route change preserves history without redirect or prefetch",async()=>{
 let release;const writes=[];
 const run=gradingNavigationHarness({put:async record=>{writes.push(record);await new Promise(resolve=>{release=resolve;});}});
 run("state.plan.offline=false;var pendingGrade=finishGrade(attempt,rows,insights)");
 run("location.hash='#library'");
 release();await run("pendingGrade");
 assert.equal(writes[0].id,"grade/attempt/room/one");
 assert.equal(run("attemptRows[0].result.earned"),2);
 assert.equal(run("state.results['lesson-0'].earned"),2);
 assert.equal(run("state.selectedAttempt"),"other");
 assert.equal(run("changes.length"),0);
 assert.equal(run("prefetch"),0);
 assert.equal(run("location.hash"),"#library");
});
test("late grade cannot replace a different selected attempt in the same route",async()=>{
 let release;
 const run=gradingNavigationHarness({put:async()=>new Promise(resolve=>{release=resolve;})});
 const pending=run("finishGrade(attempt,rows,insights)");
 run("state.selectedAttempt='new selection'");
 release();await pending;
 assert.equal(run("state.selectedAttempt"),"new selection");
 assert.equal(run("attemptRows[0].result.earned"),2);
 assert.equal(run("changes.length"),0);
});
test("submission saved during route navigation stays pending without starting marking",async()=>{
 let release;const records=[];
 const run=recoveryHarness({attemptKeys:async()=>[],get:async()=>null,add:async record=>{records.push(record);await new Promise(resolve=>{release=resolve;});}});
 run("var location={hash:'#assessment'}");
 const pending=run("submit()");
 for(let i=0;i<20&&!release;i++)await Promise.resolve();
 assert.equal(typeof release,"function");
 run("location.hash='#library'");
 release();await pending;
 assert.equal(records.length,1);
 assert.equal(run("pendingFor(state,'lesson-0','t')"),records[0].id);
 assert.equal(run("graded.length"),0);
 assert.equal(run("failedSubmissionWrites.size"),0);
 assert.equal(run("location.hash"),"#library");
});

 // PR 65: free-form bridge errors are never shown or persisted.
test("bridge failure codes use fixed messages and reject unknown diagnostic content",async()=>{
 const run=load({window:{parent:{requestFolioTutor:async()=>({ok:false,code:"AI_TIMEOUT",error:"PRIVATE source and credentials"})}}});
 await assert.rejects(run("ask('chat',{})"),e=>e.code==="AI_TIMEOUT" && e.message==="The tutor request timed out. Retry the current step.");
 run("window.parent.requestFolioTutor=async()=>({ok:false,code:'AI_PRIVATE_IDENTIFIER',error:'PRIVATE learner answer'})");
 await assert.rejects(run("ask('chat',{})"),e=>e.code==="AI_SERVICE_UNAVAILABLE" && !e.message.includes("PRIVATE"));
 run("window.parent.requestFolioTutor=async()=>({ok:'true',content:JSON.stringify({answer:'unverified'})})");
 await assert.rejects(run("ask('chat',{})"),e=>e.code==="AI_SERVICE_UNAVAILABLE");
});
test("bridge cooldown diagnostics only accept matching bounded live metadata",()=>{
 const run=load();
 run("var now=Date.now();var block={code:'AI_RATE_LIMIT',until:now+30000}");
 assert.match(run("bridgeFailure({code:'AI_RATE_LIMIT',gatewayCooldown:block}).message"),/retry in 30 seconds/);
 for(const expr of ["{...block,until:now+3600000}","{...block,until:now-1000}","{...block,code:'AI_CREDITS_EXHAUSTED'}","{...block,until:'future'}"]){
   assert.doesNotMatch(run("bridgeFailure({code:'AI_RATE_LIMIT',gatewayCooldown:"+expr+"}).message"),/Gateway cooldown/);
 }
 assert.doesNotMatch(run("bridgeFailure({code:'AI_TIMEOUT',gatewayCooldown:block}).message"),/Gateway cooldown/);
});
test("initial marking retains local marks without persisting raw bridge diagnostics",async()=>{
 const run=markingHarness();
 run("var window={parent:{requestFolioTutor:async()=>({ok:false,code:'AI_NETWORK_FAILED',error:'PRIVATE frozen answer and server token'})}};ask=originalBridgeAsk");
 await run("gradeAttempt(attempt)");
 assert.equal(run("JSON.stringify(writes[0].rows.map(r=>r.earned))"),"[2,null,0]");
 assert.match(run("writes[0].insights.priorities[0]"),/connection was interrupted/);
 assert.doesNotMatch(run("JSON.stringify(writes[0])"),/PRIVATE/);
});

 // PR 66: pack import recovery survives a replaced visit.
test("pack import pauses after a committed blob and retries its original identity",async()=>{
 const {run,records,events}=packImportHarness();
 run("var originalAdd=Materials.add;Materials.add=async record=>{await originalAdd(record);location.hash='#elsewhere'}");
 await run("importPack(item.file)");
 const id=run("pendingPackImport.id");
 assert.equal(run("pendingPackImport.stored"),true);
 assert.equal(run("catalog.packs.length"),1);
 assert.equal(run("hasUncommittedLearnerWork()"),true);
 assert.equal(records.has("pack/"+id),true);
 assert.equal(run("retry"),null);
 run("Materials.add=originalAdd;state=fresh();sessionKey='other';catalog=structuredClone(catalog)");
 await run("resumePackImport()");
 assert.equal(run("pendingPackImport"),null);
 assert.equal(run("catalog.packs[1].id"),id);
 assert.equal(events.filter(e=>e[0]==="add").length,1);
 assert.equal(new URLSearchParams(run("location.hash")).get("id"),id);
 assert.equal(run("hasUncommittedLearnerWork()"),false);
});
test("pack retry refuses mismatching stored content after catalog reload",async()=>{
 const {run,records,events}=packImportHarness();
 run("var originalAdd=Materials.add;Materials.add=async record=>{await originalAdd(record);location.hash='#elsewhere'}");
 await run("importPack(item.file)");
 const key="pack/"+run("pendingPackImport.id");
 const changed={id:key,pack:{...exampleImportedPack(),subject:"Different content"}};
 records.set(key,changed);
 run("Materials.add=originalAdd;catalog=structuredClone(catalog)");
 await run("resumePackImport()");
 assert.match(run("problem"),/could not be verified/);
 assert.equal(run("catalog.packs.length"),1);
 assert.equal(records.get(key),changed);
 assert.equal(events.filter(e=>e[0]==="remove").length,0);
 assert.equal(run("discardPackImport()"),true);
 assert.equal(records.get(key),changed);
 assert.equal(run("pendingPackImport"),null);
});
test("pack file read navigation pauses before insert and prevents replacing the retained file",async()=>{
 const {run,records,events}=packImportHarness();
 run("item.file.text=async()=>{location.hash='#elsewhere';return raw}");
 await run("importPack(item.file)");
 const id=run("pendingPackImport.id");
 assert.equal(records.size,1);
 assert.equal(events.length,0);
 assert.equal(run("pendingPackImport.stored"),false);
 await run("importPack({text:async()=>raw})");
 assert.equal(run("pendingPackImport.id"),id);
 assert.equal(run("discardPackImport()"),true);
 assert.equal(run("hasUncommittedLearnerWork()"),false);
 assert.equal(records.size,1);
});

 // PR 68: catalog conflicts cannot authorize destructive import rollback.
test("document rollback protects a source registered in a newer durable catalog",async()=>{
 const {run,records,events}=uploadHarness();
 const id=run("queue[0].meta.id");
 run(`var baseline=JSON.stringify(catalog),durable=baseline;
 observedCatalogBytes=baseline;localStorage.getItem=()=>durable;
 var originalAdd=Materials.add;Materials.add=async record=>{
   await originalAdd(record);
   var newer=JSON.parse(baseline);newer.files.push({...queue[0].meta});
   newer.folders.push({id:'concurrent',name:'Concurrent subject'});durable=JSON.stringify(newer);
 };`);
 await assert.rejects(run("registerUpload(queue[0],catalog)"),/Could not register/);
 assert.equal(run("catalogWriteConflict!==null"),true);
 assert.equal(run("queue[0].stored"),true);
 assert.equal(records.has(id),true);
 assert.equal(events.some(e=>e[0]==="remove"),false);
 assert.equal(run("JSON.parse(durable).files.some(f=>f.id===queue[0].meta.id)"),true);
});
test("pack rollback retains stored pack when the catalog changed in another tab",async()=>{
 const {run,records,events}=packImportHarness();
 run(`var baseline=JSON.stringify(catalog),durable=baseline;
 observedCatalogBytes=baseline;localStorage.getItem=()=>durable;
 var originalAdd=Materials.add;Materials.add=async record=>{
   await originalAdd(record);
   var newer=JSON.parse(baseline);newer.packs.push({id:item.id,name:item.pack.subject});
   newer.folders.push({id:'concurrent',name:'Concurrent subject'});durable=JSON.stringify(newer);
 };`);
 await assert.rejects(run("registerPackImport(item,catalog)"),/Could not register/);
 assert.equal(run("item.stored"),true);
 assert.equal(records.has("pack/new"),true);
 assert.equal(events.some(e=>e[0]==="remove"),false);
 assert.equal(run("JSON.parse(durable).packs[1].id"),"new");
});
test("rollback guard fails closed on unreadable, missing or changed durable catalog",()=>{
 const {run}=uploadHarness();
 run("var baseline=JSON.stringify(catalog),durable=baseline;observedCatalogBytes=baseline;localStorage.getItem=()=>durable");
 assert.equal(run("canRollbackImport(catalog,'document',queue[0].meta.id)"),true);
 for(const expr of ["null","'malformed'","JSON.stringify({...catalog,files:[]})"]){
   run("durable="+expr);
   assert.equal(run("canRollbackImport(catalog,'document',queue[0].meta.id)"),false);
   assert.throws(()=>run("guardImportRollback(catalog,'document',queue[0].meta.id)"),/stored original is protected/);
 }
 run("localStorage.getItem=()=>{throw Error('unavailable')}");
 assert.equal(run("canRollbackImport(catalog,'document',queue[0].meta.id)"),false);
});

 // PR 69: uncertain insert acknowledgement recovers exact original content.
test("document acknowledgement failure retries the same verified bytes without another insert",async()=>{
 const {run,records,events,failures}=uploadHarness();
 run(`var originalAdd=Materials.add;Materials.add=async record=>{
   await originalAdd(record);throw Error("Acknowledgement lost");
 };`);
 // Real Blob methods, including bounded slice comparison.
 const blob=new Blob(["  original α\n"],{type:"text/plain"});
 // Use the harness's existing file metadata but real byte operations.
 run("var setOriginalFile=file=>{queue[0].file=file;queue[0].meta.size=file.size}");
 Object.defineProperty(blob,"name",{value:"one.txt"});
 run("setOriginalFile")(blob);
 const id=run("queue[0].meta.id");
 await assert.rejects(run("registerUpload(queue[0],catalog)"),/Acknowledgement lost/);
 assert.equal(run("queue[0].insertUnverified"),true);
 assert.equal(run("catalog.files.length"),1);
 assert.equal(records.has(id),true);
 run("Materials.add=originalAdd");
 failures.catalog=true;
 await assert.rejects(run("registerUpload(queue[0],catalog)"),/Could not register/);
 assert.equal(run("queue[0].stored"),true);
 assert.equal(records.has(id),true);
 assert.equal(events.some(e=>e[0]==="remove"),false);
 failures.catalog=false;
 await run("registerUpload(queue[0],catalog)");
 assert.equal(run("catalog.files[1].id"),id);
 assert.equal(events.filter(e=>e[0]==="add").length,1);
 assert.equal(await records.get(id).blob.text(),"  original α\n");
});
test("pack acknowledgement failure recovers identical stored pack on retry",async()=>{
 const {run,records,events,failures}=packImportHarness();
 run("var originalAdd=Materials.add;Materials.add=async record=>{await originalAdd(record);throw Error('Acknowledgement lost')}");
 await assert.rejects(run("registerPackImport(item,catalog)"),/Acknowledgement lost/);
 const retained=records.get("pack/new");
 assert.equal(run("item.insertUnverified"),true);
 run("Materials.add=originalAdd");
 failures.catalog=true;
 await assert.rejects(run("registerPackImport(item,catalog)"),/Could not register/);
 assert.equal(records.get("pack/new"),retained);
 failures.catalog=false;
 await run("registerPackImport(item,catalog)");
 assert.equal(run("catalog.packs[1].id"),"new");
 assert.deepEqual(events,[["add","pack/new"]]);
});
test("uncertain upload refuses equal-size different bytes even with identical extracted units",async()=>{
 const {run,records,events}=uploadHarness();
 const original=new Blob(["abc"],{type:"text/plain"}),different=new Blob(["xyz"],{type:"text/plain"});
 Object.defineProperty(original,"name",{value:"one.txt"});
 run("var setOriginalFile=file=>{queue[0].file=file;queue[0].meta.size=file.size}");
 run("setOriginalFile")(original);
 run("var originalAdd=Materials.add;Materials.add=async record=>{await originalAdd(record);throw Error('Acknowledgement lost')}");
 await assert.rejects(run("registerUpload(queue[0],catalog)"),/Acknowledgement lost/);
 const id=run("queue[0].meta.id");
 records.set(id,{...records.get(id),blob:different});
 await assert.rejects(run("registerUpload(queue[0],catalog)"),/could not be verified/);
 assert.equal(run("catalog.files.length"),1);
 assert.equal(await records.get(id).blob.text(),"xyz");
 assert.deepEqual(events.filter(e=>e[0]==="add"||e[0]==="remove"),[["add",id]]);
});

 // PR 70: safe exports remain available even when restoration is blocked.
test("recovery panel exposes only backup actions when catalog, workspace or pack restoration is blocked",()=>{
 const {run}=catalogHarness();
 run(`failedWorkspaceWrites.set('room',{notes:'exact metadata'});
 failedDraftWrites.set('room/draft/t/q','  exact answer');
 failedSubmissionWrites.set('test',{id:'attempt/room/original',scope:'room',test:{title:'Original'},answers:{q:'exact'}});
 pendingUpload={destination:'Subject',folder:'subject',queue:[{file:{name:'source.txt'},meta:{id:'source',name:'source.txt'}}]};
 pendingPackImport={file:{name:'original.json'}};
 catalogWriteConflict={candidate:'{}'};
 var modes=[
   ()=>{catalogRestoreError={raw:'broken'};},
   ()=>{catalogRestoreError=null;sessionKey='room';workspaceRestoreError={key:'room',raw:'broken'};},
   ()=>{workspaceRestoreError=null;pack=null;packLoad={workspace:state,scope:sessionKey,error:'missing'};}
 ];`);
 for(let i=0;i<3;i++){
  run("modes["+i+"]()");
  assert.equal(run("writeRecoveryReadOnly()"),true);
  const html=run("writeRecoveryPanel()");
  for(const action of ["export-unsaved-workspaces","export-unsaved-submissions","download-queued-upload","download-pack-import","export-catalog-conflict"])
   assert.ok(html.includes('data-library="'+action+'"'),action);
  for(const action of ["retry-workspace-write","retry-frozen-submission","discard-frozen-submission","retry-uploads","discard-uploads","retry-pack-import","discard-pack-import","recover-catalog-conflict"])
   assert.ok(!html.includes('data-library="'+action+'"'),action);
 }
});
test("all pending recovery exports bypass restore gates without mutating records",async()=>{
 const {run,writes}=catalogHarness();
 run(`var exports=[];download=(name,data,type)=>exports.push({name,data,type});
 failedWorkspaceWrites.set('room',{notes:'exact metadata'});
 failedDraftWrites.set('room/draft/t/q','  exact answer');
 failedSubmissionWrites.set('test',{id:'attempt/room/original',scope:'room',test:{title:'Original'},answers:{q:'exact'}});
 pendingUpload={destination:'Subject',folder:'subject',queue:[{file:{name:'source.txt',type:'text/plain',exact:'original bytes'},meta:{id:'source',name:'source.txt'}}]};
 pendingPackImport={file:{name:'original.json',exact:'original pack'}};
 catalogWriteConflict={candidate:'{"files":[]}'};
 catalogRestoreError={raw:'broken'};
 var invokeRecoveryAction=(name,id)=>libraryAction({dataset:{library:name,id}});`);
 for(const [name,id] of [["export-unsaved-workspaces"],["export-unsaved-submissions"],["download-queued-upload","source"],["download-pack-import"],["export-catalog-conflict"]])
  await run("invokeRecoveryAction")(name,id);
 assert.equal(run("exports.length"),5);
 assert.equal(run("JSON.parse(exports[0].data).unsavedAnswers['room/draft/t/q']"),"  exact answer");
 assert.equal(run("JSON.parse(exports[1].data)[0].id"),"attempt/room/original");
 assert.equal(run("exports[2].data===pendingUpload.queue[0].file"),true);
 assert.equal(run("exports[3].data===pendingPackImport.file"),true);
 assert.equal(run("exports[4].data"),'{"files":[]}');
 for(const action of ["discard-uploads","discard-pack-import","retry-workspace-write","retry-frozen-submission","recover-catalog-conflict"])
  await run("invokeRecoveryAction")(action);
 assert.equal(run("failedWorkspaceWrites.size"),1);
 assert.equal(run("failedSubmissionWrites.size"),1);
 assert.equal(run("pendingUpload.queue.length"),1);
 assert.notEqual(run("pendingPackImport"),null);
 assert.equal(writes.length,0);
});

 // PR 71: history comparison is scoped to one assessment, not its position.
test("submission history guard rejects unseen or missing same-version attempts",()=>{
 const run=recoveryHarness({});
 run(`var baselineAttempt={id:'attempt/room/old',scope:'room',time:1,k:'lesson-0',test:unsignedTest(currentTest()),answers:{q:'old'}};
 var nextAttempt={...baselineAttempt,id:'attempt/room/new',time:2,answers:{q:'new'}};
 var otherAttempt={...baselineAttempt,id:'attempt/room/other',test:{...baselineAttempt.test,id:'other'}};
 var guard=submissionHistoryGuard(nextAttempt,[baselineAttempt.id]);`);
 run("guard(otherAttempt,otherAttempt.id);guard(baselineAttempt,baselineAttempt.id);guard(null,null)");
 assert.throws(()=>run("submissionHistoryGuard(nextAttempt,[])(baselineAttempt,baselineAttempt.id)"),e=>e.code==="SUBMISSION_HISTORY_CONFLICT");
 assert.throws(()=>run("submissionHistoryGuard(nextAttempt,[baselineAttempt.id])(null,null)"),e=>e.code==="SUBMISSION_HISTORY_CONFLICT");
});
test("stale submit retains its frozen candidate and never advances the insertion baseline on retry",async()=>{
 const records=new Map(),writes=[];
 const run=recoveryHarness({attemptKeys:async()=>[...records.keys()],get:async id=>records.get(id),
   add:async (snapshot,guard)=>{
     if(!records.size)records.set("attempt/room/concurrent",{...structuredClone(snapshot),id:"attempt/room/concurrent",answers:{q:"other tab"}});
     for(const [key,record] of records)guard(record,key);
     guard(null,null);
     writes.push(snapshot);records.set(snapshot.id,snapshot);
   }});
 await run("submit()");
 assert.match(run("problem"),/Submission history changed/);
 const candidate=run("currentFailedSubmission()");
 assert.equal(candidate.answers.q,"  original code\n");
 assert.equal(records.size,1);
 assert.equal(run("graded.length"),0);
 assert.equal(run("historyLoad"),null);
 run("state.answers.t.q='edited after conflict'");
 await run("retry()");
 assert.equal(run("currentFailedSubmission().id"),candidate.id);
 assert.equal(run("currentFailedSubmission().answers.q"),"  original code\n");
 assert.equal(writes.length,0);
 assert.equal(records.size,1);
});

 // PR 72: review does not silently rebase a conflicted frozen candidate.
test("conflicting submission review loads saved history without inserting or marking",async()=>{
 const records=new Map(),writes=[];
 const run=recoveryHarness({attemptKeys:async()=>[...records.keys()],get:async id=>records.get(id),
   add:async(snapshot,guard)=>{
     records.set("attempt/room/winner",{...structuredClone(snapshot),id:"attempt/room/winner",answers:{q:"other tab"}});
     guard(records.get("attempt/room/winner"),"attempt/room/winner");
     writes.push(snapshot);
   }});
 run("change=view=>{state.view=view};toast=()=>{};state.view='test'");
 await run("submit()");
 const candidate=run("currentFailedSubmission()");
 assert.equal(run("submissionHistoryConflicts.has(currentFailedSubmission())"),true);
 await run("reviewConflictingSubmission()");
 assert.equal(run("state.view"),"results");
 assert.equal(run("state.selectedAttempt"),"attempt/room/winner");
 assert.equal(run("currentFailedSubmission()"),candidate);
 assert.equal(run("currentFailedSubmission().answers.q"),"  original code\n");
 assert.equal(run("graded.length"),0);
 assert.equal(writes.length,0);
 assert.equal(records.size,1);
});
test("reimporting identical frozen backup preserves live conflict baseline and identity",async()=>{
 const run=recoveryHarness({get:async()=>null});
 run(`var confirm=()=>true;toast=()=>{};state.view='test';
 var candidate={schema:'folio-attempt-v1',id:'attempt/room/original',scope:'room',k:'lesson-0',time:1,test:unsignedTest(currentTest()),answers:{q:'exact'}};
 failedSubmissionWrites.set(submissionWriteKey('room','lesson-0','t'),candidate);
 submissionInsertBaselines.set(candidate,['attempt/room/prior']);
 submissionHistoryConflicts.add(candidate);`);
 assert.equal(await run("restoreSubmissionBackup({text:async()=>JSON.stringify([candidate])})"),true);
 assert.equal(run("currentFailedSubmission()===candidate"),true);
 assert.equal(run("submissionHistoryConflicts.has(currentFailedSubmission())"),true);
 assert.equal(run("submissionInsertBaselines.get(currentFailedSubmission())[0]"),"attempt/room/prior");
});

 // PR 73: retake consent belongs to the observed assessment history.
test("retake refresh discovers a newer attempt without dismissing it until explicit second click",async()=>{
 const records=new Map();
 const run=recoveryHarness({attemptKeys:async()=>[...records.keys()],get:async id=>records.get(id)});
 run(`var earlierRetake={id:'attempt/room/old',scope:'room',time:1,k:'lesson-0',test:unsignedTest(currentTest()),answers:{q:'old'}};
 var newerRetake={...earlierRetake,id:'attempt/room/new',time:2,answers:{q:'newer'}};
 var retakeMessages=[];toast=text=>retakeMessages.push(text);change=view=>{state.view=view};
 state.view='results';state.selectedAttempt=earlierRetake.id;
 attemptRows=[earlierRetake];historyOwner={scope:sessionKey,workspace:state};`);
 records.set("attempt/room/old",run("earlierRetake"));
 records.set("attempt/room/new",run("newerRetake"));
 await run("requestRetake(chosenAttempt())");
 assert.equal(run("state.view"),"results");
 assert.equal(run("state.selectedAttempt"),"attempt/room/new");
 assert.equal(run("pendingFor(state,'lesson-0','t')"),"attempt/room/new");
 assert.equal(run("state.retakeFromByTest?.t"),undefined);
 assert.match(run("retakeMessages.at(-1)"),/select Retake again/);
 await run("requestRetake(chosenAttempt())");
 assert.equal(run("state.view"),"test");
 assert.equal(run("state.retakeFromByTest.t"),"attempt/room/new");
 assert.equal(run("pendingFor(state,'lesson-0','t')"),null);
 assert.equal(run("state.answers.t.q"),"  original code\n");
 assert.equal(records.size,2);
 assert.equal(run("graded.length"),0);
});
test("retake refuses a retained same-assessment frozen candidate",async()=>{
 const run=recoveryHarness({});
 run(`var retainedRetake={id:'attempt/room/old',scope:'room',time:1,k:'lesson-0',test:unsignedTest(currentTest()),answers:{q:'old'}};
 attemptRows=[retainedRetake];state.view='results';
 failedSubmissionWrites.set(submissionWriteKey('room','lesson-0','t'),{...retainedRetake,id:'attempt/room/frozen',answers:{q:'exact frozen'}});`);
 await assert.rejects(run("requestRetake(chosenAttempt())"),/resolve the unsaved frozen submission/);
 assert.equal(run("state.view"),"results");
 assert.equal(run("currentFailedSubmission().answers.q"),"exact frozen");
 assert.equal(run("state.retakeFromByTest?.t"),undefined);
});
test("retake history read cannot move a superseded Results selection",async()=>{
 let release;
 const run=recoveryHarness({attemptKeys:()=>new Promise(resolve=>{release=resolve}),get:async()=>null});
 run(`var selectedRetake={id:'attempt/room/old',scope:'room',time:1,k:'lesson-0',test:unsignedTest(currentTest()),answers:{q:'old'}};
 attemptRows=[selectedRetake];historyOwner={scope:sessionKey,workspace:state};state.view='results';state.selectedAttempt=selectedRetake.id;`);
 const pending=run("requestRetake(chosenAttempt())");
 run("state.selectedAttempt='different-selection'");
 release([]);
 await pending;
 assert.equal(run("state.selectedAttempt"),"different-selection");
 assert.equal(run("state.view"),"results");
 assert.equal(run("state.retakeFromByTest?.t"),undefined);
});

test("consolidated archive retains the deleted v1 source and audited compatibility bytes",()=>{
 // Git blob IDs from the parent of 3fa7d85 and audited main f3eeb8b.
 // Update these only with a reviewed content change and compatibility proof.
 const gitBlob=bytes=>createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex");
 const readLf=name=>Buffer.from(readFileSync(new URL(name,base),"utf8").replace(/\r\n/g,"\n"));
 assert.equal(existsSync(new URL("sds600.js",base)),false,"Do not reintroduce the duplicated original script");
 const v2=readLf("sds600-v2.js");
 assert.equal(gitBlob(v2.subarray(0,19930)),"dda9d1f1b078960bb9055e215623516a85346d78","Original v1 bytes changed");
 for(const [name,sha] of Object.entries({
  "sds600-v2.js":"58ab2504cf7ebfb7c42bba2340f2e64101e9024c",
  "sds600-memo.js":"274a66450bbfb25bad050fbeb0bb4037ba86b4aa",
  "sds600-modes.js":"25df4f0755d940fe369d8654ee73e8fcf8aae3fc"
 }))assert.equal(gitBlob(readLf(name)),sha,name+" audited archive bytes changed");
 const run=load({},true);
 assert.equal(run("legacyPack('sds600')===SDS600Pack && legacyPack('sds600-v2')===SDS600Expanded && legacyPack('sds600-training')===getSDS600Training()"),true);
 for(const name of ["mcq","math","python"])
  assert.equal(run("legacyPack('sds600-mode-"+name+"')===SDS600Modes.packs["+JSON.stringify(name)+"]"),true);
});

test("universal document roles are suggested and legacy roles remain selectable", () => {
  const run = load({}, true);
  assert.equal(run("hintsFor('SDS600 exam pointers.pdf')"), "Exam pointers");
  assert.equal(run("hintsFor('textbook chapter 3.pdf')"), "Textbook");
  assert.equal(run("hintsFor('lecture 4.pptx')"), "Lecture notes");
  assert.equal(run("hintsFor('past paper 2024.pdf')"), "Previous examination");
  assert.equal(run("hintsFor('cloud-past-paper-2025.txt')"), "Previous examination");
  assert.equal(run("hintsFor('question_bank_ch2.md')"), "Question bank");
  assert.equal(run("hintsFor('practice test 2.docx')"), "Practice test");
  assert.equal(run("hintsFor('marking memorandum.pdf')"), "Marking memorandum");
  assert.equal(run("hintsFor('supplementary notes.md')"), "Supplementary material");
  assert.equal(run("hintsFor('study guide.pdf')"), "Study guide");
  assert.equal(run("hintsFor('notes.pdf')"), "Lecture notes");
  const legacy = JSON.parse(run("JSON.stringify(roles)"));
  for (const role of ["Calculation test", "Programming test", "Supplementary notes"]) {
    assert.ok(legacy.includes(role), `legacy role ${role} missing`);
  }
});

test("document source priority orders exam pointers first and legacy roles last", () => {
  const run = load({}, true);
  const order = JSON.parse(run(
    "JSON.stringify(roles.filter(r=>roleRank(r)<9).sort((a,b)=>roleRank(a)-roleRank(b)))"
  ));
  assert.deepEqual(order.slice(0, 3), ["Exam pointers", "Study guide", "Textbook"]);
  assert.deepEqual(order.slice(-2), ["Supplementary material", "Supplementary notes"]);
  assert.equal(run("roleRank('Calculation test')"), 7);
  assert.equal(run("roleRank('Programming test')"), 7);
  assert.equal(run("roleRank('Supplementary notes')"), 8);
  assert.equal(run("roleRank('Unknown role')"), 9);
});

test("sourceBundle sorts reverse-uploaded documents without changing their original order",async()=>{
 const roles=["Exam pointers","Study guide","Textbook","Lecture notes","Previous examination","Question bank","Marking memorandum","Practice test","Supplementary material"];
 const run=load({},true);
 const files=roles.map((role,i)=>({id:String(i),name:"Source "+i,role})).reverse();
 run("var fixtureFiles="+JSON.stringify(files)+";var readOrder=[];readableSource=async f=>{readOrder.push(f.role);return {digest:f.role+' content'};}");
 const combined=await run("sourceBundle({files:fixtureFiles,check(){}})");
 assert.deepEqual(JSON.parse(run("JSON.stringify(readOrder)")),roles);
 assert.deepEqual(JSON.parse(run("JSON.stringify(fixtureFiles)")),files);
 assert.ok(combined.startsWith("Exam pointers · Source 0"));
 assert.ok(combined.endsWith("Supplementary material content"));
});

test("memo targets accept universal and legacy papers only within the same subject",()=>{
 const run=load({},true);
 run("var memo={id:'m',folder:'subject',role:'Marking memorandum'}");
 for(const role of ["Previous examination","Practice test","Calculation test","Programming test","Question bank","Past paper"]){
  assert.equal(run("memoTarget(memo,{id:'p',folder:'subject',role:"+JSON.stringify(role)+"})"),true);
  assert.equal(run("memoTarget(memo,{id:'p',folder:'other',role:"+JSON.stringify(role)+"})"),false);
 }
 assert.equal(run("memoTarget(memo,{id:'p',folder:'subject',role:'Textbook'})"),false);
});

test("registered deferred document persists processing failure and retries original source",async()=>{
 let record={id:"source",blob:{size:2,type:"application/pdf"},units:[],status:"Uploaded"};
 const transitions=[];
 let fail=true;
 const run=sourceHarness({
  get:async()=>structuredClone(record),
  put:async(candidate,guard)=>{guard(record);record=structuredClone(candidate);transitions.push(record.status);},
  read:async()=>{if(fail)throw Error("Unreadable fixture");return [{ref:"Page 1",text:"Recovered original"}];}
 });
 await assert.rejects(run("readableSource(state.files[0])"),/Unreadable fixture/);
 assert.equal(record.status,"Failed");
 assert.deepEqual(record.units,[]);
 fail=false;
 await run("readableSource(state.files[0])");
 assert.deepEqual(transitions,["Processing","Failed","Processing","Ready"]);
 assert.equal(record.units[0].text,"Recovered original");
 assert.equal(record.id,"source");
});

test("marking sources exclude unrelated and cross-subject memoranda and ambiguous historical papers",()=>{
 const run=load({},true);
 run(`var fixture=[{id:"p",role:"Previous examination",folder:"s"},{id:"q",role:"Practice test",folder:"s"},{id:"m",role:"Marking memorandum",folder:"s",memoFor:"p"},{id:"n",role:"Marking memorandum",folder:"s",memoFor:"q"},{id:"x",role:"Marking memorandum",folder:"other",memoFor:"p"}];`);
 assert.equal(run('markingSources(fixture,{questions:[{paperId:"p"}]}).map(f=>f.id).join(",")'),"p,q,m");
 assert.equal(run('markingSources(fixture,{questions:[{source:"paper"}]}).map(f=>f.id).join(",")'),"p,q");
 assert.equal(run('markingSources(fixture,{questions:[{paperId:"p"},{paperId:"q"}]}).map(f=>f.id).join(",")'),"p,q");
});

test("normal upload retains failed extraction bytes and identity for reader retry",async()=>{
 const {run,records,failures}=uploadHarness();
 failures.read=true;
 await run("addFiles([files[0]],'subject')");
 const id=run("catalog.files[1].id");
 assert.equal(records.get(id).status,"Failed");
 assert.deepEqual(Array.from(records.get(id).units),[]);
 assert.equal(records.get(id).blob.name,"one.txt");
 assert.equal(run("pendingUpload"),null);
 assert.equal(records.get("existing").blob,"keep me");
});

test("markdown extraction preserves headings outside code fences and supports extended source files",async()=>{
 const context=vm.createContext({TextDecoder});
 vm.runInContext(readFileSync(new URL("materials.js",base),"utf8"),context,{filename:"materials.js"});
 const Materials=vm.runInContext("Materials",context);
 const md="# Cloud IAM\nLeast privilege grants minimal permissions.\n\n```python\n# not a heading\npolicy = 'read'\n```\n\n## VPC Subnets\nPublic and private routing.";
 const mdUnits=await Materials.read({name:"cloud-guide.md",async text(){return md;}});
 assert.deepEqual(Array.from(mdUnits,u=>u.ref),["Cloud IAM","VPC Subnets"]);
 assert.ok(mdUnits[0].text.includes("# not a heading"));
 assert.ok(mdUnits[1].text.includes("Public and private routing."));
 const tsUnits=await Materials.read({name:"stack.ts",async text(){return "export const push = (a: number[], x: number) => [...a, x];";}});
 assert.equal(tsUnits.length,1);
 assert.equal(tsUnits[0].ref,"Section 1");
});

test("document role updates and folder moves clear incompatible memo links and roll back on catalog failure",()=>{
 const run=load({},true);
 run(`catalog={files:[
   {id:"p",name:"Exam 2024.pdf",role:"Previous examination",folder:"s1"},
   {id:"m",name:"Memo 2024.pdf",role:"Marking memorandum",folder:"s1",memoFor:"p"}
 ],folders:[{id:"s1",name:"Subject 1"},{id:"s2",name:"Subject 2"}],packs:[],legacy:false};
 observedCatalogBytes=undefined;
 var failSave=false;
 catalogSave=()=>{if(failSave)throw Error("Quota exceeded");};`);
 assert.throws(()=>run("updateDocumentRole('p','Unsupported role')"),/supported document role/);
 assert.equal(run("catalog.files[0].role"),"Previous examination");
 // Rollback when catalogSave throws on role change.
 run("failSave=true");
 assert.throws(()=>run("updateDocumentRole('m','Study guide')"),/Quota exceeded/);
 assert.equal(run("catalog.files[1].role"),"Marking memorandum");
 assert.equal(run("catalog.files[1].memoFor"),"p");
 // Successful role change clears stale memoFor so markingSources does not exclude the document.
 run("failSave=false");
 assert.equal(run("updateDocumentRole('m','Study guide')"),true);
 assert.equal(run("catalog.files[1].role"),"Study guide");
 assert.equal(run("catalog.files[1].memoFor"),undefined);
 // Re-link memo, then reclassify target paper to Textbook -> clears pointing memoFor.
 run("catalog.files[1].role='Marking memorandum';catalog.files[1].memoFor='p'");
 assert.equal(run("updateDocumentRole('p','Textbook')"),true);
 assert.equal(run("catalog.files[1].memoFor"),undefined);
 // Cross-folder move clears memoFor and rolls back on failure.
 run("catalog.files[0].role='Previous examination';catalog.files[1].memoFor='p';failSave=true");
 assert.throws(()=>run("moveDocumentFolder('m','s2')"),/Quota exceeded/);
 assert.equal(run("catalog.files[1].folder"),"s1");
 assert.equal(run("catalog.files[1].memoFor"),"p");
 run("failSave=false");
 assert.equal(run("moveDocumentFolder('m','s2')"),true);
 assert.equal(run("catalog.files[1].folder"),"s2");
 assert.equal(run("catalog.files[1].memoFor"),undefined);
});

test("priority-aware retrieval bounds large documents, preserves source references and skips failed files without inventing text",async()=>{
 const docs={
   supp:{id:"supp",status:"Ready",units:Array.from({length:12},(_,i)=>({ref:"Appendix "+(i+1),text:"UNRELATED_PADDING_"+i+" ".repeat(2000)+" filler"}))},
   guide:{id:"guide",status:"Ready",units:[
     {ref:"Topic 1",text:"Binary search requires a sorted array and runs in O(log n)."},
     {ref:"Topic 2",text:"Hash tables average O(1) lookup with collision handling."}
   ]},
   ptr:{id:"ptr",status:"Ready",units:[{ref:"Scope",text:"Examinable scope: algorithmic complexity and binary search only."}]},
   broken:{id:"broken",status:"Failed",units:[],blob:{size:4,type:"application/octet-stream"}}
 };
 const run=sourceHarness({get:async id=>docs[id]});
 run(`state.files=[
   {id:"supp",name:"extra.txt",role:"Supplementary material",folder:"s"},
   {id:"broken",name:"corrupt.docx",role:"Textbook",folder:"s"},
   {id:"guide",name:"dsa-guide.md",role:"Study guide",folder:"s"},
   {id:"ptr",name:"exam-pointers.txt",role:"Exam pointers",folder:"s"}
 ];`);
 const extracts=await run("relevantExtracts(0,sourceRequest(),{query:'Explain binary search complexity',limit:3,maxChars:6000})");
 assert.equal(extracts.length<=3,true);
 // Exam pointers must come first, then Study guide; large unrelated appendix is not dumped in full.
 assert.equal(extracts[0].role,"Exam pointers");
 assert.equal(extracts[0].source,"exam-pointers.txt · Scope");
 assert.equal(extracts[1].role,"Study guide");
 assert.equal(extracts[1].source,"dsa-guide.md · Topic 1");
 const formatted=run("formatExtracts("+JSON.stringify(extracts)+")");
 assert.ok(formatted.includes("Exam pointers · [exam-pointers.txt · Scope]"));
 assert.ok(formatted.includes("Study guide · [dsa-guide.md · Topic 1]"));
 assert.ok(!formatted.includes("UNRELATED_PADDING_11"));
 assert.ok(!formatted.includes("corrupt.docx"));
 // When every document in the subject failed extraction, fail explicitly without inventing content.
 run("state.files=[{id:'broken',name:'corrupt.docx',role:'Textbook',folder:'s'}]");
 await assert.rejects(run("relevantExtracts(0,sourceRequest(),{query:'Explain binary search'})"),/No readable documents/);
 await assert.rejects(run("sourceBundle(sourceRequest())"),/No readable documents/);
});

test("loadDocumentStatuses discards stale async IndexedDB reads after switching tabs",async()=>{
 const releases=[];
 const run=sourceHarness({get:id=>new Promise(resolve=>releases.push({id,resolve}))});
 run(`room={kind:"folder",id:"subject",name:"Subject"};tab="documents";
   catalog={files:[{id:"source",name:"notes.txt",role:"Study guide",folder:"subject"}],folders:[{id:"subject",name:"Subject"}],packs:[]};
   sourceStatuses.clear();`);
 const pending=run("loadDocumentStatuses()");
 assert.equal(releases.length,1);
 run("tab='overview'");
 releases[0].resolve({id:"source",status:"Ready",units:[{ref:"Section 1",text:"text"}]});
 await pending;
 assert.equal(run("sourceStatuses.has('source')"),false);
});

test("Phase 3 roadmap validation and generation forward all six inputs and reject stale goal changes",async()=>{
 const run=finalRequestHarness({add:async()=>{}});
 run(`var raw={subject:'Networks',format:'Exam plan',lessons:[
   {title:'Basics',topics:['IP'],refs:['guide.md'],prerequisites:['Binary'],supplementary:false},
   {title:'Bonus',topics:['History'],refs:['extra.md'],supplementary:true}
 ]}`);
 assert.equal(run("JSON.stringify(validateRoadmap(raw).lessons[0].prerequisites)"),'["Binary"]');
 assert.equal(run("validateRoadmap(raw).lessons[0].supplementary"),undefined);
 assert.equal(run("validateRoadmap(raw).lessons[1].supplementary"),true);
 assert.throws(()=>run("validateRoadmap({...raw,lessons:[{title:'X',topics:[],refs:[],prerequisites:[1]}]})"),/invalid roadmap lesson/);
 assert.throws(()=>run("validateRoadmap({...raw,lessons:[{title:'X',topics:[],refs:[],supplementary:'yes'}]})"),/invalid roadmap lesson/);
 const run2=finalRequestHarness({add:async()=>{}});
 run2(`var seen=[],finish;state.notes='Ch 1-3';state.preferences=['Worked examples'];
   state.goal={examDate:'2026-11-20',completedTopics:'Intro',studyTime:'2h/day',targetResult:'80%'};
   ask=(task,ctx)=>{seen.push({task,ctx});return new Promise(r=>finish=r);};`);
 const p1=run2("createPlan(false)");
 await Promise.resolve();await Promise.resolve();
 run2("state.goal.targetResult='90%';finish({subject:'Stale',lessons:[{title:'A',topics:[],refs:[]}]})");
 await p1;
 assert.equal(run2("state.plan"),null);
 assert.equal(run2("seen[0].ctx.examDate"),"2026-11-20");
 assert.equal(run2("seen[0].ctx.completedTopics"),"Intro");
 assert.equal(run2("seen[0].ctx.studyTime"),"2h/day");
 assert.equal(run2("seen[0].ctx.targetResult"),"80%");
 assert.equal(run2("seen[0].ctx.pointers"),"Ch 1-3");
 assert.equal(run2("seen[0].ctx.preferences[0]"),"Worked examples");
 run2("ask=async()=>({subject:'Networks',format:'Exam plan',lessons:[{title:'Packets',topics:['TCP'],refs:['guide.md'],prerequisites:['Binary']}]})");
 await run2("createPlan(false)");
 assert.equal(run2("state.plan.subject"),"Networks");
 assert.equal(run2("state.plan.goal.targetResult"),"90%");
 assert.equal(run2("state.opened.length"),0);
 assert.equal(run2("state.skipped.length"),0);
});

test("Phase 3 roadmap adjustment guards order once study starts and preserves skipped identities",()=>{
 const run=load();
 run(`render=()=>{};save=()=>{};state=fresh();state.plan={id:'c1',subject:'Econ',format:'F',lessons:[
   {title:'Supply',topics:['S'],refs:[]},
   {title:'Demand',topics:['D'],refs:[]},
   {title:'Bonus',topics:['B'],refs:[],supplementary:true}
 ]};`);
 assert.equal(run("roadEditable()"),true);
 assert.equal(run("adjustRoadmap('skip',1)"),true);
 assert.equal(run("JSON.stringify(state.skipped)"),'["lesson-1"]');
 assert.equal(run("adjustRoadmap('up',1)"),true);
 assert.equal(run("state.plan.lessons[0].title"),"Demand");
 assert.equal(run("JSON.stringify(state.skipped)"),'["lesson-0"]');
 assert.equal(run("adjustRoadmap('supp',2)"),true);
 assert.equal(run("state.plan.lessons[2].supplementary"),undefined);
 assert.equal(run("adjustRoadmap('del',2)"),true);
 assert.equal(run("state.plan.lessons.length"),2);
 assert.equal(run("adjustRoadmap('add','Elasticity',{topics:'PED, YED',supp:true})"),true);
 assert.equal(run("state.plan.lessons[2].title"),"Elasticity");
 assert.equal(run("state.plan.lessons[2].supplementary"),true);
 // Once a lesson is studied or assessed, reorder/remove lock while skip/supp/add stay safe.
 run("state.lessons['lesson-0']={title:'Demand',sections:[{title:'T',text:'X'}]}");
 assert.equal(run("roadEditable()"),false);
 assert.equal(run("adjustRoadmap('down',0)"),false);
 assert.equal(run("adjustRoadmap('del',0)"),false);
 assert.equal(run("adjustRoadmap('skip',0)"),true);
 assert.equal(run("adjustRoadmap('supp',0)"),true);
 assert.equal(run("adjustRoadmap('add','Market Failure',{})"),true);
 assert.equal(run("state.plan.lessons.length"),4);
 // Recovery mode blocks adjustments.
 run("catalogRestoreError={key:'k',raw:null,message:'broken'}");
 assert.equal(run("adjustRoadmap('skip',0)"),false);
 assert.equal(run("adjustRoadmap('add','Blocked',{})"),false);
});

test("Phase 3 lesson progression distinguishes all six states, skipping, retakes and recommendations",()=>{
 const run=load();
 run(`state=fresh();sessionKey='S';historyOwner={scope:'S',workspace:state};
   state.plan={id:'c',lessons:[
     {title:'L0'},{title:'L1'},{title:'L2'},{title:'L3'},{title:'L4'},{title:'L5'},{title:'L6',supplementary:true}
   ],mocks:[{title:'Mock'}]};
   state.opened=['lesson-1'];
   state.lessons['lesson-1']={title:'L1'};
   state.lessons['lesson-0']={title:'Prefetched only'};
   state.tests['lesson-2']={id:'t2',questions:[]};
   state.tests['lesson-3']={id:'t3',questions:[]};
   state.tests['lesson-4']={id:'t4',questions:[]};
   state.tests['lesson-5']={id:'t5',questions:[]};
   var history=[
     {id:'a3',time:1,k:'lesson-3',test:{id:'t3'}},
     {id:'a4',time:2,k:'lesson-4',test:{id:'t4'},result:{earned:2,max:5,markedMax:2}},
     {id:'a5',time:3,k:'lesson-5',test:{id:'t5'},result:{earned:5,max:5,markedMax:5}}
   ];`);
 assert.equal(run("lessonState(0,state,history).label"),"Not started");
 assert.equal(run("lessonState(1,state,history).label"),"Studying");
 assert.equal(run("lessonState(2,state,history).label"),"Assessment in progress");
 assert.equal(run("lessonState(3,state,history).label"),"Submitted");
 assert.equal(run("lessonState(4,state,history).label"),"Marking pending");
 assert.equal(run("lessonState(5,state,history).label"),"Marked");
 // Recommendation prioritizes in-progress assessment, then studying, then core not-started, then supplementary, then mock.
 assert.equal(run("recommendedLesson(state,history)"),2);
 run("state.skipped=['lesson-2']");
 assert.equal(run("recommendedLesson(state,history)"),1);
 run("state.skipped=['lesson-1','lesson-2']");
 assert.equal(run("recommendedLesson(state,history)"),0);
 assert.equal(run("nextLessonIndex(state,0)"),3);
 // Explicit retake switches a marked lesson back to Assessment in progress without losing history.
 run("state.retakeFromByTest={t5:'a5'}");
 assert.equal(run("lessonState(5,state,history).label"),"Assessment in progress");
 run("delete state.retakeFromByTest.t5;state.skipped=['lesson-0','lesson-1','lesson-2','lesson-3','lesson-4']");
 assert.equal(run("recommendedLesson(state,history)"),6);
 run("state.skipped.push('lesson-6')");
 assert.equal(run("recommendedLesson(state,history)"),7);
});

test("Phase 4 safe expression evaluator supports arithmetic without executing code",()=>{
 const run=load();
 assert.equal(run("evalSafeExpr('2 + 3 * 4',{})"),14);
 assert.equal(run("evalSafeExpr('(x - mu) / (s / sqrt(n))',{x:105,mu:100,s:10,n:25})"),2.5);
 assert.equal(run("evalSafeExpr('1 - (1 - a) ^ k',{a:0.9,k:2})"),0.99);
 assert.equal(run("evalSafeExpr('min(a, max(b, 5))',{a:12,b:3})"),5);
 assert.equal(run("evalSafeExpr('10 / x',{x:0})"),null);
 for(const unsafe of ["alert(1)","process.exit()","constructor","toString","__proto__","unknown + 1","sqrt(1,2)","pow(2)","window.location"])
  assert.equal(run("evalSafeExpr("+JSON.stringify(unsafe)+",{x:2})"),null);
});

test("Phase 4 teaching validation and safe structured renderer cover all 15 components and escape HTML",()=>{
 const run=load();
 const xss="<script>alert(1)</script><img src=x onerror=alert(1)>";
 const payload={sections:[
  {title:"Explain "+xss,text:"Plain "+xss,kind:"explanation",
   definition:{term:"Term "+xss,meaning:"Meaning "+xss},
   math:"s = √(Σ(xᵢ − x̄)² / (n − 1))",
   table:[["Col",xss],["Val",42]],
   code:"print('hi')",output:"hi "+xss,
   explorer:{title:"Trace "+xss,steps:[{label:"Step 1 "+xss,detail:"Detail "+xss,state:"a=[1,2] "+xss},{label:"Step 2",detail:"Done",state:"a=[2,1]"}]},
   expandables:[{title:"More "+xss,body:"Deep "+xss}],
   visual:{type:"chart",title:"CI "+xss,kind:"interval",xLabel:"Score",yLabel:"Group",caption:"Cap "+xss,points:[{label:"A "+xss,value:10,low:8,high:12}]}},
  {title:"Scatter",text:"Points",visual:{type:"chart",title:"Scatter",kind:"scatter",points:[{label:"P1",x:1,value:2},{label:"P2",x:3,value:6}]}},
  {title:"Dist",text:"Curve",visual:{type:"chart",title:"Normal",kind:"distribution",points:[{label:"-1",value:0.24},{label:"0",value:0.4},{label:"1",value:0.24}]}},
  {title:"Bar",text:"ANOVA",visual:{type:"chart",title:"Means",kind:"bar",points:[{label:"G1",value:5},{label:"G2",value:8}]}},
  {title:"Stack",text:"LIFO",visual:{type:"diagram",title:"Stack "+xss,layout:"stack",nodes:[{id:"a",label:"7 "+xss,detail:"top"}],edges:[]}},
  {title:"Cloud",text:"VPC",visual:{type:"diagram",title:"VPC",layout:"architecture",nodes:[{id:"alb",label:"ALB",group:"Public"},{id:"app",label:"EC2",group:"Private"}],edges:[{from:"alb",to:"app",label:"HTTPS"}]}},
  {title:"Flow",text:"Logic",visual:{type:"flowchart",title:"Policy",nodes:[{id:"s",label:"Request",shape:"start"},{id:"d",label:"Allowed?",shape:"decision"},{id:"e",label:"Grant",shape:"end"}],edges:[{from:"s",to:"d"},{from:"d",to:"e",label:"Yes"}]}},
  {title:"Time",text:"History",visual:{type:"timeline",title:"Deploy",events:[{marker:"Step 1 "+xss,title:"Build",detail:"Compile "+xss}]}},
  {title:"Tree",text:"BST",visual:{type:"tree",title:"BST",root:{label:"8",children:[{label:"3",edge:"L"},{label:"10",edge:"R"}]}}},
  {title:"Matrix",text:"Ledger",visual:{type:"matrix",title:"T-Account",rowLabels:["Cash"],colLabels:["Dr","Cr"],rows:[[500,0]]}},
  {title:"Slider",text:"Live",visual:{type:"slider",title:"Break-even",controls:[{id:"f",label:"Fixed",min:100,max:1000,step:50,value:500,unit:"R"},{id:"m",label:"Margin",min:5,max:50,step:5,value:25,unit:"R"}],outputs:[{label:"Units",expr:"f / m",decimals:1}]}}
 ]};
 run("var valid=validateTeachingResponse("+JSON.stringify(payload)+")");
 assert.equal(run("valid.sections.length"),11);
 const html=run("sections({sections:valid.sections})");
 assert.ok(!html.includes("<script>"));
 assert.ok(!html.includes("<img"));
 assert.ok(html.includes("&lt;script&gt;"));
 assert.ok(html.includes("&lt;img"));
 for(const marker of ['class="edu-def"','role="math"','class="edu-output"','data-visual="chart"','data-visual="diagram"','data-visual="flowchart"','data-visual="timeline"','data-visual="tree"','data-visual="matrix"','data-visual="slider"','class="sim edu-explorer"','class="edu-more"','class="edu-state"'])
  assert.ok(html.includes(marker),"Missing rendered educational component: "+marker);
 for(const bad of [
  {title:"X",text:"Y",kind:"bad_kind"},
  {title:"X",text:"Y",definition:{term:" ",meaning:"ok"}},
  {title:"X",text:"Y",output:123},
  {title:"X",text:"Y",expandables:[]},
  {title:"X",text:"Y",visual:{type:"chart",title:"C",kind:"interval",points:[{label:"A",value:5,low:7,high:3}]}},
  {title:"X",text:"Y",visual:{type:"diagram",title:"D",nodes:[{id:"a",label:"A"}],edges:[{from:"a",to:"ghost"}]}},
  {title:"X",text:"Y",visual:{type:"matrix",title:"M",rows:[[1,2]],colLabels:["OnlyOne"]}},
  {title:"X",text:"Y",visual:{type:"slider",title:"S",controls:[{id:"a",label:"A",min:10,max:5,step:1,value:7}],outputs:[{label:"O",expr:"a"}]}},
  {title:"X",text:"Y",visual:{type:"slider",title:"S",controls:[{id:"a",label:"A",min:1,max:10,step:1,value:5}],outputs:[{label:"O",expr:"eval(a)"}]}}
 ]) assert.throws(()=>run("validateTeachingResponse({sections:["+JSON.stringify(bad)+"]})"),/invalid/);
 // Offline pack schemaPack also rejects malformed visuals while accepting valid visuals.
 const mockPaper=[{title:"Mock",questions:[{id:"m1",type:"single",prompt:"M",options:["A","B"],correct:"A",marks:1}]}];
 assert.throws(()=>run("schemaPack({schema:'folio-pack-v1',subject:'S',lessons:[{id:'l1',title:'L',sections:[{title:'T',text:'X',visual:{type:'slider',title:'Bad',controls:[{id:'x',label:'X',min:0,max:10,step:1,value:5}],outputs:[{label:'O',expr:'alert(1)'}]}}],questions:[{id:'q1',type:'single',prompt:'P',options:['A','B'],correct:'A',marks:1}]}],mocks:"+JSON.stringify(mockPaper)+"})"),/invalid/);
 assert.equal(run("schemaPack({schema:'folio-pack-v1',subject:'S',lessons:[{id:'l1',title:'L',sections:[{title:'T',text:'X',visual:{type:'timeline',title:'Steps',events:[{marker:'1',title:'Start',detail:'Go'}]}}],questions:[{id:'q1',type:'single',prompt:'P',options:['A','B'],correct:'A',marks:1}]}],mocks:"+JSON.stringify(mockPaper)+"}).subject"),"S");
});

test("Phase 5 training validation rejects disguised theory, uniform MCQ positions and inconsistent marks",()=>{
 const run=load();
 const mcq=(prompt,idx)=>({prompt,type:"single",marks:2,options:["A","B","C","D"],correct:["A","B","C","D"][idx],model:"Detailed explanation."});
 for(const bad of [
  {type:"calculation",prompt:"Define marginal cost.",marks:2},
  {type:"calculation",prompt:"Compare LIFO and FIFO inventory valuation.",marks:2},
  {type:"calculation",prompt:"State the assumptions of ordinary least squares.",marks:2},
  {type:"calculation",prompt:"Interpret the p-value of 0.02 in context.",marks:2},
  {type:"programming",prompt:"What is the output of print(3 * 4)?",marks:2},
  {type:"programming",prompt:"Predict the output of the loop below.",marks:2},
  {type:"programming",prompt:"Identify the syntax error in def f(x) return x.",marks:2}
 ]){
  assert.throws(()=>run("validateTrainingPart("+JSON.stringify(bad)+")"),e=>e.code==="AI_RESPONSE_INVALID"&&/Theory must/.test(e.message));
 }
 for(const ok of [
  {type:"calculation",prompt:"Calculate total contribution for 40 units at R15 each.",marks:3,correct:600},
  {type:"calculation",prompt:"Prepare the journal entry for cash sales of R500.",marks:4},
  {type:"programming",prompt:"Write a Python function to compute net profit.",marks:4},
  {type:"programming",prompt:"Debug the loop so it handles an empty list.",marks:3}
 ]) assert.equal(run("validateTrainingPart("+JSON.stringify(ok)+").type"),ok.type);
 assert.throws(()=>run("validateGeneratedAssessment("+JSON.stringify({questions:[mcq("Q1",0),mcq("Q2",0),mcq("Q3",0)]})+")"),e=>e.code==="AI_RESPONSE_INVALID"&&/positions/.test(e.message));
 assert.throws(()=>run("validateGeneratedAssessment("+JSON.stringify({questions:[{prompt:"Group",marks:10,parts:[mcq("a",1),{type:"calculation",prompt:"Calculate 2+2.",marks:3}]}]})+")"),e=>e.code==="AI_RESPONSE_INVALID"&&/marks/.test(e.message));
 assert.throws(()=>run("validateGeneratedAssessment("+JSON.stringify({totalMarks:9,questions:[mcq("Q1",1),{type:"calculation",prompt:"Calculate 2+2.",marks:3}]})+")"),e=>e.code==="AI_RESPONSE_INVALID"&&/total marks/.test(e.message));
 const valid=run("validateGeneratedAssessment("+JSON.stringify({totalMarks:11,questions:[mcq("Q1",1),mcq("Q2",2),{prompt:"Mixed",marks:5,parts:[mcq("Part a",3),{type:"calculation",prompt:"Calculate 6*7.",marks:3,correct:42}]},{type:"programming",prompt:"Write a Python helper.",marks:2}]})+")");
 assert.equal(valid.questions.length,4);
 assert.equal(run("total({questions:"+JSON.stringify(valid.questions)+"})"),11);
});

test("Phase 5 ensureTest rejects and regenerates invalid assessments once, respects ownership and never regenerates published tests",async()=>{
 const run=load({Materials:{get:async()=>({digest:"source digest"})}});
 run(`save=()=>{};progress=t=>statuses.push(t);var statuses=[],calls=[];
  state=fresh();sessionKey='room';state.plan={id:'c1',subject:'Cost Accounting',lessons:[{title:'Break-even',topics:['CM'],refs:['guide.md']}]};
  state.lessons['lesson-0']={title:'Break-even',sections:[{title:'Intro',text:'Text'}]};
  contextFor=async()=>({subject:'Cost Accounting',sources:'guide text'});
  ask=async(task,ctx)=>{
   calls.push({task,retryReason:ctx.retryReason||''});
   if(calls.length===1)return {title:'Bad',questions:[{type:'calculation',prompt:'Define fixed cost.',marks:2}]};
   return {title:'Break-even check',questions:[
    {type:'single',prompt:'Which defines fixed cost?',options:['Constant in range','Varies per unit','Equals profit','Zero at rest'],correct:'Constant in range',marks:2,model:'Fixed costs stay constant within the relevant range.'},
    {type:'calculation',prompt:'Calculate break-even units for fixed cost 1000 and margin 25.',marks:3,correct:40}
   ]};
  };`);
 await run("ensureTest()");
 assert.equal(run("calls.length"),2);
 assert.match(run("calls[1].retryReason"),/Theory must/);
 assert.ok(run("statuses").some(s=>/Regenerating/.test(s)));
 assert.equal(run("state.tests['lesson-0'].questions.length"),2);
 assert.equal(run("total(state.tests['lesson-0'])"),5);
 // Already published assessment must not regenerate while in progress.
 await run("ensureTest()");
 assert.equal(run("calls.length"),2);
 // Non-validation errors (e.g. AI_SERVICE_UNAVAILABLE) must NOT trigger auto-regeneration.
 run("delete state.tests['lesson-0'];calls=[];ask=async()=>{calls.push('unavail');throw tutorServiceError('AI_SERVICE_UNAVAILABLE','Down');}");
 await assert.rejects(run("ensureTest()"),e=>e.code==="AI_SERVICE_UNAVAILABLE");
 assert.equal(run("calls.length"),1);
 // Bounded to 2 attempts if still invalid.
 run("calls=[];ask=async()=>{calls.push('bad');return {questions:[{type:'calculation',prompt:'Define variable cost.',marks:2}]};}");
 await assert.rejects(run("ensureTest()"),e=>e.code==="AI_RESPONSE_INVALID");
 assert.equal(run("calls.length"),2);
 // Ownership change aborts before regeneration.
 run("calls=[];ask=async()=>{calls.push('stale');sessionKey='other-room';return {questions:[{type:'calculation',prompt:'Define variable cost.',marks:2}]};}");
 await assert.rejects(run("ensureTest()"),/no longer active/);
 assert.equal(run("calls.length"),1);
});

test("Phase 5 assessment interface distinguishes training from authentic simulations, hides keys, preserves code whitespace and shows remaining count",()=>{
 const nodes={
  "#tally":{dataset:{},innerHTML:""},
  "#remaining":{textContent:""},
  "#meter":{attrs:{},getAttribute(k){return this.attrs[k]||null;},setAttribute(k,v){this.attrs[k]=String(v);},firstElementChild:{style:{width:""}}},
  "#questionlinks":{dataset:{},innerHTML:""}
 };
 const run=load({document:{addEventListener(){},body:{dataset:{}},querySelector:s=>nodes[s]||null}},true);
 run(`state=fresh();state.plan={id:'c1',subject:'Demo',lessons:[{title:'L1'}]};
  var trainTest={id:'c1/lesson-0',subject:'Demo',title:'Lesson 1',training:true,questions:[
   {id:'q1',type:'single',prompt:'Pick definition',options:['A','B','C','D'],correct:'B',model:'SECRET_EXPLANATION',marks:2},
   {id:'q2',prompt:'Mixed question',parts:[
    {id:'p1',type:'multi',prompt:'Select all true',options:['X','Y','Z','W'],correct:['X','Z'],model:'SECRET_MULTI',marks:1},
    {id:'p2',type:'programming',prompt:'Write indented Python',marks:3}
   ]}
  ]};
  state.answers[trainTest.id]={'q2.p2':'\\n    def f(x):\\n        return x + 1'};`);
 const trainHtml=run("assessment(trainTest)");
 assert.ok(trainHtml.includes('data-assessment-mode="training"'));
 assert.ok(trainHtml.includes("MCQ-adapted training"));
 assert.ok(trainHtml.includes("1 mark</span>"));
 assert.ok(!trainHtml.includes("SECRET_EXPLANATION"));
 assert.ok(!trainHtml.includes("SECRET_MULTI"));
 assert.ok(trainHtml.includes('spellcheck="false"'));
 assert.ok(trainHtml.includes(">\n\n    def f(x):\n        return x + 1</textarea>"));
 // Authentic simulation (e.g., SDS600 mock) is clearly distinguished without altering unsignedTest.
 run("var simTest={id:'pack-sds600-v2/mock',subject:'SDS600',title:'Paper 1',questions:SDS600Expanded.mocks[0].questions};");
 const simHtml=run("assessment(simTest)");
 assert.ok(simHtml.includes('data-assessment-mode="simulation"'));
 assert.ok(simHtml.includes("Authentic examination simulation"));
 assert.equal(run("unsignedTest(simTest).training"),undefined);
 // Remaining count and completion percentage update accurately.
 run("state.tests['lesson-0']=trainTest;state.view='test';state.current=0;updateProgress();");
 assert.equal(nodes["#remaining"].textContent,"2 remaining · 33% complete");
 run("state.answers[trainTest.id].q1='B';state.answers[trainTest.id]['q2.p1']=['X'];updateProgress();");
 assert.equal(nodes["#remaining"].textContent,"0 remaining · 100% complete");
});

test("Phase 6 submit confirms durable save before marking and file inputs reset for retry after cancel",async()=>{
 const listeners={},stored=new Map(),writes=[],events=[];
 const localStorage={getItem:k=>stored.get(k)??null,setItem:(k,v)=>stored.set(k,v)};
 const run=load({
  localStorage,
  events,
  confirm:()=>confirmResult,
  document:{addEventListener(type,fn){(listeners[type]||(listeners[type]=[])).push(fn);},querySelector(){return null;}},
  Materials:{attemptKeys:async()=>[],get:async()=>null,add:async a=>{writes.push(structuredClone(a));events.push("saved:"+a.id);}}
 });
 let confirmResult=false;
 run(`var tab='assessment';
  render=()=>{};syncLocation=()=>{};save=()=>{};message=()=>{};toast=()=>{};report=e=>{throw e;};
  var origProgress=progress;progress=t=>{events.push("progress:"+t);origProgress(t);};
  gradeAttempt=async a=>{events.push("grade:"+a.id);};
  sessionKey='folio.room.folder.subjA';state=fresh();
  state.plan={id:'course-v1',subject:'Subject A',lessons:[{title:'L1'},{title:'L2'}]};
  state.tests['lesson-0']={id:'course-v1/lesson-0',subject:'Subject A',title:'Lesson 1',questions:[
   {id:'q1',type:'single',prompt:'Choose',options:['A','B','C','D'],correct:'B',marks:2,model:'B'},
   {id:'q2',type:'programming',prompt:'Code',marks:3}
  ]};
  state.view='test';state.current=0;
  state.answers['course-v1/lesson-0']={q1:'B',q2:'\\n    def solve(n):\\n        return n * 2\\n'};`);
 const backup=run("JSON.stringify(draftFile(currentTest()))");
 run("state.answers['course-v1/lesson-0'].q2='edited'");
 // Cancelling confirmation via #restore-draft clears input.value so the same file can be re-selected.
 const inputEl={id:"restore-draft",value:"C:\\fakepath\\folio-answers.json",files:[{text:async()=>backup}]};
 for(const fn of listeners.change) await fn({target:inputEl});
 assert.equal(inputEl.value,"","File input must clear after selection so cancelling confirm permits re-selecting the same file");
 assert.equal(run("state.answers['course-v1/lesson-0'].q2"),"edited","Declined restore must leave draft unchanged");
 confirmResult=true;
 inputEl.value="C:\\fakepath\\folio-answers.json";
 for(const fn of listeners.change) await fn({target:inputEl});
 assert.equal(inputEl.value,"");
 assert.equal(run("state.answers['course-v1/lesson-0'].q2"),"\n    def solve(n):\n        return n * 2\n");
 // Submit saves durably, confirms save in progress, then starts marking with the exact frozen ID.
 await run("submit()");
 assert.equal(writes.length,1);
 const id=writes[0].id;
 assert.deepEqual(events,["saved:"+id,"progress:Submission saved. Marking your answers…","grade:"+id]);
 assert.equal(writes[0].answers.q2,"\n    def solve(n):\n        return n * 2\n");
});

test("Phase 7 local objective marking explains incorrect selections, strips distractors pre-submission, merges insights and renders complete results",async()=>{
 const run=load({Materials:{get:async()=>null}},true);
 run(`state=fresh();sessionKey='room';state.plan={id:'c1',subject:'Networking',lessons:[{title:'Routing'}]};
  var raw={title:'Routing Check',questions:[
   {type:'single',prompt:'Which layer routes packets?',options:['Network','Transport','Physical','Session'],correct:'Network',marks:2,model:'Layer 3 handles IP routing.',distractors:{Transport:'Handles end-to-end delivery, not hop-by-hop routing.',Physical:'Carries raw signals only.'}},
   {type:'multi',prompt:'Select both routing protocols.',options:['OSPF','BGP','SMTP','DNS'],correct:['OSPF','BGP'],marks:2,model:'OSPF and BGP exchange routing tables.',distractors:{SMTP:'Mail transfer protocol.',DNS:'Name resolution protocol.'}},
   {prompt:'Subnetting & script',marks:5,parts:[
    {type:'calculation',prompt:'Usable hosts in /30?',marks:1,correct:2,model:'2^2 - 2 = 2 hosts.'},
    {type:'programming',prompt:'Write subnet_mask(prefix).',marks:4,model:'def subnet_mask(p): return (0xffffffff << (32-p)) & 0xffffffff'}
   ]}
  ]};
  var t=normalizeTest(raw,'c1/lesson-0','Lesson 1 · Routing');
  state.tests['lesson-0']=t;`);
 assert.equal(run("leaves(unsignedTest(t)).every(p=>p.correct===undefined && p.model===undefined && p.distractors===undefined)"),true);
 assert.throws(()=>run("validateGeneratedAssessment({questions:[{type:'single',prompt:'Q',options:['A','B','C','D'],correct:'A',marks:1,model:'M',distractors:{Z:'bad'}}]})"),e=>e.code==="AI_RESPONSE_INVALID");
 assert.throws(()=>run("validateGeneratedAssessment({questions:[{type:'calculation',prompt:'Calculate 1+1',marks:1,distractors:{A:'bad'}}]})"),e=>e.code==="AI_RESPONSE_INVALID");
 run(`var at={id:'attempt/room/a1',scope:'room',k:'lesson-0',time:100,test:unsignedTest(t),answers:{q1:'Transport',q2:['OSPF','SMTP'], 'q3.p1':'4', 'q3.p2':'def subnet_mask(p):\\n    return p\\n'}};
  var rows=offlineScore(t,at);`);
 assert.equal(run("rows[0].earned"),0);
 assert.equal(run("rows[0].correct"),"Network");
 assert.match(run("rows[0].feedback"),/Transport.*Handles end-to-end delivery.*Correct answer: Network/);
 assert.equal(run("rows[1].earned"),0);
 assert.match(run("rows[1].feedback"),/SMTP.*Mail transfer protocol.*Missed: BGP.*Correct answer: OSPF \| BGP/);
 assert.equal(run("rows[2].earned"),0);
 assert.match(run("rows[2].feedback"),/Submitted "4" ≠ expected \(2\)/);
 assert.equal(run("rows[3].earned"),null);
 run("attemptRows=[at];state.selectedAttempt=at.id");
 const pendingHtml=run("historyView()");
 assert.match(pendingHtml,/Submission saved · marking pending · 9 marks await review/);
 assert.match(pendingHtml,/Question context[\s\S]*Subnetting &amp; script/);
 assert.match(pendingHtml,/Correct answer[\s\S]*Network/);
 assert.match(pendingHtml,/Model solution[\s\S]*def subnet_mask/);
 run(`var writes=[],reqs=[];contextFor=async()=>({});
  ask=async(task,ctx)=>{reqs.push({task,ctx});return {rows:[{key:'q3.p2',earned:2.5,feedback:'Partial method mark: signature correct, missing bitmask shift.',model:'def subnet_mask(p): return (0xffffffff << (32-p)) & 0xffffffff'}],strengths:['Clean Python function signature'],weaknesses:['Bitmask shift omitted'],priorities:['Practise bitwise shifts'],worked:'Shift 0xffffffff left by 32-p.'};};
  finishGrade=async(a,r,ins)=>{a.result={k:a.k,time:a.time,answers:a.answers,rows:r,earned:r.reduce((n,x)=>n+(x.earned??0),0),max:total(a.test),markedMax:total(a.test),...ins};state.results[a.k]=a.result;writes.push({rows:r,insights:ins});};`);
 await run("gradeAttempt(at)");
 assert.equal(run("JSON.stringify(reqs.map(x=>x.ctx.questions.map(q=>q.key)))"),'[["q3.p2"]]');
 assert.equal(run("writes[0].insights.weaknesses.some(w=>w.includes('Q1'))"),true,"Local MCQ weakness must survive AI practical insights merge");
 assert.equal(run("writes[0].insights.weaknesses.some(w=>w.includes('Bitmask shift'))"),true);
 assert.equal(run("writes[0].insights.priorities.some(p=>p.includes('Revise Q1'))"),true);
 const gradedHtml=run("historyView()");
 for(const pattern of [/Question context/,/Your submitted answer/,/0 awarded \/ 2 available/,/2\.5 awarded \/ 4 available/,/Correct answer/,/Network/,/Feedback & reason for deduction/,/Explanation/,/Model solution/,/Strengths/,/Weaknesses to revisit/,/Recommended revision/])
  assert.match(gradedHtml,pattern);
 assert.doesNotThrow(()=>run("validateRecoveredGrade({id:'grade/'+at.id,result:at.result},at)"));
 assert.throws(()=>run("validateRecoveredGrade({id:'grade/'+at.id,result:{...at.result,rows:at.result.rows.map((r,i)=>i?r:{...r,correct:123})}},at)"),/invalid/);
});

test("Phase 8 contextual chat forwards full learner context, validates sections/actions and renders navigation controls",async()=>{
 const run=finalRequestHarness({});
 run(`room={kind:'folder',id:'cloud-1',name:'AWS Cloud Practitioner'};
  catalog={files:[{id:'f1',name:'cloud-guide.txt',role:'Study guide',folder:'cloud-1'}],folders:[{id:'cloud-1',name:'AWS Cloud Practitioner'}],packs:[]};
  state.files=catalog.files.slice();
  state.notes='Focus on IAM and Shared Responsibility';
  state.preferences=['Worked examples','Exam practice'];
  state.goal={examDate:'2026-11-15',studyTime:'1h/day',targetResult:'80%'};
  state.plan={id:'c-cloud',subject:'AWS Cloud Practitioner',format:'65 MCQ certification exam, 90 minutes',scope:state.notes,goal:state.goal,lessons:[
   {title:'IAM & Shared Responsibility',chapter:'Domain 1: Security',difficulty:'Foundation',topics:['IAM','Least Privilege'],refs:['cloud-guide.txt · §1']},
   {title:'Compute & Storage',chapter:'Domain 2: Technology',difficulty:'Intermediate',topics:['EC2','S3'],refs:['cloud-guide.txt · §2']}
  ]};
  state.current=0;
  state.tests['lesson-0']={id:'c-cloud/lesson-0',title:'Lesson 1 · IAM',subject:'AWS Cloud Practitioner',training:true,questions:[
   {id:'q1',topic:'IAM Least Privilege',prompt:'Which principle limits permissions?',type:'single',marks:2,options:['Least privilege','Open access','Root sharing','Public bucket'],correct:'Least privilege',model:'Grant minimum required access.'},
   {id:'q2',topic:'Shared Responsibility',prompt:'Who secures physical data centres?',type:'single',marks:2,options:['AWS','Customer','ISP','Auditor'],correct:'AWS',model:'AWS secures security OF the cloud.'}
  ]};
  state.results['lesson-0']={k:'lesson-0',time:100,answers:{q1:'Open access',q2:'AWS'},rows:[
   {key:'q1',earned:0,feedback:'Incorrect.',model:'Grant minimum required access.',topic:'IAM Least Privilege'},
   {key:'q2',earned:2,feedback:'Correct.',model:'AWS secures security OF the cloud.',topic:'Shared Responsibility'}
  ],earned:2,max:4,markedMax:4,strengths:['Q2'],weaknesses:['Q1 IAM'],priorities:['Revise IAM Least Privilege'],worked:'Review IAM policy actions.'};
  var chatCalls=[];
  ask=async(task,ctx)=>{chatCalls.push({task,ctx});return validateTutorResponse('chat',{
   answer:'In Lesson 1 of AWS Cloud Practitioner, you missed IAM Least Privilege (0/2).',
   sections:[{title:'IAM Policy Check',text:'Start with deny-all and add only needed actions.',kind:'definition',definition:{term:'Least Privilege',meaning:'Grant only permissions required for a task.'}}],
   actions:[{type:'open_revision',label:'Open Adaptive Revision'},{type:'open_lesson',label:'Continue to Lesson 2',lessonIndex:1}]
  });};
  state.chatDraft='Explain my mistakes';`);
 await run("sendChat()");
 assert.equal(run("chatCalls.length"),1);
 assert.equal(run("chatCalls[0].ctx.subject"),"AWS Cloud Practitioner");
 assert.equal(run("chatCalls[0].ctx.documents[0].name"),"cloud-guide.txt");
 assert.equal(run("chatCalls[0].ctx.currentLesson.title"),"IAM & Shared Responsibility");
 assert.equal(run("chatCalls[0].ctx.nextLesson.title"),"Compute & Storage");
 assert.equal(run("chatCalls[0].ctx.scope.pointers"),"Focus on IAM and Shared Responsibility");
 assert.equal(run("chatCalls[0].ctx.scope.goal.examDate"),"2026-11-15");
 assert.equal(run("chatCalls[0].ctx.results[0].earned"),2);
 assert.equal(run("chatCalls[0].ctx.weaknesses[0].topic"),"IAM Least Privilege");
 assert.equal(run("JSON.stringify(chatCalls[0].ctx.preferences)"),'["Worked examples","Exam practice"]');
 const html=run("renderChat()");
 assert.match(html,/AWS Cloud Practitioner/);
 assert.match(html,/Lesson 1: IAM &amp; Shared Responsibility/);
 assert.match(html,/1 weak topic/);
 assert.match(html,/Least Privilege/);
 assert.match(html,/data-library="chat-act"[^>]*data-type="open_revision"/);
 assert.match(html,/data-library="chat-act"[^>]*data-type="open_lesson"[^>]*data-index="1"/);
 assert.throws(()=>run("validateTutorResponse('chat',{answer:'ok',actions:[{type:'hack',label:'No'}]})"),e=>e.code==="AI_RESPONSE_INVALID");
 assert.throws(()=>run("validateTutorResponse('chat',{answer:'ok',actions:[{type:'open_lesson',label:'No index'}]})"),e=>e.code==="AI_RESPONSE_INVALID");
});

test("Phase 8 adaptive revision uses strictly real evaluated results without invented stats and guides reassessment/progression",async()=>{
 const run=finalRequestHarness({});
 run(`room={kind:'folder',id:'acc-1',name:'Financial Accounting'};
  state.plan={id:'c-acc',subject:'Financial Accounting',format:'Journal entries and ledger paper',lessons:[
   {title:'Double-Entry Ledgers',chapter:'Unit 1',difficulty:'Foundation',topics:['Debits','Credits'],refs:[]},
   {title:'Trial Balance',chapter:'Unit 2',difficulty:'Intermediate',topics:['Trial Balance'],refs:[]}
  ]};
  state.tests['lesson-0']={id:'c-acc/lesson-0',title:'Lesson 1 · Ledgers',subject:'Financial Accounting',training:true,questions:[
   {id:'q1',topic:'Debits and Credits',prompt:'Which increases an asset?',type:'single',marks:2,options:['Debit','Credit','Contra','Accrual'],correct:'Debit',model:'Assets increase on the debit side.'},
   {id:'q2',topic:'Journal Entry',prompt:'Record cash sale of R500.',type:'calculation',marks:4,model:'Dr Cash 500 / Cr Sales 500'}
  ]};`);
 assert.equal(run("weakTopicsFromResults().evaluated"),0);
 assert.equal(run("weakTopicsFromResults().weakTopics.length"),0);
 assert.match(run("renderRevision()"),/No evaluated marks yet/);
 // Pending written mark (null) must NOT be treated as a deduction or weak topic.
 run(`state.results['lesson-0']={k:'lesson-0',time:100,answers:{q1:'Debit',q2:'Dr Cash 500'},rows:[
   {key:'q1',earned:2,feedback:'Correct.',model:'Assets increase on debit.',topic:'Debits and Credits'},
   {key:'q2',earned:null,feedback:'Pending.',model:'Dr Cash 500 / Cr Sales 500',topic:'Journal Entry'}
  ],earned:2,max:6,markedMax:2,strengths:[],weaknesses:[],priorities:[],worked:''};`);
 assert.equal(run("weakTopicsFromResults().evaluated"),1);
 assert.equal(run("weakTopicsFromResults().pending"),1);
 assert.equal(run("weakTopicsFromResults().weakTopics.length"),0);
 assert.match(run("renderRevision()"),/All 1 evaluated part\(s\) earned full marks/);
 // Real deduction creates an actual weak topic and unlocks explanation + targeted practice without blocking Lesson 2.
 run(`state.results['lesson-0'].rows[0].earned=0;state.results['lesson-0'].earned=0;
  var lessonReqs=[];contextFor=async()=>({subject:'Financial Accounting',sources:'Ledger rules'});
  ask=async(task,ctx)=>{lessonReqs.push({task,ctx});return {sections:[{title:'Alternative Debit Example',text:'Buying equipment for cash debits Equipment.',kind:'worked_example'}]};};`);
 assert.equal(run("weakTopicsFromResults().weakTopics[0].topic"),"Debits and Credits");
 assert.equal(run("weakTopicsFromResults().weakTopics[0].earned"),0);
 assert.equal(run("weakTopicsFromResults().weakTopics[0].max"),2);
 await run("generateRevisionGuide()");
 assert.equal(run("lessonReqs[0].task"),"lesson");
 assert.equal(run("lessonReqs[0].ctx.revisionMode"),true);
 assert.equal(run("lessonReqs[0].ctx.weakTopics[0].topic"),"Debits and Credits");
 const revHtml=run("renderRevision()");
 assert.match(revHtml,/Marked score: 0 \/ 2/);
 assert.match(revHtml,/Alternative Debit Example/);
 assert.match(revHtml,/data-library="reassess"[^>]*data-k="lesson-0"/);
 assert.match(revHtml,/Lesson 2 · Trial Balance/);
});

test("Phase 8 exam preparation supports all 7 subject-matched modes, quick-MCQ enforcement, atomic failure handling and non-destructive timer",async()=>{
 const run=finalRequestHarness({});
 run(`room={kind:'folder',id:'aws-1',name:'AWS Cloud Practitioner'};
  state.files=[{id:'p1',name:'aws-past-paper.txt',role:'Previous examination',folder:'aws-1'}];
  state.notes='IAM, S3, EC2 pricing';
  state.goal={examDate:'2026-12-01'};
  state.plan={id:'c-aws',subject:'AWS Cloud Practitioner',format:'65 MCQ certification exam, 90 minutes',scope:state.notes,goal:state.goal,lessons:[
   {title:'IAM Foundations',chapter:'Domain 1: Security',difficulty:'Foundation',topics:['IAM'],refs:[]},
   {title:'S3 Storage Classes',chapter:'Domain 2: Technology',difficulty:'Intermediate',topics:['S3'],refs:[]}
  ]};
  contextFor=async()=>({subject:'AWS Cloud Practitioner',scope:state.notes,format:state.plan.format,sources:'AWS guide'});`);
 // Weak-topic revision must refuse when no real marked weaknesses exist.
 await assert.rejects(()=>run("generateExamPrep('weak_topic')"),/No weak topics/);
 assert.equal(run("state.plan.mocks"),undefined);
 // Quick MCQ revision rejects written question on attempt 1 and succeeds on bounded retry.
 run(`var prepCalls=[];
  ask=async(task,ctx)=>{prepCalls.push({task,ctx});
   if(ctx.prepMode==='quick_mcq'&&prepCalls.length===1)return {title:'Bad Quick',questions:[{prompt:'Calculate 2+2.',type:'calculation',marks:1,correct:4}]};
   return {title:ctx.prepMode==='timed_mock'?'AWS 90-Min Timed Mock':'AWS Practice',...(ctx.timeLimitMinutes?{timeLimitMinutes:ctx.timeLimitMinutes}:{}),questions:[
    {prompt:'Which service is serverless compute?',type:'single',marks:1,options:['AWS Lambda','Amazon S3','Amazon RDS','AWS KMS'],correct:'AWS Lambda',model:'Lambda runs functions without servers.'}
   ]};
  };`);
 await run("generateExamPrep('quick_mcq')");
 assert.equal(run("prepCalls.length"),2);
 assert.match(run("prepCalls[1].ctx.retryReason"),/Quick MCQ/);
 assert.equal(run("availableMocks(state.plan).length"),2,"Slot 0 Final mock examination must remain intact");
 assert.equal(run("availableMocks(state.plan)[0].title"),"Final mock examination");
 assert.equal(run("state.tests['mock-1'].prepMode"),"quick_mcq");
 // Timed mock preserves duration and runs non-destructive timer without touching answers.
 await run("generateExamPrep('timed_mock',{minutes:90})");
 assert.equal(run("prepCalls.at(-1).task"),"mock");
 assert.equal(run("prepCalls.at(-1).ctx.examDate"),"2026-12-01");
 assert.equal(run("prepCalls.at(-1).ctx.timeLimitMinutes"),90);
 assert.equal(run("prepCalls.at(-1).ctx.papers[0].id"),"p1");
 assert.equal(run("state.tests['mock-2'].timeLimitMinutes"),90);
 assert.equal(run("examTimers.get(state.tests['mock-2'].id).mins"),90);
 run("state.answers[state.tests['mock-2'].id]={q1:'AWS Lambda'};setExamTimer(state.tests['mock-2'].id,90,'toggle');setExamTimer(state.tests['mock-2'].id,90,'reset');");
 assert.equal(run("state.answers[state.tests['mock-2'].id].q1"),"AWS Lambda","Timer controls must never alter saved answers");
 // Failed generation must not append a broken mock slot.
 run("ask=async()=>{throw Error('Gateway down');};");
 await run("generateExamPrep('chapter_test',{chapterIndex:1})");
 assert.equal(run("availableMocks(state.plan).length"),3,"Failed generation must not leave an empty slot");
 const mocksHtml=run("renderMockExams()");
 for(const label of ["Chapter test","Quick MCQ revision","Practical exercises","Mixed-topic assessment","Difficult-question practice","Weak-topic revision","Timed mock examination","Exam: 2026-12-01"])
  assert.ok(mocksHtml.includes(label),"Missing exam-prep UI element: "+label);
});

test("Phase 9 portable study pack export validates user folders, lessons, assessments, timed mocks and memoranda",async()=>{
 const records=new Map([["m1",{id:"m1",units:[{ref:"Section 1",text:"Award 2 marks for subnet mask and 2 marks for host formula."}]}]]);
 const run=load({
   Materials:{get:async id=>records.get(id)},
   document:{addEventListener(){},querySelector(){return null;}}
 },true);
 run(`room={kind:'folder',id:'net-1',name:'Computer Networks'};sessionKey='folio.room.folder.net-1';
  catalog=freshCatalog();catalog.folders.push({id:'net-1',name:'Computer Networks'});
  state=fresh();
  state.files=[
   {id:'p1',name:'net-paper.txt',role:'Previous examination',folder:'net-1'},
   {id:'m1',name:'net-memo.txt',role:'Marking memorandum',memoFor:'p1',folder:'net-1'}
  ];
  state.plan={id:'c-net',subject:'Computer Networks',format:'60-min MCQ & subnetting',lessons:[
   {title:'IPv4 Subnetting',chapter:'Unit 1',difficulty:'Foundation',topics:['CIDR'],refs:['net-paper.txt']},
   {title:'Routing Protocols',chapter:'Unit 2',difficulty:'Intermediate',topics:['OSPF'],refs:['net-paper.txt']}
  ],mocks:[{title:'Timed Network Mock',prepMode:'timed_mock',timeLimitMinutes:45}]};`);
 // Cannot export before saving at least one lesson.
 await assert.rejects(()=>run("buildPortablePack()"),/Save a lesson/);
 // Save Lesson 1 (with slider visual + assessment) and Lesson 2 (lesson only, no assessment yet) + timed mock.
 run(`state.lessons['lesson-0']={title:'IPv4 Subnetting',chapter:'Unit 1',difficulty:'Foundation',topics:['CIDR'],refs:['net-paper.txt'],sections:[
   {title:'CIDR Worked Example',text:'A /30 subnet has 2 usable hosts.',kind:'worked_example'},
   {title:'Host Calculator',text:'Adjust prefix length.',kind:'visual',visual:{type:'slider',title:'IPv4 Hosts',controls:[{id:'p',label:'Prefix',min:24,max:30,step:1,value:30}],outputs:[{label:'Usable',expr:'pow(2, 32 - p) - 2',decimals:0}]}}
  ]};
  state.lessons['lesson-1']={title:'Routing Protocols',chapter:'Unit 2',difficulty:'Intermediate',topics:['OSPF'],refs:['net-paper.txt'],sections:[{title:'OSPF',text:'Link-state routing.'}]};
  state.tests['lesson-0']={id:'c-net/lesson-0',subject:'Computer Networks',title:'Lesson 1 · IPv4 Subnetting',training:true,questions:[
   {id:'q1',type:'single',prompt:'Usable hosts in /30?',options:['2','4','6','8'],correct:'2',marks:2,model:'2^2 - 2 = 2.',distractors:{'4':'Includes network and broadcast.'}},
   {id:'q2',type:'calculation',prompt:'Compute usable hosts in /29.',marks:2,correct:6,model:'2^3 - 2 = 6.'}
  ]};
  state.tests.mock={id:'c-net/mock',subject:'Computer Networks',title:'Timed Network Mock',training:true,prepMode:'timed_mock',timeLimitMinutes:45,questions:[
   {id:'mq1',type:'single',prompt:'Which layer routes IP packets?',options:['Network','Transport','Data Link','Physical'],correct:'Network',marks:1,model:'Layer 3 routes packets.'}
  ]};`);
 const exported=await run("buildPortablePack()");
 assert.equal(exported.schema,"folio-pack-v1");
 assert.equal(exported.subject,"Computer Networks");
 assert.equal(exported.lessons.length,2);
 assert.equal(exported.lessons[0].questions.length,2);
 assert.equal(exported.lessons[1].questions,undefined);
 assert.equal(exported.mocks.length,1);
 assert.equal(exported.mocks[0].timeLimitMinutes,45);
 assert.equal(exported.memos.length,1);
 assert.equal(exported.memos[0].name,"net-memo.txt");
 assert.equal(exported.memos[0].linkedTest,"net-paper.txt");
 assert.match(exported.memos[0].text,/Award 2 marks/);
 // Re-validating with schemaPack accepts exported packs with or without mocks, while rejecting invalid time limits or memoranda.
 assert.equal(run(`schemaPack(${JSON.stringify(exported)}).subject`),"Computer Networks");
 assert.equal(run(`schemaPack(${JSON.stringify({...exported,mocks:[]})}).mocks.length`),0);
 assert.throws(()=>run(`schemaPack(${JSON.stringify({...exported,mocks:[{...exported.mocks[0],timeLimitMinutes:2}]})})`),/time limit/);
 assert.throws(()=>run(`schemaPack(${JSON.stringify({...exported,memos:[{name:"",text:"bad"}]})})`),/memoranda/);
 // Importing the exported pack offline preserves timed mock metadata and fails cleanly on lesson without saved assessment.
 run(`state=fresh();state.plan={...${JSON.stringify(exported)},id:'pack-imported',offline:true};state.current=1;`);
 await assert.rejects(()=>run("ensureTest(studyRequest(1))"),/No saved assessment/);
 await run("ensureTest(studyRequest(2,0))");
 assert.equal(run("state.tests.mock.timeLimitMinutes"),45);
 assert.equal(run("state.tests.mock.training"),true);
});

test("Phase 9 distinguishes Live AI vs Offline ready features, surfaces memoranda and handles offline/exhausted-credit errors cleanly",async()=>{
 const run=load({
   navigator:{onLine:false},
   window:{parent:{requestFolioTutor:async()=>{throw Error("Failed to fetch");}}},
   document:{addEventListener(){},querySelector(){return null;}}
 },true);
 await assert.rejects(()=>run("ask('chat',{})"),e=>e.code==="AI_OFFLINE"&&/Offline\. Live AI needs a connection/.test(e.message));
 // Verify Live AI vs Offline ready indicators and memoranda across Overview, Roadmap, Teach, Mock Exams, Revision, Chat, Results.
 run(`room={kind:'folder',id:'f1',name:'Cloud Security'};sessionKey='folio.room.folder.f1';
  catalog=freshCatalog();catalog.folders.push({id:'f1',name:'Cloud Security'});
  catalog.files.push({id:'m1',name:'security-memo.txt',role:'Marking memorandum',folder:'f1'});
  state=fresh();state.files=visibleFiles();
  state.plan={id:'c1',subject:'Cloud Security',format:'MCQ + Lab',lessons:[
   {title:'IAM Policies',difficulty:'Easy',topics:['IAM'],refs:[]},
   {title:'KMS Keys',difficulty:'Hard',topics:['KMS'],refs:[]}
  ]};
  state.lessons['lesson-0']={title:'IAM Policies',difficulty:'Easy',topics:['IAM'],refs:[],sections:[{title:'IAM',text:'Least privilege.'}]};
  state.tests['lesson-0']={id:'c1/lesson-0',subject:'Cloud Security',title:'Lesson 1 · IAM Policies',training:true,questions:[
   {id:'q1',type:'single',prompt:'Pick least privilege.',options:['Scoped policy','Admin *','Root key','No MFA'],correct:'Scoped policy',marks:2,model:'Scope permissions.'},
   {id:'q2',type:'programming',prompt:'Write an IAM policy JSON.',marks:3,model:'Allow s3:GetObject.'}
  ]};
  attemptRows=[{id:'attempt/folio.room.folder.f1/a1',scope:sessionKey,k:'lesson-0',time:100,test:unsignedTest(state.tests['lesson-0']),answers:{q1:'Admin *',q2:'{}'},result:{k:'lesson-0',time:100,answers:{q1:'Admin *',q2:'{}'},earned:0,max:5,markedMax:2,rows:[{key:'q1',earned:0,feedback:'Wrong.',model:'Scope permissions.'},{key:'q2',earned:null,feedback:'Pending.',model:'Allow s3:GetObject.'}],strengths:[],weaknesses:['Q1'],priorities:['Revise Q1'],worked:''}}];
  historyOwner={scope:sessionKey,workspace:state};
  state.results['lesson-0']=attemptRows[0].result;state.selectedAttempt=attemptRows[0].id;`);
 const ov=run("renderOverview()");
 assert.match(ov,/data-library="export-pack"/);
 assert.match(ov,/data-ai-mode="offline"/);
 assert.match(ov,/data-ai-mode="live"/);
 assert.match(ov,/1 lesson\(s\), 1 assessment\(s\) offline/);
 const rm=run("renderRoadmap()");
 assert.match(rm,/IAM Policies[\s\S]*data-ai-mode="offline"/);
 assert.match(rm,/KMS Keys[\s\S]*data-ai-mode="live"/);
 assert.match(run("renderLesson()"),/data-ai-mode="offline"/);
 assert.match(run("renderMockExams()"),/data-ai-mode="live"/);
 assert.match(run("renderRevision()"),/data-ai-mode="live"/);
 assert.match(run("renderChat()"),/data-ai-mode="live"/);
 const res=run("historyView()");
 assert.match(res,/Available marking memoranda/);
 assert.match(res,/data-library="open-memo"[^>]*data-id="m1"/);
 assert.match(res,/Retry pending marks \(Live AI\)/);
});

test("Phase 10 deduplicates unchanged revision guides, skips offline/cached prefetch, resets upload inputs and exposes accessible status states",async()=>{
 const listeners={},savedWrites=[];
 let savedText="Saved on this device",mainBusy=null;
 const savedNode={
  parentElement:{classList:{toggle(){}}},
  get textContent(){return savedText;},
  set textContent(v){savedWrites.push(v);savedText=v;}
 };
 const mainNode={
  innerHTML:"",
  setAttribute(k,v){if(k==="aria-busy")mainBusy=v;},
  querySelectorAll(){return [];}
 };
 const run=load({
  URLSearchParams,
  navigator:{onLine:true},
  localStorage:{getItem(){return null;},setItem(){}},
  location:{hash:"#kind=folder&id=f1&tab=revision"},
  document:{
   body:{dataset:{}},
   addEventListener(type,fn){(listeners[type]||(listeners[type]=[])).push(fn);},
   querySelector(s){
    if(s==="#saved")return savedNode;
    if(s==="#main")return mainNode;
    if(s==="#destination")return {value:"f1"};
    return null;
   },
   querySelectorAll(){return [];}
  },
  Materials:{get:async()=>null,put:async()=>{}}
 },true);
 run(`room={kind:'folder',id:'f1',name:'Systems'};sessionKey='folio.room.folder.f1';tab='revision';
  catalog=freshCatalog();catalog.folders.push({id:'f1',name:'Systems'});
  catalogChecked=true;storageOK=true;state=fresh();
  state.plan={id:'c1',subject:'Systems',format:'Exam',lessons:[
   {title:'Processes',difficulty:'Easy',topics:['Processes'],refs:[]},
   {title:'Threads',difficulty:'Medium',topics:['Threads'],refs:[]}
  ]};
  state.tests['lesson-0']={id:'c1/lesson-0',subject:'Systems',title:'Lesson 1',training:true,questions:[
   {id:'q1',type:'single',prompt:'Pick true.',options:['A','B','C','D'],correct:'A',marks:2,model:'A.'}
  ]};
  state.results['lesson-0']={k:'lesson-0',time:10,answers:{q1:'B'},earned:0,max:2,markedMax:2,rows:[{key:'q1',earned:0,feedback:'Wrong.',model:'A.',topic:'Processes'}],strengths:[],weaknesses:['Q1'],priorities:['Revise'],worked:''};
  var aiCalls=0,prefetches=0;
  contextFor=async()=>({sources:'Processes text'});
  ask=async()=>{aiCalls++;return {sections:[{title:'Processes recap',text:'Alternative worked example.'}]};};
  updateOutlier=()=>{};paintReader=()=>{};`);
 // Roadmap exposes semantic stage attributes for clear status styling.
 assert.match(run("renderRoadmap()"),/data-lesson-state="lesson-0" data-stage="marked"/);
 // updateSaved avoids redundant DOM textContent writes when status is unchanged.
 run("updateSaved();updateSaved();");
 assert.equal(savedWrites.length,0);
 // Real render() reflects aria-busy on #main during busy operations.
 run("busy='Working…';render();");
 assert.equal(mainBusy,"true");
 run("busy='';render();");
 assert.equal(mainBusy,"false");
 // generateRevisionGuide reuses cached guide for unchanged weak topics without duplicate AI calls.
 await run("generateRevisionGuide()");
 assert.equal(run("aiCalls"),1);
 await run("generateRevisionGuide()");
 assert.equal(run("aiCalls"),1);
 // Changing weak-topic results triggers regeneration for the updated weaknesses.
 run("state.results['lesson-0'].rows[0].topic='Scheduling';");
 await run("generateRevisionGuide()");
 assert.equal(run("aiCalls"),2);
 // finishGrade skips background prefetch when offline or when next lesson is already cached.
 run(`ensureLesson=async()=>{prefetches++;};change=()=>{};message=()=>{};save=()=>{};
  state.lessons['lesson-1']={title:'Threads',sections:[{title:'T',text:'Cached.'}]};
  var att={id:'attempt/folio.room.folder.f1/a1',scope:sessionKey,k:'lesson-0',time:20,test:unsignedTest(state.tests['lesson-0']),answers:{q1:'A'}};
  var rows=[{key:'q1',earned:2,feedback:'Correct.',model:'A.'}];
  var ins={strengths:[],weaknesses:[],priorities:[],worked:''};`);
 await run("finishGrade(att,rows,ins)");
 assert.equal(run("prefetches"),0);
 run("delete state.lessons['lesson-1'];navigator.onLine=false;");
 await run("finishGrade(att,rows,ins,att.result)");
 assert.equal(run("prefetches"),0);
 // Upload and pack-import file inputs clear their value so re-selecting a fixed file fires change.
 run("addFiles=async()=>{};importPack=async()=>{};");
 for(const id of ["library-upload","sds-upload","folder-upload","import-pack"]){
  const el={id,dataset:{},value:"C:\\fakepath\\retry.txt",files:[{name:"retry.txt"}]};
  for(const fn of listeners.change||[])fn({target:el});
  assert.equal(el.value,"",id+" must clear value for retry");
 }
});

test("Phase 12 per-user namespacing isolates User A/B, preserves owner SDS600, enforces 16MB cap and supports Flag Issue & Account",async()=>{
 const store=new Map();
 const ls={
  get length(){return store.size;},
  key(i){return [...store.keys()][i]??null;},
  getItem(k){return store.has(k)?store.get(k):null;},
  setItem(k,v){store.set(k,String(v));},
  removeItem(k){store.delete(k);}
 };
 store.set("folio.library.v2",JSON.stringify({files:[],folders:[{id:"sds600-study-materials",name:"SDS600 · Statistics for Data Science"}],packs:[],legacy:false}));
 store.set("folio.room.pack.sds600-training",JSON.stringify({view:"roadmap",ready:true,notes:"Owner SDS600 note",current:0,lessons:{},tests:{},results:{},pendingByTest:{},retakeFromByTest:{},chats:[]}));
 store.set("folio.exam-workspace.v1",JSON.stringify({plan:{subject:"Legacy V1",lessons:[]},files:[],chats:[]}));
 const idbDbs=new Map();
 let curDb="folio-tutor-materials";
 const idbStore=name=>{if(!idbDbs.has(name))idbDbs.set(name,new Map());return idbDbs.get(name);};
 const mainEl={innerHTML:"",querySelectorAll(){return [];},setAttribute(){}};
 const run=load({localStorage:ls,URLSearchParams,navigator:{onLine:true},location:{hash:""},history:{replaceState(){}},document:{body:{dataset:{}},addEventListener(){},querySelector(s){return s==="#main"?mainEl:null;},querySelectorAll(){return [];}},Materials:{
  setDatabase(n){curDb=n||"folio-tutor-materials";},
  getDatabase(){return curDb;},
  async get(id){return idbStore(curDb).get(id);},
  async put(doc){idbStore(curDb).set(doc.id,doc);},
  async add(doc){if(idbStore(curDb).has(doc.id))throw Error("exists");idbStore(curDb).set(doc.id,doc);},
  async remove(id){idbStore(curDb).delete(id);},
  async getAll(){return [...idbStore(curDb).values()];},
  async attemptKeys(scope){return [...idbStore(curDb).keys()].filter(k=>k.startsWith("attempt/"+scope+"/"));},
  async readFromDatabase(n){return [...idbStore(n).values()];},
  async read(){return [{ref:"Section 1",text:"Sample"}];}
 }},true);
 // 1. Non-owner beta User B starts completely clean: no SDS600, no legacy v1, isolated DB.
 run(`setFolioUser({id:"user-b",email:"b@example.com",isOwner:false,allowed:true});`);
 assert.equal(run("catalogKey"),"folio.u.user-b.library.v2");
 assert.equal(curDb,"folio-tutor-materials-user-b");
 assert.equal(run("catalog.folders.length"),0,"User B must not inherit owner SDS600 or legacy v1");
 const emptyHtml=run("renderSubjectFolders()");
 assert.match(emptyHtml,/Create Subject Folder/);
 assert.match(emptyHtml,/Load SDS600 demo course/);
 // 2. Owner User A migrates legacy SDS600 non-destructively into owner namespace.
 run(`setFolioUser({id:"owner-a",email:"owner@example.com",isOwner:true,allowed:true});`);
 assert.equal(run("catalogKey"),"folio.u.owner-a.library.v2");
 assert.equal(curDb,"folio-tutor-materials-owner-a");
 assert.equal(run("catalog.folders.some(f=>f.id==='sds600-study-materials')"),true,"Owner must keep SDS600 folder");
 assert.equal(JSON.parse(store.get("folio.u.owner-a.room.pack.sds600-training")).notes,"Owner SDS600 note");
 assert.ok(store.has("folio.library.v2"),"Original un-namespaced owner record must remain intact");
 // 3. Client 16 MB upload guardrail & unsupported format rejection.
 await assert.rejects(
  ()=>run(`registerUpload({file:{name:"huge.pdf",size:17*1024*1024},meta:{id:"u1",name:"huge.pdf",role:"Study guide",folder:""},units:null,stored:false},catalog)`),
  /16 MB per-file limit/
 );
 await assert.rejects(
  ()=>run(`registerUpload({file:{name:"bad.exe",size:100},meta:{id:"u2",name:"bad.exe",role:"Study guide",folder:""},units:null,stored:false},catalog)`),
  /Unsupported file/
 );
 // 4. AI_DAILY_LIMIT error classification.
 const dailyErr=run(`bridgeFailure({ok:false,code:"AI_DAILY_LIMIT",dailyLimit:{used:50,limit:50}})`);
 assert.equal(dailyErr.code,"AI_DAILY_LIMIT");
 assert.match(dailyErr.message,/50\/50/);
 // 5. Account modal & Flag Issue button rendering.
 const acctHtml=run("renderAccountModal()");
 assert.match(acctHtml,/owner@example\.com/);
 assert.match(acctHtml,/Change password/);
 assert.match(acctHtml,/Export all data \(JSON\)/);
 assert.match(run("assessmentTools()"),/Flag Issue/);
});
