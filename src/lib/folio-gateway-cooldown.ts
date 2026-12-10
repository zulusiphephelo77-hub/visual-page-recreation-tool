// Advisory per-visit cooldown and per-user daily cap shared across same-origin tabs.
type CooldownCode = "AI_CREDITS_EXHAUSTED" | "AI_RATE_LIMIT";
export type GuardCode = CooldownCode | "AI_DAILY_LIMIT";
type Block = {code:CooldownCode;until:number};
export type DailyLimit = {userId:string;used:number;limit:number;resetAt:number};
export type GuardStatus = {blocked:boolean;code:GuardCode|null;until:number|null;dailyUsed:number;dailyLimit:number|null;message:string};
type Options = {userId?:string;dailyCap?:number;onStatusChange?:(status:GuardStatus)=>void};

const duration = {AI_CREDITS_EXHAUSTED:300000,AI_RATE_LIMIT:60000} as const;
const maxDailyWindow = 86460000;
const channelName="folio-gateway-cooldown-v1";

function nextUtcMidnight(now:number):number {
  const d=new Date(now);
  return Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()+1);
}
function readBlock(value:unknown):Block|null {
  if (!value || typeof value!=="object") return null;
  const {code,until}=value as Partial<Block>;
  if ((code!=="AI_CREDITS_EXHAUSTED" && code!=="AI_RATE_LIMIT") ||
      typeof until!=="number" || !Number.isSafeInteger(until)) return null;
  const now=Date.now();
  // Reject malformed, expired or excessive notices; never extend expiry on receipt.
  if (until<=now || until-now>duration[code]) return null;
  return {code,until};
}
function readDaily(value:unknown, fallbackUser:string):DailyLimit|null {
  if (!value || typeof value!=="object") return null;
  const {userId,used,limit,resetAt}=value as Partial<DailyLimit>;
  const owner=typeof userId==="string" && userId ? userId : fallbackUser;
  if (!owner || typeof used!=="number" || !Number.isSafeInteger(used) || used<0 ||
      typeof limit!=="number" || !Number.isSafeInteger(limit) || limit<1 || limit>10000 ||
      typeof resetAt!=="number" || !Number.isSafeInteger(resetAt)) return null;
  const now=Date.now();
  if (resetAt<=now || resetAt-now>maxDailyWindow) return null;
  return {userId:owner,used,limit,resetAt};
}
export function createFolioGatewayCooldown(options:Options={}) {
  let block:Block|null=null;
  let userId=options.userId||"";
  const dailyByUser=new Map<string,DailyLimit>();
  const configuredCap=typeof options.dailyCap==="number" && Number.isSafeInteger(options.dailyCap) && options.dailyCap>0
    ? options.dailyCap : null;
  let active=true;
  let channel:BroadcastChannel|undefined;
  const activeDaily=():DailyLimit|null=>{
    if (!userId) return null;
    const entry=dailyByUser.get(userId);
    if (!entry) return null;
    if (entry.resetAt<=Date.now()) {dailyByUser.delete(userId);return null;}
    return entry;
  };
  const status=():GuardStatus=>{
    const now=Date.now();
    const daily=activeDaily();
    if (active && block && block.until>now) {
      const secs=Math.max(1,Math.ceil((block.until-now)/1000));
      return {blocked:true,code:block.code,until:block.until,dailyUsed:daily?.used??0,dailyLimit:daily?.limit??configuredCap,
        message:(block.code==="AI_CREDITS_EXHAUSTED"
          ?"Project AI credits are temporarily exhausted. Retry in "
          :"The AI tutor is cooling down after a rate limit. Retry in ")+secs+" seconds; offline study and local MCQ marking remain available."};
    }
    if (active && daily && daily.used>=daily.limit) {
      return {blocked:true,code:"AI_DAILY_LIMIT",until:daily.resetAt,dailyUsed:daily.used,dailyLimit:daily.limit,
        message:"Daily AI request cap reached ("+daily.used+"/"+daily.limit+"). Offline study, saved lessons, and local MCQ marking remain usable; limit resets at midnight UTC."};
    }
    return {blocked:false,code:null,until:null,dailyUsed:daily?.used??0,dailyLimit:daily?.limit??configuredCap,message:""};
  };
  const notify=()=>{
    if (active) options.onStatusChange?.(status());
  };
  const accept=(value:unknown)=>{
    if (!active) return false;
    const next=readBlock(value);
    if (!next || (block && next.until<=block.until)) return false;
    block=next;
    notify();
    return true;
  };
  const acceptDaily=(value:unknown)=>{
    if (!active) return false;
    const next=readDaily(value,userId);
    if (!next || !next.userId) return false;
    const prev=dailyByUser.get(next.userId);
    if (prev && prev.resetAt===next.resetAt && next.used<=prev.used && next.limit===prev.limit) return false;
    dailyByUser.set(next.userId,next);
    if (next.userId===userId) notify();
    return true;
  };
  const send=(message:unknown)=>{
    try {channel?.postMessage(message);}catch{/* advisory only */}
  };
  try {
    if (typeof BroadcastChannel==="function") {
      channel=new BroadcastChannel(channelName);
      channel.onmessage=event=>{
        if (!active || !event.data || typeof event.data!=="object") return;
        if (event.data.type==="sync") {
          if (readBlock(block)) send({type:"block",block});
          const daily=activeDaily();
          if (daily) send({type:"daily",daily});
        } else if (event.data.type==="block") accept(event.data.block);
        else if (event.data.type==="daily") acceptDaily(event.data.daily);
      };
      send({type:"sync"});
    }
  } catch {/* browser can still use its local cooldown and server guard */}
  return {
    setUser(nextUserId:string){
      if (!active || userId===nextUserId) return;
      userId=nextUserId||"";
      notify();
    },
    status,
    blocked(){
      if (!active) return null;
      const now=Date.now();
      if (block && block.until>now) {
        return {ok:false as const,code:block.code,error:"The tutor service is temporarily paused. Retry in "+Math.max(1,Math.ceil((block.until-now)/1000))+" seconds; offline study is still available.",gatewayCooldown:{...block}};
      }
      const daily=activeDaily();
      if (daily && daily.used>=daily.limit) {
        return {ok:false as const,code:"AI_DAILY_LIMIT" as const,error:"Daily AI request limit reached ("+daily.used+"/"+daily.limit+"). Offline study and local MCQ marking remain available.",dailyLimit:{...daily}};
      }
      return null;
    },
    observe(result:unknown){
      if (!active || !result || typeof result!=="object") return;
      const response=result as {ok?:unknown;gatewayCooldown?:unknown;dailyLimit?:unknown};
      if (response.ok===false && accept(response.gatewayCooldown))
        send({type:"block",block});
      if (response.dailyLimit && acceptDaily(response.dailyLimit))
        send({type:"daily",daily:dailyByUser.get(userId)});
      else if (response.ok===true && userId && configuredCap) {
        const now=Date.now(),cur=activeDaily();
        const next:DailyLimit={userId,used:(cur?.used??0)+1,limit:cur?.limit??configuredCap,resetAt:cur?.resetAt??nextUtcMidnight(now)};
        if (acceptDaily(next)) send({type:"daily",daily:next});
      }
    },
    dispose(){
      active=false;
      block=null;
      dailyByUser.clear();
      if (channel) {
        channel.onmessage=null;
        try {channel.close();}catch{/* advisory only */}
      }
    },
  };
}
