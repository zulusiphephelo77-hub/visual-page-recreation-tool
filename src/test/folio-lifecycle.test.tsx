import { StrictMode } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthChangeEvent, Session } from "@supabase/supabase-js";

const mocks = vi.hoisted(() => ({
  tutor: vi.fn(),
  checkBetaEmail: vi.fn(),
  getBetaSessionStatus: vi.fn(),
  subscribe: vi.fn(),
  unsubscribe: vi.fn(),
  getSession: vi.fn(),
  signInWithPassword: vi.fn(),
  signOut: vi.fn(),
  updateUser: vi.fn(),
  navigate: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: unknown) => options,
  useNavigate: () => mocks.navigate,
  Link: ({to,children}:{to:string;children:React.ReactNode}) => <a href={to}>{children}</a>,
}));
vi.mock("@/lib/exam-tutor.functions", () => ({ tutorRequest: mocks.tutor }));
vi.mock("@/lib/folio-beta.functions", () => ({
  checkBetaEmail: mocks.checkBetaEmail,
  getBetaSessionStatus: mocks.getBetaSessionStatus,
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: {
    onAuthStateChange: mocks.subscribe,
    getSession: mocks.getSession,
    signInWithPassword: mocks.signInWithPassword,
    signOut: mocks.signOut,
    updateUser: mocks.updateUser,
  }},
}));
vi.mock("sonner", () => ({toast:{error:mocks.toastError,success:mocks.toastSuccess}}));

import { TutorWorkspace } from "@/routes/index";
import { SignIn } from "@/routes/auth";
import { ResetPasswordPage } from "@/routes/reset-password";
import { subscribeFolioAuth } from "@/lib/folio-auth-lifecycle";
import { setFolioAuthSession } from "@/lib/folio-auth-state";

const session = (id:string) => ({user:{id}} as Session);
let callback:(event:AuthChangeEvent,session:Session|null)=>void;
beforeEach(()=>{
  vi.resetAllMocks();
  mocks.subscribe.mockImplementation(fn=>{
    callback=fn;
    return {data:{subscription:{unsubscribe:mocks.unsubscribe}}};
  });
  mocks.getSession.mockResolvedValue({data:{session:session("learner")},error:null});
  mocks.signInWithPassword.mockResolvedValue({error:null});
  mocks.signOut.mockResolvedValue({error:null});
  mocks.checkBetaEmail.mockResolvedValue({allowed:true});
  mocks.getBetaSessionStatus.mockResolvedValue({ok:true,allowed:true,isOwner:false,dailyCap:100});
  mocks.updateUser.mockResolvedValue({error:null});
  mocks.navigate.mockResolvedValue(undefined);
  setFolioAuthSession(null);
});
afterEach(()=>{cleanup();setFolioAuthSession(null);delete window.requestFolioTutor;delete window.folioHost;});
function emit(event:AuthChangeEvent,value:Session|null){
  act(()=>callback(event,value));
}
function fillPasswords(){
  fireEvent.change(screen.getByLabelText("New password"),{target:{value:"example-password"}});
  fireEvent.change(screen.getByLabelText("Confirm new password"),{target:{value:"example-password"}});
}
function clickSave(){
  fireEvent.click(screen.getByRole("button",{name:"Save new password"}));
}
describe("hosted Folio lifecycle",()=>{
  it("mounts the study iframe without touching auth and owns its bridge through StrictMode",async()=>{
    mocks.subscribe.mockImplementation(()=>{throw Error("auth unavailable");});
    const mounted=render(<StrictMode><TutorWorkspace/></StrictMode>);
    expect(screen.getByTitle("Folio exam tutor workspace")).toHaveAttribute("src","/exam-tutor/index.html");
    expect(mocks.subscribe).not.toHaveBeenCalled();
    const bridge=window.requestFolioTutor!;
    expect(typeof bridge).toBe("function");
    mounted.unmount();
    expect(window.requestFolioTutor).toBeUndefined();
    await expect(bridge({data:{task:"chat",context:"{}"}})).rejects.toThrow("no longer active");
    expect(mocks.tutor).not.toHaveBeenCalled();
  });
  it("does not delete a replacement bridge when the old visit unmounts",()=>{
    const first=render(<TutorWorkspace/>);
    const old=window.requestFolioTutor;
    const second=render(<TutorWorkspace/>);
    const next=window.requestFolioTutor;
    expect(next).not.toBe(old);
    first.unmount();
    expect(window.requestFolioTutor).toBe(next);
    second.unmount();
    expect(window.requestFolioTutor).toBeUndefined();
  });
  it("discards an outstanding bridge response after disposal",async()=>{
    let complete!:(value:unknown)=>void;
    mocks.tutor.mockImplementation(()=>new Promise(resolve=>{complete=resolve;}));
    const mounted=render(<TutorWorkspace/>);
    const pending=window.requestFolioTutor!({data:{task:"chat",context:"{}"}});
    await waitFor(()=>expect(mocks.tutor).toHaveBeenCalledOnce());
    mounted.unmount();
    complete({ok:true,content:"{}"});
    await expect(pending).rejects.toThrow("no longer active");
  });
  it("does not dispatch a tutor RPC when the workspace closes during deferred loading",async()=>{
    const mounted=render(<TutorWorkspace/>);
    const pending=window.requestFolioTutor!({data:{task:"chat",context:"{}"}});
    mounted.unmount();
    await expect(pending).rejects.toThrow("no longer active");
    expect(mocks.tutor).not.toHaveBeenCalled();
  });
  it("isolates auth initialization failure and ignores callbacks after unsubscribe",()=>{
    mocks.subscribe.mockImplementationOnce(()=>{throw Error("missing configuration");});
    const listener=vi.fn(),unavailable=vi.fn();
    const stop=subscribeFolioAuth(listener,unavailable);
    expect(unavailable).toHaveBeenCalledOnce();
    stop();
    const dispose=subscribeFolioAuth(listener,unavailable);
    callback("SIGNED_IN",session("learner"));
    expect(listener).toHaveBeenCalledOnce();
    dispose();
    callback("SIGNED_OUT",null);
    expect(listener).toHaveBeenCalledOnce();
    expect(mocks.unsubscribe).toHaveBeenCalledOnce();
  });
  it("clears password readiness and sensitive input on sign-out or account change",()=>{
    render(<ResetPasswordPage/>);
    expect(screen.queryByLabelText("New password")).not.toBeInTheDocument();
    emit("PASSWORD_RECOVERY",session("learner"));
    fillPasswords();
    emit("SIGNED_OUT",null);
    expect(screen.queryByLabelText("New password")).not.toBeInTheDocument();
    emit("SIGNED_IN",session("another"));
    expect(screen.getByLabelText("New password")).toHaveValue("");
    expect(screen.getByLabelText("Confirm new password")).toHaveValue("");
  });
  it("does not update a password after the recovery session expires",async()=>{
    render(<ResetPasswordPage/>);
    emit("PASSWORD_RECOVERY",session("learner"));
    fillPasswords();
    mocks.getSession.mockResolvedValue({data:{session:null},error:null});
    clickSave();
    await waitFor(()=>expect(screen.getByRole("status")).toHaveTextContent("session expired"));
    expect(mocks.updateUser).not.toHaveBeenCalled();
    expect(mocks.navigate).not.toHaveBeenCalled();
  });
  it("reports rejected password updates and allows retry",async()=>{
    render(<ResetPasswordPage/>);
    emit("PASSWORD_RECOVERY",session("learner"));
    fillPasswords();
    mocks.updateUser.mockRejectedValueOnce(Error("network unavailable"));
    clickSave();
    await waitFor(()=>expect(mocks.toastError).toHaveBeenCalledWith(expect.stringContaining("unavailable")));
    await waitFor(()=>expect(screen.getByRole("button",{name:"Save new password"})).toBeEnabled());
    clickSave();
    await waitFor(()=>expect(mocks.navigate).toHaveBeenCalledWith({to:"/",replace:true}));
    expect(mocks.updateUser).toHaveBeenCalledTimes(2);
  });
  it("ignores stale password-update success following an account change",async()=>{
    let complete!:(value:unknown)=>void;
    mocks.updateUser.mockImplementation(()=>new Promise(resolve=>{complete=resolve;}));
    render(<ResetPasswordPage/>);
    emit("PASSWORD_RECOVERY",session("learner"));
    fillPasswords();
    clickSave();
    await waitFor(()=>expect(mocks.updateUser).toHaveBeenCalledOnce());
    emit("SIGNED_IN",session("different"));
    await act(async()=>complete({error:null}));
    expect(mocks.toastSuccess).not.toHaveBeenCalled();
    expect(mocks.navigate).not.toHaveBeenCalled();
    expect(screen.getByLabelText("New password")).toHaveValue("");
  });
  it("keeps an exit to local study available when account recovery cannot initialize",()=>{
    mocks.subscribe.mockImplementation(()=>{throw Error("unavailable");});
    render(<ResetPasswordPage/>);
    expect(screen.getByRole("status")).toHaveTextContent("unavailable");
    expect(screen.getByRole("link",{name:"Continue studying"})).toHaveAttribute("href","/");
  });
});

describe("hosted browser cooldown coordination",()=>{
  // Separate channel instances model independent same-origin tab bridges.
  class TabChannel {
    static peers=new Set<TabChannel>();
    onmessage:((event:{data:unknown})=>void)|null=null;
    constructor(readonly name:string){TabChannel.peers.add(this);}
    postMessage(data:unknown){
      for(const peer of TabChannel.peers)
        if(peer!==this && peer.name===this.name)peer.onmessage?.({data:structuredClone(data)});
    }
    close(){TabChannel.peers.delete(this);}
  }
  it("shares bounded gateway notices with open and newly mounted tabs, expires without auto RPC",async()=>{
    vi.stubGlobal("BroadcastChannel",TabChannel);
    const start=Date.now(),clock=vi.spyOn(Date,"now").mockReturnValue(start);
    try{
      const first=render(<TutorWorkspace/>),a=window.requestFolioTutor!;
      const second=render(<TutorWorkspace/>),b=window.requestFolioTutor!;
      const args={data:{task:"chat" as const,context:"private learner text"}};
      mocks.tutor.mockResolvedValueOnce({ok:false,code:"AI_CREDITS_EXHAUSTED",error:"Exhausted",gatewayCooldown:{code:"AI_CREDITS_EXHAUSTED",until:start+300000}});
      await expect(a(args)).resolves.toMatchObject({ok:false,code:"AI_CREDITS_EXHAUSTED"});
      await expect(b(args)).resolves.toMatchObject({ok:false,code:"AI_CREDITS_EXHAUSTED"});
      const third=render(<TutorWorkspace/>),c=window.requestFolioTutor!;
      await expect(c(args)).resolves.toMatchObject({ok:false,code:"AI_CREDITS_EXHAUSTED"});
      expect(mocks.tutor).toHaveBeenCalledTimes(1);
      clock.mockReturnValue(start+300001);
      expect(mocks.tutor).toHaveBeenCalledTimes(1);
      mocks.tutor.mockResolvedValueOnce({ok:true,content:"{}"});
      await expect(c(args)).resolves.toMatchObject({ok:true});
      expect(mocks.tutor).toHaveBeenCalledTimes(2);
      third.unmount();second.unmount();first.unmount();
      expect(TabChannel.peers.size).toBe(0);
    }finally{cleanup();clock.mockRestore();vi.unstubAllGlobals();}
  });
  it("ignores account rate limits and malformed notices; disposed requests do not broadcast",async()=>{
    vi.stubGlobal("BroadcastChannel",TabChannel);
    try{
      const first=render(<TutorWorkspace/>),a=window.requestFolioTutor!;
      const second=render(<TutorWorkspace/>),b=window.requestFolioTutor!;
      const args={data:{task:"chat" as const,context:"{}"}};
      mocks.tutor.mockResolvedValueOnce({ok:false,code:"AI_RATE_LIMIT",error:"Account limit"});
      await a(args);
      const rogue=new TabChannel("folio-gateway-cooldown-v1");
      rogue.postMessage({type:"block",block:{code:"AI_RATE_LIMIT",until:Date.now()+3600000}});
      rogue.postMessage({type:"block",block:{code:"AI_UNAUTHORISED",until:Date.now()+10000}});
      mocks.tutor.mockResolvedValueOnce({ok:true,content:"{}"});
      await expect(b(args)).resolves.toMatchObject({ok:true});
      let finish!:(value:unknown)=>void;
      mocks.tutor.mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));
      const pending=a(args);
      await waitFor(()=>expect(mocks.tutor).toHaveBeenCalledTimes(3));
      first.unmount();
      finish({ok:false,code:"AI_RATE_LIMIT",gatewayCooldown:{code:"AI_RATE_LIMIT",until:Date.now()+60000}});
      await expect(pending).rejects.toThrow("no longer active");
      mocks.tutor.mockResolvedValueOnce({ok:true,content:"{}"});
      await expect(b(args)).resolves.toMatchObject({ok:true});
      expect(mocks.tutor).toHaveBeenCalledTimes(4);
      rogue.close();second.unmount();
    }finally{cleanup();TabChannel.peers.clear();vi.unstubAllGlobals();}
  });
});

describe("Phase 12 private beta auth gating and daily AI cap banner",()=>{
  it("displays private beta notice on /auth and blocks unlisted emails before Supabase sign-in",async()=>{
    mocks.checkBetaEmail.mockResolvedValueOnce({allowed:false,message:"Folio is currently in private beta (invite only)."});
    render(<SignIn/>);
    expect(screen.getByText(/private beta \(invite only\)/i)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Email"),{target:{value:"unlisted@example.com"}});
    fireEvent.change(screen.getByLabelText("Password"),{target:{value:"secret123"}});
    fireEvent.click(screen.getByRole("button",{name:"Sign in"}));
    await waitFor(()=>expect(screen.getByRole("status")).toHaveTextContent(/private beta \(invite only\)/i));
    expect(mocks.signInWithPassword).not.toHaveBeenCalled();

    mocks.checkBetaEmail.mockResolvedValueOnce({allowed:true});
    fireEvent.change(screen.getByLabelText("Email"),{target:{value:"invited@example.com"}});
    fireEvent.click(screen.getByRole("button",{name:"Sign in"}));
    await waitFor(()=>expect(mocks.signInWithPassword).toHaveBeenCalledWith({email:"invited@example.com",password:"secret123"}));
  });
  it("shows a daily AI cap status banner for User A and clears it when switching to User B",async()=>{
    act(()=>setFolioAuthSession({user:{id:"user-a",email:"a@example.com"}} as Session));
    const mounted=render(<TutorWorkspace/>);
    const resetAt=Date.now()+3600000;
    mocks.tutor.mockResolvedValueOnce({ok:false,code:"AI_DAILY_LIMIT",error:"Cap reached",dailyLimit:{userId:"user-a",used:5,limit:5,resetAt}});
    const args={data:{task:"chat" as const,context:"{}"}};
    await expect(window.requestFolioTutor!(args)).resolves.toMatchObject({ok:false,code:"AI_DAILY_LIMIT"});
    await waitFor(()=>expect(screen.getByRole("status")).toHaveTextContent(/Daily AI request cap reached \(5\/5\)/));
    // Subsequent call for User A is blocked locally without hitting server RPC.
    await expect(window.requestFolioTutor!(args)).resolves.toMatchObject({ok:false,code:"AI_DAILY_LIMIT"});
    expect(mocks.tutor).toHaveBeenCalledTimes(1);
    // Switching to User B clears User A's daily cap banner and permits User B.
    act(()=>setFolioAuthSession({user:{id:"user-b",email:"b@example.com"}} as Session));
    await waitFor(()=>expect(screen.queryByText(/Daily AI request cap reached/)).not.toBeInTheDocument());
    mocks.tutor.mockResolvedValueOnce({ok:true,content:JSON.stringify({answer:"Hi B"})});
    await expect(window.requestFolioTutor!(args)).resolves.toMatchObject({ok:true});
    expect(mocks.tutor).toHaveBeenCalledTimes(2);
    mounted.unmount();
  });
});
