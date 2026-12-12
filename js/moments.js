
(()=>{const $=id=>document.getElementById(id),cfg=window.ATLAS_SUPABASE||{},cloud=!!(cfg.url&&cfg.anonKey&&window.supabase),sb=cloud?window.supabase.createClient(cfg.url,cfg.anonKey):null;let current=null,messages=[],isOwner=false,liveChannel=null;
const params=new URLSearchParams(location.search),slug=params.get("c");
function currentYear(){return new Date().getFullYear()}
function fillYear(){const y=$("targetBirthdayYear");if(y&&!y.value)y.value=currentYear()}
fillYear();
function say(id,t){$(id).textContent=t}
function localLoad(){try{return JSON.parse(localStorage.getItem("atlasWishMessages")||"[]")}catch{return[]}}
function localSave(){localStorage.setItem("atlasWishMessages",JSON.stringify(messages))}
function makeSlug(){return Math.random().toString(36).slice(2,8)+Math.random().toString(36).slice(2,5)}
function showShare(url){$("shareArea").hidden=false;$("shareLink").value=url}
function shareUrl(s){let u=new URL(location.href);u.searchParams.set("c",s);return u.toString()}
function addStar(m,i){let b=document.createElement("button");b.className="star-node";b.textContent="✦";b.style.left=(15+(i*37%72))+"%";b.style.top=(18+(i*53%65))+"%";b.style.animationDelay=(i%5)*.4+"s";b.setAttribute("aria-label","Open revealed message");b.onclick=()=>openMessage(m);$("starfield").append(b)}
function localYearUnlocked(year){if(cloud)return true;const b=JSON.parse(localStorage.getItem("atlasBirthdaySettings")||"null");if(!b)return false;const now=new Date(new Date().toLocaleString("en-US",{timeZone:b.timezone||"Asia/Kolkata"}));const d=new Date(Number(year),Number(b.month)-1,Number(b.month)===2&&Number(b.day)===29?28:Number(b.day));return now>=d}
function render(){document.querySelectorAll(".star-node").forEach(x=>x.remove());let unlocked=messages.filter(m=>localYearUnlocked(m.birthday_year));const picker=$("collectionYear");if(picker){const keep=picker.value;const years=[...new Set(unlocked.map(m=>String(m.birthday_year)))].sort((a,b)=>Number(b)-Number(a));picker.innerHTML="<option value=\"all\">ALL UNLOCKED YEARS</option>"+years.map(y=>`<option value=\"${y}\">${y}</option>`).join("");picker.value=years.includes(keep)?keep:"all";}let visible=unlocked.filter(m=>m.status==="revealed"&&(picker?.value==="all"||String(m.birthday_year)===picker?.value));visible.forEach(addStar);$("starCount").textContent=String(visible.length).padStart(2,"0")+" STARS";$("constellationEmpty").hidden=visible.length>0}
function openMessage(m){$("detailSender").textContent=m.is_anonymous?"A kind soul":(m.sender_name||"A friend");$("detailBody").textContent=m.body;$("detailDate").textContent=new Date(m.created_at||Date.now()).toLocaleString();$("messageDetail").hidden=false}
$("closeMessage").onclick=()=>$("messageDetail").hidden=true;
$("collectionYear").onchange=render;
async function boot(){if(cloud&&slug){const {data,error}=await sb.from("atlas_constellations").select("*").eq("slug",slug).maybeSingle();if(!error&&data){current=data;isOwner=(await sb.auth.getUser()).data.user?.id===data.owner_id;await loadMessages();say("sendStatus","You are leaving a message for this constellation. The owner controls when it is revealed.");return}else{current={slug};say("sendStatus","You are leaving a message for this constellation. Messages remain sealed until the owner reveals them.");return}}
if(!cloud&&slug){let c=JSON.parse(localStorage.getItem("atlasWishConstellation")||"null");if(c&&c.slug===slug){current=c;messages=localLoad().filter(m=>m.constellation_id===c.id);say("sendStatus","Local demonstration link detected. This link works only in this browser profile.");render();return}}
if(!slug){say("sendStatus","Open a personal constellation link to leave a message.");}}
async function loadMessages(){if(!current)return;if(cloud){const {data,error}=await sb.from("atlas_wish_messages").select("id,sender_name,body,is_anonymous,status,created_at,birthday_year").eq("constellation_id",current.id).order("created_at",{ascending:false});if(error){say("inboxStatus",error.message);return}messages=data||[];if(isOwner&&!liveChannel){liveChannel=sb.channel("atlas-wish-"+current.id).on("postgres_changes",{event:"*",schema:"public",table:"atlas_wish_messages",filter:"constellation_id=eq."+current.id},()=>{loadMessages().then(()=>{if(isOwner)$("loadInbox").click()})}).subscribe()}}else messages=localLoad().filter(m=>m.constellation_id===current.id);render()}
$("createConstellation").onclick=async()=>{if(cloud){const {data:{user}}=await sb.auth.getUser();if(!user){say("ownerStatus","Please sign in using ATLAS ACCOUNT before creating a cloud constellation.");window.ATLAS_AUTH?.open();return}let existing=await sb.from("atlas_constellations").select("*").eq("owner_id",user.id).maybeSingle();if(existing.data){current=existing.data;if(current.birthday_month){$("birthdayMonth").value=current.birthday_month;$("birthdayDay").value=current.birthday_day;$("birthdayTimezone").value=current.birthday_timezone||"Asia/Kolkata"}}else{const s=makeSlug();const {data,error}=await sb.from("atlas_constellations").insert({owner_id:user.id,slug:s,title:"My Wish Constellation"}).select().single();if(error){say("ownerStatus",error.message);return}current=data}isOwner=true;showShare(shareUrl(current.slug));say("ownerStatus","Cloud constellation ready. Share this link with friends and family.");await loadMessages()}
else{let c=JSON.parse(localStorage.getItem("atlasWishConstellation")||"null");if(!c){c={id:"local-"+makeSlug(),slug:makeSlug(),title:"My Wish Constellation"};localStorage.setItem("atlasWishConstellation",JSON.stringify(c))}current=c;isOwner=true;showShare(shareUrl(c.slug));say("ownerStatus","Local demo constellation created. Messages are stored only in this browser; configure Supabase for real public sharing.");messages=localLoad().filter(m=>m.constellation_id===c.id);render()}};
$("saveBirthday").onclick=async()=>{const month=Number($("birthdayMonth").value),day=Number($("birthdayDay").value),tz=$("birthdayTimezone").value.trim();if(!(month>=1&&month<=12&&day>=1&&day<=31&&tz))return say("birthdayStatus","Enter a valid month, day and IANA timezone.");try{new Intl.DateTimeFormat("en-US",{timeZone:tz}).format(new Date())}catch{return say("birthdayStatus","Timezone is not recognised. Example: Asia/Kolkata.")}if(cloud){const {data:{user}}=await sb.auth.getUser();if(!user){say("birthdayStatus","Sign in to save birthday settings.");window.ATLAS_AUTH?.open();return}let {data,error}=await sb.from("atlas_constellations").select("id,slug").eq("owner_id",user.id).maybeSingle();if(error||!data){say("birthdayStatus","Create your constellation first, then save its birthday.");return}const result=await sb.from("atlas_constellations").update({birthday_month:month,birthday_day:day,birthday_timezone:tz}).eq("id",data.id);if(result.error)return say("birthdayStatus",result.error.message);say("birthdayStatus","Birthday protocol saved to your cloud constellation.")}else{localStorage.setItem("atlasBirthdaySettings",JSON.stringify({month,day,timezone:tz}));say("birthdayStatus","Saved for this browser demo. Cloud security requires the Supabase migration and signed-in account.")}};
$("copyShare").onclick=async()=>{try{await navigator.clipboard.writeText($("shareLink").value);say("ownerStatus","Sharing link copied.")}catch{ $("shareLink").select();say("ownerStatus","Select and copy the link.")}};
$("sendMessage").onclick=async()=>{let body=$("senderMessage").value.trim();if(!body)return say("sendStatus","Write a message first.");const birthdayYear=Number($("targetBirthdayYear")?.value||currentYear());if(!Number.isInteger(birthdayYear)||birthdayYear<2000||birthdayYear>2200)return say("sendStatus","Enter a valid birthday collection year.");if(!current){let s=params.get("c");if(!s)return say("sendStatus","Open the recipient's personal link first.");return say("sendStatus","This constellation could not be found. Ask the owner for a current link.")}let anon=$("anonymousMessage").checked,name=$("senderName").value.trim();if(cloud){let {data,error}=await sb.functions.invoke("submit-wish",{body:{slug:current.slug,sender_name:anon?"":name,body,is_anonymous:anon,birthday_year:birthdayYear}});if(error)return say("sendStatus","Submission failed: "+error.message);say("sendStatus","Your message has been safely delivered. It is sealed until the owner reveals it.");$("senderMessage").value="";return}
messages=localLoad();messages.push({id:"m-"+Date.now(),constellation_id:current.id,sender_name:name,body,is_anonymous:anon,status:"pending",birthday_year:birthdayYear,created_at:new Date().toISOString()});localSave();say("sendStatus","Message saved in local demo mode. It is pending owner review on this browser.");$("senderMessage").value=""};
$("loadInbox").onclick=async()=>{if(cloud){const {data:{user}}=await sb.auth.getUser();if(!user){say("inboxStatus","Sign in to access your private inbox.");window.ATLAS_AUTH?.open();return}const {data,error}=await sb.from("atlas_constellations").select("*").eq("owner_id",user.id).maybeSingle();if(error||!data){say("inboxStatus","No constellation found for this account yet.");return}current=data;isOwner=true;showShare(shareUrl(data.slug));if(data.birthday_month){$("birthdayMonth").value=data.birthday_month;$("birthdayDay").value=data.birthday_day;$("birthdayTimezone").value=data.birthday_timezone||"Asia/Kolkata"}await loadMessages()}else{current=JSON.parse(localStorage.getItem("atlasWishConstellation")||"null");if(!current){say("inboxStatus","Create a local constellation first.");return}isOwner=true;messages=localLoad().filter(m=>m.constellation_id===current.id)}
const box=$("ownerInbox");box.innerHTML="";let pending=messages.filter(m=>m.status==="pending"&&localYearUnlocked(m.birthday_year));if(!pending.length){say("inboxStatus","No pending messages. Your inbox is clear.");return}say("inboxStatus",pending.length+" message(s) waiting for your decision.");pending.forEach(m=>{let card=document.createElement("article");card.className="owner-message";let title=document.createElement("small");title.textContent="BIRTHDAY "+m.birthday_year+" · "+(m.is_anonymous?"Anonymous":m.sender_name||"Unidentified")+" · "+new Date(m.created_at).toLocaleString();let body=document.createElement("p");body.textContent=m.body;let reveal=document.createElement("button");reveal.className="moment-action";reveal.textContent="REVEAL AS STAR";reveal.onclick=()=>setStatus(m.id,"revealed");let del=document.createElement("button");del.className="moment-action";del.textContent="DELETE";del.onclick=()=>deleteMessage(m.id);card.append(title,body,reveal,del);box.append(card)})};
async function setStatus(id,status){if(cloud){const {error}=await sb.from("atlas_wish_messages").update({status}).eq("id",id);if(error)return say("inboxStatus",error.message)}else{messages=localLoad();messages=messages.map(m=>m.id===id?{...m,status}:m);localSave()}await loadMessages();$("loadInbox").click()}
async function deleteMessage(id){if(cloud){const {error}=await sb.from("atlas_wish_messages").delete().eq("id",id);if(error)return say("inboxStatus",error.message)}else{messages=localLoad().filter(m=>m.id!==id);localSave()}await loadMessages();$("loadInbox").click()}
const inviteParams = new URLSearchParams(location.hash.slice(1));
const ownershipToken = inviteParams.get("invite");

if (ownershipToken) {
  $("ownershipAcceptPanel").hidden = false;
  say("ownershipAcceptStatus", "Invitation detected. Sign in with the invited verified email, then accept ownership.");
}

$("createOwnershipInvite").onclick = async () => {
  if (!cloud) {
    say("ownershipInviteStatus", "Connect to your ATLAS cloud account before creating an invitation.");
    return;
  }

  const recipientEmail = $("ownershipRecipientEmail").value.trim().toLowerCase();

  if (!recipientEmail) {
    say("ownershipInviteStatus", "Enter the recipient's verified email address.");
    return;
  }

  say("ownershipInviteStatus", "Verifying your account and constellation...");

  try {
    const { data: authData, error: authError } = await sb.auth.getUser();
    const user = authData?.user;

    if (authError || !user) {
      say("ownershipInviteStatus", "Please sign in to your ATLAS account first.");
      window.ATLAS_AUTH?.open();
      return;
    }

    if (!user.email_confirmed_at) {
      say("ownershipInviteStatus", "Verify your ATLAS email address before inviting someone.");
      return;
    }

    const { data: constellation, error: constellationError } = await sb
      .from("atlas_constellations")
      .select("id")
      .eq("owner_id", user.id)
      .maybeSingle();

    if (constellationError || !constellation) {
      say("ownershipInviteStatus", "Create your cloud constellation before transferring ownership.");
      return;
    }

    say("ownershipInviteStatus", "Creating your secure invitation...");

    const { data, error } = await sb.functions.invoke("atlas-ownership", {
      body: {
        operation: "create",
        recipient_email: recipientEmail,
        constellation_id: constellation.id
      }
    });

    if (error) {
      say("ownershipInviteStatus", "Invitation failed: " + error.message);
      return;
    }

    if (!data?.success || !data?.invitation_url) {
      say("ownershipInviteStatus", data?.error || "The invitation could not be created.");
      return;
    }

    $("ownershipInviteLink").value = data.invitation_url;
    $("ownershipInviteLinkArea").hidden = false;
    say("ownershipInviteStatus", "Invitation created. It expires in " + data.expires_in_days + " days. Share the link privately.");
  } catch (error) {
    say("ownershipInviteStatus", "Unexpected error: " + error.message);
  }
};

$("copyOwnershipInvite").onclick = async () => {
  const link = $("ownershipInviteLink").value;
  if (!link) return;

  try {
    await navigator.clipboard.writeText(link);
    say("ownershipInviteStatus", "Invitation link copied. Share it privately with the recipient.");
  } catch {
    $("ownershipInviteLink").select();
    say("ownershipInviteStatus", "Select and copy the invitation link.");
  }
};

$("acceptOwnershipInvite").onclick = async () => {
  if (!ownershipToken) {
    say("ownershipAcceptStatus", "No valid invitation token was found in this link.");
    return;
  }

  if (!cloud) {
    say("ownershipAcceptStatus", "ATLAS cloud authentication is not configured.");
    return;
  }

  try {
    const { data: authData, error: authError } = await sb.auth.getUser();
    const user = authData?.user;

    if (authError || !user) {
      say("ownershipAcceptStatus", "Please sign in using the invited ATLAS account, then press ACCEPT OWNERSHIP.");
      window.ATLAS_AUTH?.open();
      return;
    }

    if (!user.email_confirmed_at) {
      say("ownershipAcceptStatus", "Verify your ATLAS email address before accepting.");
      return;
    }

    say("ownershipAcceptStatus", "Verifying invitation and account...");

    const { data, error } = await sb.functions.invoke("atlas-ownership", {
      body: {
        operation: "accept",
        token: ownershipToken
      }
    });

    if (error) {
      say("ownershipAcceptStatus", "Acceptance failed: " + error.message);
      return;
    }

    if (!data?.success) {
      say("ownershipAcceptStatus", data?.error || "Ownership transfer could not be completed.");
      return;
    }

    say("ownershipAcceptStatus", "Ownership transferred successfully! Reloading your constellation...");
    history.replaceState(null, "", location.pathname + location.search);
    setTimeout(() => location.reload(), 1500);

  } catch (error) {
    say("ownershipAcceptStatus", "Unexpected error: " + error.message);
  }
};

window.addEventListener("atlas:auth", (event) => {
  if (ownershipToken && event.detail?.user) {
    say("ownershipAcceptStatus", "Account signed in. Check that this is the invited email, then press ACCEPT OWNERSHIP.");
  }
});
function clock(){let d=new Date();$("momentsClock").textContent=d.toLocaleTimeString([], {hour12:false});$("momentsYear").textContent=d.getFullYear()}clock();setInterval(clock,1000);boot();
})();
