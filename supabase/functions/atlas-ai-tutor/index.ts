import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});if(req.method!=="POST")return reply({error:"Method not allowed"},405);
 try{
  const auth=req.headers.get("Authorization")||"";if(!auth.startsWith("Bearer "))return reply({error:"Sign in to use the AI tutor."},401);
  const url=Deno.env.get("SUPABASE_URL")!,anon=Deno.env.get("SUPABASE_ANON_KEY")!;const userClient=createClient(url,anon,{global:{headers:{Authorization:auth}}});const {data:{user},error:authError}=await userClient.auth.getUser();if(authError||!user)return reply({error:"Your session is invalid. Please sign in again."},401);
  const {messages,mode="explain",level="Beginner"}=await req.json();if(!Array.isArray(messages)||messages.length<1||messages.length>12)return reply({error:"Send between 1 and 12 conversation messages."},400);
  const clean=messages.map((m:any)=>({role:m?.role,content:typeof m?.content==="string"?m.content.slice(0,2000):""}));if(clean.some((m:any)=>!['user','assistant'].includes(m.role)||!m.content.trim()))return reply({error:"Invalid conversation format."},400);if(clean[clean.length-1].role!=="user")return reply({error:"The latest message must be a user question."},400);
  const providerKey=Deno.env.get("AI_PROVIDER_API_KEY");if(!providerKey)return reply({error:"AI provider key is not configured in Supabase secrets."},503);
  const endpoint=Deno.env.get("AI_PROVIDER_URL")||"https://api.openai.com/v1/chat/completions";const model=Deno.env.get("AI_MODEL")||"gpt-4o-mini";
  const modeGuide:Record<string,string>={explain:"Explain concepts step by step, define terminology, and connect theory to real SoC design.",demonstrate:"Teach with a worked example, small calculations or RTL snippets where appropriate, and explain every step.",quiz:"Act as an adaptive tutor. Ask one question at a time, wait for the learner's answer, then give feedback and a follow-up.",challenge:"Give a realistic, appropriately scoped engineering challenge with requirements, constraints, hints, and a way to verify the result."};
  const system=`You are ATLAS, a patient and technically rigorous ECE and SoC architecture tutor. Learner level: ${String(level).slice(0,30)}. Learning mode: ${modeGuide[mode]||modeGuide.explain} Start from fundamentals when needed. Use clear headings and examples. For RTL, distinguish synthesizable code from testbench code and state assumptions. Never fabricate tool results or claim code was simulated. If unsure, say so.`;
  const upstream=await fetch(endpoint,{method:"POST",headers:{"Authorization":`Bearer ${providerKey}`,"Content-Type":"application/json"},body:JSON.stringify({model,messages:[{role:"system",content:system},...clean],temperature:0.4,max_tokens:1000})});
  const data=await upstream.json();if(!upstream.ok)return reply({error:data?.error?.message||"AI provider request failed."},502);const content=data?.choices?.[0]?.message?.content;if(typeof content!=="string"||!content.trim())return reply({error:"AI provider returned no text."},502);return reply({reply:content.trim()});
 }catch(e){return reply({error:e instanceof Error?e.message:"Tutor request failed."},400)}
});
