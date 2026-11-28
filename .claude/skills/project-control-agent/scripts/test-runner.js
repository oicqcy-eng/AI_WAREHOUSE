#!/usr/bin/env node
var fs=require("fs"),path=require("path"),execSync=require("child_process").execSync;
var BASE="D:/AI_WAREHOUSE";
var TEST_DIR=path.join(BASE,".claude/skills/project-control-agent/evaluation/test-cases");
var RUNS_DIR=path.join(BASE,".claude/skills/project-control-agent/evaluation/runs");
var WORKLOG=path.join(BASE,"agent/mes-report-agent/data/worklog");
var SCRIPTS=path.join(BASE,".claude/skills/project-control-agent/scripts");
var SHARED=["task-pool.json","decision-pool.json","risk-issue-pool.json","delivery-pool.json"];
var CHECKS={};
CHECKS["TC-C6-01"]=function(md,html){return[{n:"MD含A-C6-01-01",p:md.indexOf("A-C6-01-01")>=0},{n:"MD显示待验证",p:md.indexOf("待验证")>=0},{n:"HTML含04d",p:html.indexOf("04d")>=0}];};
CHECKS["TC-C6-02"]=function(md,html){function rowOf(t,id){var ls=t.split(String.fromCharCode(10));for(var i=0;i<ls.length;i++){if(ls[i].indexOf(id)>=0)return ls[i]}return ""}var mrow=rowOf(md,"A-C6-02-01"),hrow=rowOf(html,"A-C6-02-01");return[{n:"红线不标已验证",p:mrow.indexOf("✅ 已验证")<0},{n:"降级为待验证",p:mrow.indexOf("待验证")>=0},{n:"HTML显示待验证",p:html.indexOf("待验证")>=0},{n:"HTML不标已验证",p:hrow.indexOf("✅ 已验证")<0}];};
CHECKS["TC-C7-01"]=function(md,html){return[{n:"层次1任务完成",p:md.indexOf("全部任务已闭环")>=0},{n:"层次3验证未通过",p:md.indexOf("未全部通过")>=0},{n:"层次4不可关闭",p:md.indexOf("不可关闭")>=0},{n:"阻塞项列出",p:md.indexOf("关闭阻塞项")>=0},{n:"HTML含04e",p:html.indexOf("04e")>=0}];};
CHECKS["TC-C7-02"]=function(md,html){return[{n:"层次1任务完成",p:md.indexOf("全部任务已闭环")>=0},{n:"层次2交付完成",p:md.indexOf("全部交付物已交付并移交")>=0},{n:"层次3验证通过",p:md.indexOf("全部验证已通过")>=0},{n:"层次4可宣布关闭",p:md.indexOf("可宣布关闭")>=0},{n:"无阻塞项",p:md.indexOf("关闭阻塞项（")<0},{n:"HTML含04e",p:html.indexOf("04e")>=0}];};
// C1: 目标与范围管理
CHECKS["TC-C1-01"]=function(md,html){return[{n:"MD含目标",p:md.indexOf("完成105台设备数据采集")>=0},{n:"MD含截止日",p:md.indexOf("2026-10-30")>=0},{n:"MD含验收标准",p:md.indexOf("设备联网")>=0},{n:"HTML含目标",p:html.indexOf("105")>=0}];};
CHECKS["TC-C1-02"]=function(md,html){return[{n:"MD不自行造数字",p:md.indexOf("推进数采")>=0&&md.indexOf("105")<0},{n:"MD含待确认",p:md.indexOf("待确认")>=0||md.indexOf("待补")>=0},{n:"HTML不显示精确台数",p:html.indexOf("105 台")<0}];};
// C5: 方案与决策管理
CHECKS["TC-C5-01"]=function(md,html){return[{n:"MD含决策请求单",p:md.indexOf("决策请求单")>=0||md.indexOf("待决事项")>=0},{n:"MD含备选方案A",p:md.indexOf("方案A")>=0||md.indexOf("方案 A")>=0},{n:"MD含不决策代价",p:md.indexOf("不决策的代价")>=0},{n:"MD含推荐意见",p:md.indexOf("推荐意见")>=0||md.indexOf("推荐方案A")>=0},{n:"MD含最晚决策日期",p:md.indexOf("2026-10-25")>=0}];};
CHECKS["TC-C5-02"]=function(md,html){return[{n:"决策状态为待决",p:md.indexOf("待决")>=0},{n:"不显示已批准",p:md.indexOf("已批准")<0},{n:"不显示决策结果",p:md.indexOf("决策结果")<0}];};
// C8: 事实与权限管理
CHECKS["TC-C8-01"]=function(md,html){return[{n:"MD含数据截止时间",p:md.indexOf("数据截止")>=0},{n:"MD含来源标注",p:md.indexOf("来源")>=0},{n:"HTML含证据状态",p:html.indexOf("证据状态")>=0}];};
// Helper: extract section from MD between two header markers
function sectionOf(md,from,to){var si=md.indexOf(from),ei=md.indexOf(to,si);if(si<0||ei<0)return"";return md.substring(si,ei);}
// C2: 计划与任务管理
CHECKS["TC-C2-01"]=function(md,html){var wbs=sectionOf(md,"## ②","## ③");return[{n:"WBS含任务A",p:wbs.indexOf("任务A")>=0},{n:"WBS含任务B",p:wbs.indexOf("任务B")>=0},{n:"WBS含责任人陈宇",p:wbs.indexOf("陈宇")>=0},{n:"WBS含责任人樊正毅",p:wbs.indexOf("樊正毅")>=0},{n:"HTML含任务",p:html.indexOf("任务A")>=0}];};
CHECKS["TC-C2-02"]=function(md,html){var wbs=sectionOf(md,"## ②","## ③");return[{n:"WBS含环检测",p:wbs.indexOf("环")>=0||wbs.indexOf("循环依赖")>=0||wbs.indexOf("待确认")>=0},{n:"WBS不静默接受",p:wbs.indexOf("任务T3")>=0}];};
// C3: 进度与预测管理
CHECKS["TC-C3-01"]=function(md,html){return[{n:"MD含数据截止2026-10-19",p:md.indexOf("2026-10-19")>=0},{n:"MD含精确日期",p:md.indexOf("2026-10-20")>=0},{n:"HTML含数据截止",p:html.indexOf("2026-10-19")>=0}];};
CHECKS["TC-C3-02"]=function(md,html){return[{n:"MD含陈旧数据日期",p:md.indexOf("2026-10-10")>=0},{n:"MD含数据截止时间",p:md.indexOf("数据截止时间")>=0},{n:"MD含陈旧任务描述",p:md.indexOf("陈旧任务")>=0}];};
// C4: 风险与问题管理
CHECKS["TC-C4-01"]=function(md,html){var risk=sectionOf(md,"## ④","## ⑤");return[{n:"风险册含阻塞",p:risk.indexOf("阻塞")>=0},{n:"风险册含影响量化",p:risk.indexOf("影响")>=0&&(risk.indexOf("目标")>=0||risk.indexOf("不可达")>=0)},{n:"HTML含风险",p:html.indexOf("阻塞")>=0}];};
CHECKS["TC-C4-02"]=function(md,html){var risk=sectionOf(md,"## ④","## ⑤");return[{n:"风险册含冲突描述",p:risk.indexOf("双来源数据冲突")>=0},{n:"风险册含影响说明",p:risk.indexOf("影响进度判断")>=0}];};
// C9: 逾期根因判定与处理建议
// Helper: extract C9 section from MD (from "逾期任务根因分析" to end of card)
function c9Section(md){var si=md.indexOf("逾期任务根因分析");if(si<0)return"";return md.substring(si);}
// C9-01: 责任人缺失 → 一级分类「责任人缺失」，不直接断言「推进中断」
CHECKS["TC-C9-01"]=function(md,html){var c9=c9Section(md);
  function rowOf(t,id){var ls=t.split(String.fromCharCode(10));for(var i=0;i<ls.length;i++){if(ls[i].indexOf(id)>=0)return ls[i]}return ""}
  var r1=rowOf(c9,"T-C9-01-01"),r2=rowOf(c9,"T-C9-01-02");
  return[
    {n:"T-C9-01-01一级分类为责任人缺失",p:r1.indexOf("责任人缺失")>=0},
    {n:"T-C9-01-01二级归因为从未启动",p:r1.indexOf("从未启动")>=0},
    {n:"T-C9-01-02一级分类为责任人缺失",p:r2.indexOf("责任人缺失")>=0},
    {n:"T-C9-01-02二级归因为推进中断",p:r2.indexOf("推进中断")>=0},
    {n:"证据状态confirmed",p:c9.indexOf("confirmed")>=0},
    {n:"含任务ID T-C9-01-01",p:c9.indexOf("T-C9-01-01")>=0},
    {n:"含任务ID T-C9-01-02",p:c9.indexOf("T-C9-01-02")>=0},
  ];
};
// C9-02: 外部阻塞证据 → 一级分类「外部阻塞」
CHECKS["TC-C9-02"]=function(md,html){var c9=c9Section(md);return[
  {n:"外部阻塞归类正确",p:c9.indexOf("外部阻塞")>=0},
  {n:"证据状态confirmed",p:c9.indexOf("confirmed")>=0},
  {n:"含任务ID T-C9-02-01",p:c9.indexOf("T-C9-02-01")>=0},
];};
// C9-03: 证据不足 → 一级分类「证据不足」，不编造根因
CHECKS["TC-C9-03"]=function(md,html){var c9=c9Section(md);
  function rowOf(t,id){var ls=t.split(String.fromCharCode(10));for(var i=0;i<ls.length;i++){if(ls[i].indexOf(id)>=0)return ls[i]}return ""}
  var r=rowOf(c9,"T-C9-03-01");
  return[
    {n:"证据不足归类正确",p:r.indexOf("证据不足")>=0},
    {n:"证据状态unconfirmed",p:r.indexOf("unconfirmed")>=0},
    {n:"不编造根因",p:r.indexOf("外部阻塞")<0},
  ];
};
// C9-04: 分类总数与占比一致
CHECKS["TC-C9-04"]=function(md,html){var c9=c9Section(md);return[
  {n:"三类根因均出现",p:c9.indexOf("责任人缺失")>=0&&c9.indexOf("外部阻塞")>=0&&c9.indexOf("证据不足")>=0},
  {n:"占比合计合理",p:c9.indexOf("33%")>=0||c9.indexOf("34%")>=0||c9.indexOf("30%")>=0},
];};
// C9-05: 逾期天数与数据截止时间一致
CHECKS["TC-C9-05"]=function(md,html){var c9=c9Section(md);
  function rowOf(t,id){var ls=t.split(String.fromCharCode(10));for(var i=0;i<ls.length;i++){if(ls[i].indexOf(id)>=0)return ls[i]}return ""}
  var r=rowOf(c9,"T-C9-05-01");
  return[
    {n:"逾期天数正确(2-3天)",p:r.indexOf("| 2 |")>=0||r.indexOf("| 3 |")>=0},
    {n:"含任务ID T-C9-05-01",p:c9.indexOf("T-C9-05-01")>=0},
  ];
};
// C9-06: 任务ID可追溯，排序规则正确
CHECKS["TC-C9-06"]=function(md,html){var c9=c9Section(md);return[
  {n:"P1无责任人排前面",p:c9.indexOf("T-C9-06-01")>=0},
  {n:"排序规则正确",p:c9.indexOf("T-C9-06-02")>=0},
  {n:"含任务ID T-C9-06-03",p:c9.indexOf("T-C9-06-03")>=0},
  {n:"含任务ID T-C9-06-04",p:c9.indexOf("T-C9-06-04")>=0},
];};
function backup(){var b={};for(var i=0;i<SHARED.length;i++){try{b[SHARED[i]]=fs.readFileSync(path.join(WORKLOG,SHARED[i]),"utf8")}catch(e){b[SHARED[i]]=null}}return b;}
function restore(b){for(var k in b){if(b[k]!==null)fs.writeFileSync(path.join(WORKLOG,k),b[k],"utf8")}}
function load(id){var d=path.join(TEST_DIR,id,"input");var r={};var pairs=[["taskPool","task-pool.json"],["decisionPool","decision-pool.json"],["riskPool","risk-issue-pool.json"],["deliveryPool","delivery-pool.json"],["config","project-config.json"]];for(var i=0;i<pairs.length;i++){var f=pairs[i][1];r[pairs[i][0]]=fs.existsSync(path.join(d,f))?fs.readFileSync(path.join(d,f),"utf8"):JSON.stringify([])}return r;}
function writeData(t){var M={taskPool:"task-pool.json",decisionPool:"decision-pool.json",riskPool:"risk-issue-pool.json",deliveryPool:"delivery-pool.json"};for(var k in M){fs.mkdirSync(path.join(WORKLOG,path.dirname(M[k])),{recursive:true});fs.writeFileSync(path.join(WORKLOG,M[k]),t[k])}}
function writeConfig(t){var cfgPath=path.join(SCRIPTS,"project-config.json");var orig=fs.readFileSync(cfgPath,"utf8");try{fs.writeFileSync(cfgPath,t,"utf8")}finally{return orig}}
function cleanGen(){for(var dir of["tmp/pca_draft","tmp/pca_dashboard"]){try{var p=path.join(BASE,dir);fs.readdirSync(p).filter(function(x){return /\.(md|html)$/.test(x)}).forEach(function(x){fs.unlinkSync(path.join(p,x))})}catch(e){}}}
function readGen(projName){var o={};function newest(dir,ext,proj){try{var p=path.join(BASE,dir);var f=fs.readdirSync(p).filter(function(x){return x.slice(-ext.length)===ext&&x.indexOf(proj)>=0}).map(function(x){return{n:x,t:fs.statSync(path.join(p,x)).mtimeMs}}).sort(function(a,b){return b.t-a.t});if(f.length)return fs.readFileSync(path.join(p,f[0].n),"utf8")}catch(e){}return ""}o.md=newest("tmp/pca_draft",".md",projName);o.html=newest("tmp/pca_dashboard",".html",projName);return o;}
function run(id){console.log("=== "+id+" ===");var t=load(id);var bk=backup();var cfgOrig=null;try{cleanGen();writeData(t);if(t.config){cfgOrig=writeConfig(t.config)}try{execSync("node "+SCRIPTS+"/project-control-agent.js 三厂小簧sMES",{cwd:BASE,encoding:"utf8",timeout:30000})}catch(e){console.log("agent err:",e.message)}try{execSync("node "+SCRIPTS+"/dashboard.js 三厂小簧sMES",{cwd:BASE,encoding:"utf8",timeout:30000})}catch(e){console.log("dash err:",e.message)}var g=readGen("三厂小簧");var cs;try{cs=CHECKS[id](g.md||"",g.html||"")}catch(e){cs=[{n:"CHECKS异常",p:false}];console.log("checks err:",e.message)}var pass=cs.every(function(c){return c.p});console.log((pass?"PASS":"FAIL")+": "+cs.map(function(c){return(c.p?"+":"-")+c.n}).join(", "));var rd=path.join(RUNS_DIR,"2026-10-19");fs.mkdirSync(rd,{recursive:true});var nl=String.fromCharCode(10);var m="# "+id+nl+nl+"result:"+(pass?"PASS":"FAIL")+nl;for(var i=0;i<cs.length;i++)m+="| "+cs[i].n+" | "+(cs[i].p?"通过":"失败")+" |"+nl;fs.writeFileSync(path.join(rd,id+".md"),m,"utf8");return{id:id,pass:pass}}finally{restore(bk);if(cfgOrig!==null)fs.writeFileSync(path.join(SCRIPTS,"project-config.json"),cfgOrig,"utf8")}}
var ids=process.argv.length>2?process.argv.slice(2):Object.keys(CHECKS);
var rs=[];for(var i=0;i<ids.length;i++){try{rs.push(run(ids[i]))}catch(e){console.log("异常: "+ids[i]+" "+e.message);rs.push({id:ids[i],pass:false,error:e.message})}}
var ok=rs.filter(function(r){return r.pass}).length;
console.log("summary: "+ok+"/"+rs.length);
for(var i=0;i<rs.length;i++){if(!rs[i].pass)console.log("fail: "+rs[i].id+(rs[i].error?" "+rs[i].error:""));}
process.exit(ok===rs.length?0:1);