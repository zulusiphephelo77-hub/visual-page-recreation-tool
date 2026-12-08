import { StrictMode } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthChangeEvent, Session } from "@supabase/supabase-js";

const mocks = vi.hoisted(() => ({
  tutor: vi.fn(),
  subscribe: vi.fn(),
  unsubscribe: vi.fn(),
  getSession: vi.fn(),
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
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: {
    onAuthStateChange: mocks.subscribe,
    getSession: mocks.getSession,
    updateUser: mocks.updateUser,
  }},
}));
vi.mock("sonner", () => ({toast:{error:mocks.toastError,success:mocks.toastSuccess}}));

import { TutorWorkspace } from "@/routes/index";
import { ResetPasswordPage } from "@/routes/reset-password";
import { subscribeFolioAuth } from "@/lib/folio-auth-lifecycle";

const session = (id:string) => ({user:{id}} as Session);
let callback:(event:AuthChangeEvent,session:Session|null)=>void;
beforeEach(()=>{
  vi.resetAllMocks();
  mocks.subscribe.mockImplementation(fn=>{
    callback=fn;
    return {data:{subscription:{unsubscribe:mocks.unsubscribe}}};
  });
  mocks.getSession.mockResolvedValue({data:{session:session("learner")},error:null});
  mocks.updateUser.mockResolvedValue({error:null});
  mocks.navigate.mockResolvedValue(undefined);
});
afterEach(()=>{cleanup();delete window.requestFolioTutor;});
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
