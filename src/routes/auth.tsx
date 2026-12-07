import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
export const Route = createFileRoute("/auth")({head:()=>({meta:[{title:"Sign in · Folio"}]}),component:SignIn});
function SignIn(){
 const navigate=useNavigate();
 const [email,setEmail]=useState(""),[password,setPassword]=useState(""),[busy,setBusy]=useState(false),[status,setStatus]=useState("");
 async function signIn(e:React.FormEvent<HTMLFormElement>){e.preventDefault();if(busy)return;setBusy(true);setStatus("");try{const {error}=await supabase.auth.signInWithPassword({email:email.trim(),password});if(error){setStatus(error.message);return;}await navigate({to:"/",replace:true});}catch{setStatus("Sign-in unavailable. Saved study materials remain available.");}finally{setBusy(false);}}
 async function recover(){if(busy)return;if(!email.trim()){setStatus("Enter your email first.");return;}setBusy(true);try{const {error}=await supabase.auth.resetPasswordForEmail(email.trim(),{redirectTo:window.location.origin+"/reset-password"});setStatus(error?error.message:"If an account exists, check your email.");}catch{setStatus("Recovery unavailable.");}finally{setBusy(false);}}
 return <main className="min-h-screen bg-white px-4 py-12 text-[#161B33]"><section className="mx-auto max-w-md rounded-xl border p-6"><Link to="/" className="font-bold text-[#1F3864]">Folio</Link><h1 className="mt-4 text-2xl font-semibold">Sign in to Folio</h1><p className="mt-2 text-sm">Use your existing authorised account for live AI tutoring. Offline study does not require sign-in.</p><form className="mt-6 space-y-4" onSubmit={signIn}><Label htmlFor="email">Email</Label><Input id="email" type="email" required autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)}/><Label htmlFor="password">Password</Label><Input id="password" type="password" required autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)}/><Button className="w-full" disabled={busy}>Sign in</Button><Button type="button" variant="ghost" disabled={busy} onClick={recover}>Forgot password?</Button></form><p role="status" className="mt-3 text-sm">{status}</p><Link to="/" className="mt-4 block text-sm text-[#1371BE]">Continue to study workspace</Link></section></main>;
}
