// Synthetic study materials for automated testing only. Not production courses.
const single=(prompt,options,correct,model)=>({type:"single",prompt,options,correct,model,marks:2});
export const subjects=[
 {name:"Computer science fixture",file:"stack-notes.txt",marker:"CS_FIXTURE_STACK",
  text:"A stack follows last in, first out (LIFO). Python list append pushes an item; pop removes the last item.",
  topic:"Stack operations",answer:"Last in, first out",questions:[
    single("Which rule does a stack follow?",["First in, first out","Last in, first out","Random removal","Sorted removal"],"Last in, first out","A stack removes its most recently added item first."),
    {type:"programming",prompt:"Create a stack, push 7 and remove it.",marks:3,model:"stack = []\nstack.append(7)\nstack.pop()",rubric:"One mark per operation."}
  ],code:"stack = []\n    stack.append(7)\n",expected:4,max:5},
 {name:"Biology fixture",file:"cell-notes.txt",marker:"BIO_FIXTURE_CELL",
  text:"The cell membrane regulates substances entering and leaving a cell. The nucleus contains genetic material.",
  topic:"Cell structures",answer:"Cell membrane",questions:[
    single("What regulates movement into and out of a cell?",["Nucleus","Cell membrane","Ribosome","Chromosome"],"Cell membrane","The cell membrane regulates transport.")
  ],expected:2,max:2},
 {name:"Accounting fixture",file:"ledger-notes.txt",marker:"ACC_FIXTURE_LEDGER",
  text:"Assets equal liabilities plus equity. If liabilities are 30 and equity is 70, assets are 100.",
  topic:"Accounting equation",answer:"Assets = liabilities + equity",questions:[
    single("Identify the accounting equation.",["Assets = equity - liabilities","Assets = liabilities + equity","Equity = assets + liabilities","Liabilities = assets + equity"],"Assets = liabilities + equity","Assets are financed by liabilities and equity."),
    {type:"calculation",prompt:"Calculate assets when liabilities are 30 and equity is 70.",marks:3,correct:100,model:"30 + 70 = 100."}
  ],calculation:"100",expected:5,max:5},
 {name:"History fixture",file:"archive-notes.txt",marker:"HIST_FIXTURE_ARCHIVE",
  text:"A diary written during an event and a photograph taken during it are primary sources. A later textbook and a later documentary are secondary sources.",
  topic:"Historical sources",answer:"Diary",questions:[
    {type:"multi",prompt:"Select both primary sources described in the notes.",options:["Later textbook","Diary","Later documentary","Contemporary photograph"],correct:["Diary","Contemporary photograph"],marks:2,model:"The diary and contemporary photograph originate from the event."}
  ],multi:["Diary","Contemporary photograph"],expected:2,max:2}
];
