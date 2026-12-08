// Advisory per-visit cooldown shared only across same-origin browsing contexts.
type Code = "AI_CREDITS_EXHAUSTED" | "AI_RATE_LIMIT";
type Block = {code:Code;until:number};
const duration = {AI_CREDITS_EXHAUSTED:300000,AI_RATE_LIMIT:60000} as const;
const channelName="folio-gateway-cooldown-v1";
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
export function createFolioGatewayCooldown() {
  let block:Block|null=null;
  let active=true;
  let channel:BroadcastChannel|undefined;
  const accept=(value:unknown)=>{
    if (!active) return false;
    const next=readBlock(value);
    if (!next || (block && next.until<=block.until)) return false;
    block=next;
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
        } else if (event.data.type==="block") accept(event.data.block);
      };
      send({type:"sync"});
    }
  } catch {/* browser can still use its local cooldown and server guard */}
  return {
    blocked(){
      if (!active || !block || block.until<=Date.now()) return null;
      return {ok:false as const,code:block.code,error:"The tutor service is temporarily paused. Retry in "+Math.max(1,Math.ceil((block.until-Date.now())/1000))+" seconds; offline study is still available.",gatewayCooldown:{...block}};
    },
    observe(result:unknown){
      if (!active || !result || typeof result!=="object") return;
      const response=result as {ok?:unknown;gatewayCooldown?:unknown};
      if (response.ok===false && accept(response.gatewayCooldown))
        send({type:"block",block});
    },
    dispose(){
      active=false;
      block=null;
      if (channel) {
        channel.onmessage=null;
        try {channel.close();}catch{/* advisory only */}
      }
    },
  };
}
