import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const hooks=vi.hoisted(()=>({middleware:vi.fn(),validator:vi.fn(),handler:vi.fn(),auth:{}}));
vi.mock("@tanstack/react-start",()=>({
 createServerFn:()=>({
  middleware(value:unknown){hooks.middleware(value);return this;},
  inputValidator(value:unknown){hooks.validator(value);return this;},
  handler(value:unknown){hooks.handler(value);return value;}
 })
}));
vi.mock("@/integrations/supabase/auth-middleware",()=>({requireSupabaseAuth:hooks.auth}));
import "@/lib/exam-tutor.functions";

const handler=()=>hooks.handler.mock.calls[0][0];
const validate=()=>hooks.validator.mock.calls[0][0];
const gateway=vi.fn();
beforeEach(()=>{
 gateway.mockReset();
 vi.stubGlobal("fetch",gateway);
 vi.stubEnv("FOLIO_AI_USER_IDS","allowed-user");
 vi.stubEnv("LOVABLE_API_KEY","test-only-key");
});
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();});
describe("Folio server request boundaries",()=>{
 it("registers authentication middleware and rejects unknown tasks",()=>{
  expect(hooks.middleware.mock.calls[0][0]).toEqual([hooks.auth]);
  expect(()=>validate()({task:"arbitrary",context:"{}"})).toThrow();
  expect(()=>validate()({task:"chat",context:"x".repeat(185001)})).toThrow();
  expect(()=>validate()({task:"transcribe",context:"{}",image:"https://example.test/image"})).toThrow();
 });
 it("rejects an authenticated but unlisted account before gateway access",async()=>{
  const result=await handler()({data:{task:"chat",context:"{}"},context:{userId:"other-user"}});
  expect(result).toMatchObject({ok:false,code:"AI_UNAUTHORISED"});
  expect(gateway).not.toHaveBeenCalled();
 });
 it("fails closed with no allowlist",async()=>{
  vi.stubEnv("FOLIO_AI_USER_IDS","");
  expect(await handler()({data:{task:"chat",context:"{}"},context:{userId:"allowed-user"}})).toMatchObject({ok:false,code:"AI_UNAUTHORISED"});
  expect(gateway).not.toHaveBeenCalled();
 });
 it("does not contact gateway without configured credentials",async()=>{
  vi.stubEnv("LOVABLE_API_KEY","");
  expect(await handler()({data:{task:"chat",context:"{}"},context:{userId:"allowed-user"}})).toMatchObject({ok:false,code:"AI_CREDENTIAL_MISSING"});
  expect(gateway).not.toHaveBeenCalled();
 });
 it("rejects incomplete marking data before gateway access",async()=>{
  expect(await handler()({data:{task:"mark",context:"{}"},context:{userId:"allowed-user"}})).toMatchObject({ok:false,code:"AI_REQUEST_INVALID"});
  expect(gateway).not.toHaveBeenCalled();
 });
 it("permits an allowed request through the mocked gateway",async()=>{
  gateway.mockResolvedValue({ok:true,json:async()=>({choices:[{message:{content:JSON.stringify({answer:"Fixture answer"})},finish_reason:"stop"}]})});
  expect(await handler()({data:{task:"chat",context:"{}"},context:{userId:"allowed-user"}})).toMatchObject({ok:true,content:JSON.stringify({answer:"Fixture answer"})});
  expect(gateway).toHaveBeenCalledOnce();
 });
});
